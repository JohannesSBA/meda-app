import "server-only";
import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint, getSessionFromCtx } from "better-auth/api";
import { deleteSessionCookie, expireCookie, setSessionCookie } from "better-auth/cookies";

/** How long an admin can view Meda as someone before it ends by itself. */
export const VIEW_AS_SECONDS = 60 * 60;

/** Holds the admin's own session while they view Meda as someone. */
const ADMIN_COOKIE = "admin_session";

/**
 * Viewing Meda as someone (issue #80): a one-hour session marked with the admin's id, with the
 * admin's own session kept aside in a signed cookie. Better Auth's admin plugin can do this too,
 * but keeps its own bans and roles next to Meda's. Callers check that the person is an admin and
 * may view this account (lib/admin/service.ts); neither call has a public address.
 */
export function viewAs() {
  return {
    id: "view-as",
    endpoints: {
      startViewingAs: createAuthEndpoint.serverOnly({ method: "POST", requireHeaders: true, metadata: { $Infer: { body: {} as { userId: string } } } }, async (ctx) => {
        const own = await getSessionFromCtx(ctx);
        if (!own || own.session.impersonatedBy) throw new APIError("FORBIDDEN", { code: "NOT_OWN_SESSION", message: "Viewing as someone starts from the admin's own session" });
        const user = await ctx.context.internalAdapter.findUserById(ctx.body.userId);
        if (!user) throw new APIError("NOT_FOUND", { code: "USER_NOT_FOUND", message: "No such account" });

        const expiresAt = new Date(Date.now() + VIEW_AS_SECONDS * 1000);
        const session = await ctx.context.internalAdapter.createSession(user.id, true, { impersonatedBy: own.user.id, expiresAt }, true);
        deleteSessionCookie(ctx);
        const adminCookie = ctx.context.createAuthCookie(ADMIN_COOKIE);
        await ctx.setSignedCookie(adminCookie.name, own.session.token, ctx.context.secret, ctx.context.authCookies.sessionToken.attributes);
        // "Don't remember": this session is never renewed.
        await setSessionCookie(ctx, { session, user }, true);
        return ctx.json({ ok: true });
      }),
      stopViewingAs: createAuthEndpoint.serverOnly({ method: "POST", requireHeaders: true }, async (ctx) => {
        const viewing = await getSessionFromCtx(ctx);
        if (!viewing?.session.impersonatedBy) throw new APIError("BAD_REQUEST", { code: "NOT_VIEWING", message: "Not viewing as anyone" });
        const adminCookie = ctx.context.createAuthCookie(ADMIN_COOKIE);
        const token = await ctx.getSignedCookie(adminCookie.name, ctx.context.secret);
        const own = token ? await ctx.context.internalAdapter.findSession(token) : null;
        await ctx.context.internalAdapter.deleteSession(viewing.session.token);
        deleteSessionCookie(ctx);
        expireCookie(ctx, adminCookie);
        // The admin's own session can have ended meanwhile; then they are simply signed out.
        if (own && own.user.id === viewing.session.impersonatedBy && own.session.expiresAt > new Date()) await setSessionCookie(ctx, own);
        return ctx.json({ ok: true });
      }),
    },
  } satisfies BetterAuthPlugin;
}
