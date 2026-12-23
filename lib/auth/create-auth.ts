import "server-only";
import { createHmac } from "node:crypto";
import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins/email-otp";
import { isBanned } from "@/lib/admin/queries";
import { CODE_PURPOSES, type CodePurpose } from "@/lib/auth/codes";
import type { AuthConfig } from "@/lib/auth/config";
import { CODE_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/auth/forms";
import { viewAs } from "@/lib/auth/view-as-plugin";
import type { Database } from "@/lib/db/client";
import { deviceFrom } from "@/lib/devices/names";
import { accounts, sessions, users, verifications } from "@/lib/db/schema";

const DAY_SECONDS = 24 * 60 * 60;
const SESSION_SECONDS = 7 * DAY_SECONDS;
export const CODE_MINUTES = 5;
const WRONG_CODES_ALLOWED = 3;

export const COOKIE_PREFIX = "meda";

export type AuthDeps = {
  db: Database;
  config: AuthConfig;
  /** Emails a code. It reports its own failures: Better Auth only logs them. */
  sendCode: (code: { email: string; code: string; purpose: CodePurpose }) => Promise<void>;
  /** Finishes a task once the response is out, so its length can't tell anyone whether an email has an account. */
  runAfterResponse: (task: Promise<unknown>) => void;
};

/**
 * Meda's sign-in, kept in its own database (docs/adr/0002). Only server code calls it, through
 * `auth.api`; there is no public auth address. Better Auth doesn't limit such calls, so the actions
 * count attempts themselves (lib/auth/attempts.ts).
 */
export function createAuth({ db, config, sendCode, runAfterResponse }: AuthDeps) {
  return betterAuth({
    appName: "Meda",
    baseURL: config.appUrl,
    secret: config.secret,
    database: drizzleAdapter(db, { provider: "pg", transaction: true, schema: { user: users, session: sessions, account: accounts, verification: verifications } }),
    telemetry: { enabled: false },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: PASSWORD_MIN_LENGTH,
      maxPasswordLength: PASSWORD_MAX_LENGTH,
      revokeSessionsOnPasswordReset: true,
    },
    emailVerification: { autoSignInAfterVerification: true },
    session: {
      expiresIn: SESSION_SECONDS,
      // Someone who keeps using Meda stays signed in: proxy.ts renews the session once a day.
      updateAge: DAY_SECONDS,
      additionalFields: {
        impersonatedBy: { type: "string", required: false, input: false },
        passwordConfirmedAt: { type: "date", required: false, input: false },
        device: { type: "string", required: false, input: false },
        // Filled by the database when a session starts, then by noteSeen (lib/devices/queries.ts).
        lastSeenAt: { type: "date", required: false, input: false },
      },
    },
    advanced: {
      cookiePrefix: COOKIE_PREFIX,
      backgroundTasks: { handler: runAfterResponse },
      // Meda leaves out the columns it never fills: other companies' login tokens, and where someone signed in from.
      database: { validateSchema: false },
    },
    databaseHooks: {
      session: {
        create: {
          async before(session, context) {
            // A password change starts a new session inside its own transaction, where waiting for a
            // second connection could block. That person is signed in, so they aren't banned.
            if (context?.path !== "/change-password" && (await isBanned(db, session.userId))) throw new APIError("FORBIDDEN", { code: "BANNED_USER", message: "This account is banned" });
            // Only a rough name for the device is kept (MED-43), not where someone signed in from.
            return { data: { ...session, device: deviceFrom(session.userAgent), ipAddress: undefined, userAgent: undefined } };
          },
        },
        update: {
          // Better Auth knows not to renew an admin's view of someone from a cookie, which the admin could remove.
          before: async (_session, context) => (context?.context.session?.session.impersonatedBy ? false : undefined),
        },
      },
    },
    plugins: [
      emailOTP({
        otpLength: CODE_LENGTH,
        expiresIn: CODE_MINUTES * 60,
        allowedAttempts: WRONG_CODES_ALLOWED,
        // A plain hash of six digits could be looked up; a keyed one can't be without the secret.
        storeOTP: { hash: async (code) => createHmac("sha256", config.secret).update(`code:${code}`).digest("base64url") },
        async sendVerificationOTP({ email, otp, type }) {
          const purpose = CODE_PURPOSES.find((known) => known === type);
          if (!purpose) throw new Error(`Meda sends no "${type}" codes`);
          await sendCode({ email, code: otp, purpose });
        },
      }),
      viewAs(),
      // Last: writes the cookies the calls above set, in Server Actions.
      cookiesExceptWhenReading(),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;

/**
 * `nextCookies`, except for reading a session: that renews or clears its cookie, and only proxy.ts can
 * tell when that is safe. It takes those cookies from the answer.
 */
function cookiesExceptWhenReading() {
  const plugin = nextCookies();
  const after = plugin.hooks.after.map((hook) => ({ ...hook, matcher: ({ path }: { path?: string }) => path !== "/get-session" }));
  return { ...plugin, hooks: { ...plugin.hooks, after } } satisfies BetterAuthPlugin;
}
