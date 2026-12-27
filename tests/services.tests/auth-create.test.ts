// @vitest-environment node
import type { BetterAuthPlugin } from "better-auth";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteAccountData } from "@/lib/account/queries";
import { callAuth } from "@/lib/auth/call";
import { codeIdentifier, type CodePurpose } from "@/lib/auth/codes";
import { createAuth } from "@/lib/auth/create-auth";
import { accounts, accountBans, sessions, twoFactors, users, verifications } from "@/lib/db/schema";
import { totpCode } from "@/tests/support/test-totp";
import { createTestDb } from "@/tests/support/test-db";

vi.mock("server-only", () => ({}));

// The real Better Auth on a real (in-memory) Postgres; only the email is faked.
const sent: { email: string; code: string; purpose: CodePurpose }[] = [];
const tasks: Promise<unknown>[] = [];
let test: Awaited<ReturnType<typeof createTestDb>>;
let auth: ReturnType<typeof createAuth>;

beforeAll(async () => {
  test = await createTestDb();
  auth = createAuth({
    db: test.db,
    config: { appUrl: "https://meda.example", secret: "a-test-secret-that-is-32-characters-long" },
    sendCode: async (code) => void sent.push(code),
    runAfterResponse: (task) => void tasks.push(task),
  });
});
afterAll(() => test.close());
beforeEach(async () => {
  sent.length = 0;
  await test.db.delete(users);
  await test.db.delete(verifications);
  await test.db.delete(accountBans);
});

const person = { name: "Abebe Bikila", email: "abebe@example.com", password: "marathon1960" };

async function sendCode(type: CodePurpose, email = person.email): Promise<string> {
  await auth.api.sendVerificationOTP({ body: { email, type } });
  await Promise.all(tasks);
  return sent.at(-1)?.code ?? "";
}

/** The Cookie header a browser would send after an answer that set these cookies. */
function cookieFrom(headers: Headers, before = ""): Headers {
  const jar = new Map(before.split("; ").filter(Boolean).map((pair) => [pair.slice(0, pair.indexOf("=")), pair]));
  for (const line of headers.getSetCookie()) {
    const pair = line.split(";")[0];
    const name = pair.slice(0, pair.indexOf("="));
    if (/max-age=0/i.test(line)) jar.delete(name);
    else jar.set(name, pair);
  }
  return new Headers({ cookie: [...jar.values()].join("; ") });
}

/** Signs up and confirms the email. Returns the browser's cookies. */
async function join(details = person): Promise<{ id: string; browser: Headers; setCookie: string[] }> {
  const { user } = await auth.api.signUpEmail({ body: details });
  const code = await sendCode("email-verification", details.email);
  const { headers } = await auth.api.verifyEmailOTP({ body: { email: details.email, otp: code }, returnHeaders: true });
  return { id: user.id, browser: cookieFrom(headers), setCookie: headers.getSetCookie() };
}

const whoIs = async (browser: Headers) => (await auth.api.getSession({ headers: browser }))?.user.email ?? null;
const signIn = (password = person.password) => callAuth(auth.api.signInEmail({ body: { email: person.email, password } }));

describe("signing up", () => {
  it("creates an account that can't sign in until the emailed code is typed", async () => {
    await auth.api.signUpEmail({ body: person });
    expect(await signIn()).toMatchObject({ ok: false, code: "EMAIL_NOT_VERIFIED" });
    expect(await test.db.select().from(sessions)).toEqual([]);

    const code = await sendCode("email-verification");
    expect(code).toMatch(/^\d{6}$/);
    const { headers } = await auth.api.verifyEmailOTP({ body: { email: person.email, otp: code }, returnHeaders: true });
    expect(await whoIs(cookieFrom(headers))).toBe(person.email);
    expect(await signIn()).toMatchObject({ ok: true });
  });

  it("stores neither the password nor the code", async () => {
    await auth.api.signUpEmail({ body: person });
    const code = await sendCode("email-verification");
    const [account] = await test.db.select().from(accounts);
    expect(account.password).toBeTruthy();
    expect(account.password).not.toContain(person.password);
    const [verification] = await test.db.select().from(verifications);
    expect(verification.value).not.toContain(code);
    // Deleting an account finds its unused codes by this name (lib/account/queries.ts).
    expect(verification.identifier).toBe(codeIdentifier("email-verification", person.email));
  });

  it("keeps the first password when someone signs up again with the same email", async () => {
    await join();
    const again = await auth.api.signUpEmail({ body: { ...person, name: "Someone else", password: "another-password" } });
    expect(await test.db.select().from(users).where(eq(users.id, again.user.id))).toEqual([]);
    expect(await signIn("another-password")).toMatchObject({ ok: false, code: "INVALID_EMAIL_OR_PASSWORD" });
    expect(await signIn()).toMatchObject({ ok: true });
  });

  it("sets a session cookie scripts can't read, sent only over https and to Meda, for seven days", async () => {
    const { setCookie } = await join();
    const cookie = setCookie.find((line) => line.startsWith("__Secure-meda.session_token="));
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/; Secure/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Max-Age=604800/i);
  });
});

describe("codes", () => {
  it("stops working after three wrong tries", async () => {
    await auth.api.signUpEmail({ body: person });
    const code = await sendCode("email-verification");
    const wrong = code === "000000" ? "111111" : "000000";
    const type = (otp: string) => callAuth(auth.api.verifyEmailOTP({ body: { email: person.email, otp } }));
    for (let tries = 0; tries < 3; tries += 1) expect(await type(wrong)).toMatchObject({ ok: false });
    expect(await type(code)).toMatchObject({ ok: false });
  });

  it("works once, and only the latest one", async () => {
    await auth.api.signUpEmail({ body: person });
    const first = await sendCode("email-verification");
    const latest = await sendCode("email-verification");
    const type = (otp: string) => callAuth(auth.api.verifyEmailOTP({ body: { email: person.email, otp } }));
    if (first !== latest) expect(await type(first)).toMatchObject({ ok: false, code: "INVALID_OTP" });
    expect(await type(latest)).toMatchObject({ ok: true });
    expect(await type(latest)).toMatchObject({ ok: false, code: "INVALID_OTP" });
  });

  it("expires after five minutes", async () => {
    await auth.api.signUpEmail({ body: person });
    const code = await sendCode("email-verification");
    await test.db.update(verifications).set({ expiresAt: new Date(Date.now() - 1000) });
    expect(await callAuth(auth.api.verifyEmailOTP({ body: { email: person.email, otp: code } }))).toMatchObject({ ok: false });
  });

  it("sends nothing to an email without an account, and answers the same", async () => {
    await expect(auth.api.sendVerificationOTP({ body: { email: "nobody@example.com", type: "forget-password" } })).resolves.toEqual({ success: true });
    await Promise.all(tasks);
    expect(sent).toEqual([]);
  });
});

describe("passwords", () => {
  it("a reset replaces the password and signs out every browser", async () => {
    const { browser } = await join();
    const code = await sendCode("forget-password");
    await auth.api.resetPasswordEmailOTP({ body: { email: person.email, otp: code, password: "new-password" } });
    expect(await whoIs(browser)).toBeNull();
    expect(await signIn()).toMatchObject({ ok: false, code: "INVALID_EMAIL_OR_PASSWORD" });
    expect(await signIn("new-password")).toMatchObject({ ok: true });
  });

  it("a reset code can be checked first and still be used (MED-46)", async () => {
    await join();
    const code = await sendCode("forget-password");
    const check = (otp: string) => callAuth(auth.api.checkVerificationOTP({ body: { email: person.email, otp, type: "forget-password" } }));
    expect(await check("000000" === code ? "111111" : "000000")).toMatchObject({ ok: false, code: "INVALID_OTP" });
    expect(await check(code)).toMatchObject({ ok: true });
    await auth.api.resetPasswordEmailOTP({ body: { email: person.email, otp: code, password: "new-password" } });
    expect(await signIn("new-password")).toMatchObject({ ok: true });
  });

  it("a change needs the current password and signs out the other browsers", async () => {
    const { browser: phone } = await join();
    const laptop = cookieFrom((await auth.api.signInEmail({ body: person, returnHeaders: true })).headers);
    const change = (currentPassword: string) => auth.api.changePassword({ body: { currentPassword, newPassword: "new-password", revokeOtherSessions: true }, headers: laptop, returnHeaders: true });
    expect(await callAuth(change("wrong-password"))).toMatchObject({ ok: false, code: "INVALID_PASSWORD" });
    expect(await whoIs(phone)).toBe(person.email);

    const { headers } = await change(person.password);
    expect(await whoIs(phone)).toBeNull();
    expect(await whoIs(cookieFrom(headers, laptop.get("cookie") ?? ""))).toBe(person.email);
  });
});

describe("sessions", () => {
  it("signing out ends the session itself, not just the cookie", async () => {
    const { browser } = await join();
    await auth.api.signOut({ headers: browser });
    expect(await test.db.select().from(sessions)).toEqual([]);
    expect(await whoIs(browser)).toBeNull();
  });

  it("refuses a cookie someone changed", async () => {
    const { browser } = await join();
    const [session] = await test.db.select().from(sessions);
    expect(browser.get("cookie")).toContain(session.token);
    expect(await whoIs(new Headers({ cookie: `__Secure-meda.session_token=${session.token}.made-up` }))).toBeNull();
  });

  it("renews once a day while the person keeps coming back, and ends after seven days without a visit", async () => {
    const { browser } = await join();
    const expiry = async () => (await test.db.select().from(sessions))[0]?.expiresAt.getTime();
    const day = 24 * 60 * 60 * 1000;
    const fiveDaysLeft = new Date(Date.now() + 5 * day);
    await test.db.update(sessions).set({ expiresAt: fiveDaysLeft });
    await auth.api.getSession({ headers: browser, query: { disableRefresh: true } });
    expect(await expiry()).toBe(fiveDaysLeft.getTime());
    await auth.api.getSession({ headers: browser });
    expect(await expiry()).toBeGreaterThan(Date.now() + 6.9 * day);

    await test.db.update(sessions).set({ expiresAt: new Date(Date.now() - 1000) });
    expect(await whoIs(browser)).toBeNull();
  });

  it("keeps a rough name for the device, and nothing else about it (MED-43)", async () => {
    await join();
    const phone = new Headers({ "user-agent": "Mozilla/5.0 (Linux; Android 10; K) Chrome/143.0.0.0 Mobile Safari/537.36", "x-forwarded-for": "196.188.0.1" });
    const { token } = await auth.api.signInEmail({ body: { email: person.email, password: person.password }, headers: phone });
    const [stored] = await test.db.select().from(sessions).where(eq(sessions.token, token));
    expect(stored.device).toBe("phone-chrome");
    expect(stored.lastSeenAt).toBeInstanceOf(Date);
    expect(JSON.stringify(stored)).not.toMatch(/196\.188|Android/);
    const browser = cookieFrom((await auth.api.signInEmail({ body: person, returnHeaders: true })).headers);
    expect((await auth.api.getSession({ headers: browser }))?.session.lastSeenAt).toBeInstanceOf(Date);
  });

  it("ends on every device the moment the account is deleted (issue #119)", async () => {
    const { id, browser: laptop } = await join();
    const phone = cookieFrom((await auth.api.signInEmail({ body: { email: person.email, password: person.password }, returnHeaders: true })).headers);
    expect([await whoIs(laptop), await whoIs(phone)]).toEqual([person.email, person.email]);
    await deleteAccountData(test.db, { userId: id, now: new Date() });
    expect([await whoIs(laptop), await whoIs(phone)]).toEqual([null, null]);
  });

  it("reads back when the password was last confirmed (MED-45)", async () => {
    const { browser } = await join();
    expect((await auth.api.getSession({ headers: browser }))?.session.passwordConfirmedAt ?? null).toBeNull();
    const confirmedAt = new Date("2026-12-23T09:00:00Z");
    await test.db.update(sessions).set({ passwordConfirmedAt: confirmedAt });
    expect((await auth.api.getSession({ headers: browser }))?.session.passwordConfirmedAt).toEqual(confirmedAt);
  });

  it("doesn't let a banned person sign in", async () => {
    const { id } = await join();
    await test.db.insert(accountBans).values({ userId: id, reason: "Fake events", bannedBy: "admin", bannedAt: new Date() });
    expect(await signIn()).toMatchObject({ ok: false, code: "BANNED_USER", status: 403 });
  });
});

describe("viewing as someone", () => {
  const guest = { name: "Liya", email: "liya@example.com", password: "liya-password" };

  it("shows the person's account for an hour, then gives the admin their own back", async () => {
    const admin = await join();
    const { id: guestId } = await join(guest);
    const started = await auth.api.startViewingAs({ body: { userId: guestId }, headers: admin.browser, returnHeaders: true });
    const viewing = cookieFrom(started.headers, admin.browser.get("cookie") ?? "");

    const session = await auth.api.getSession({ headers: viewing });
    expect(session?.user.email).toBe(guest.email);
    expect(session?.session.impersonatedBy).toBe(admin.id);
    const minutesLeft = ((session?.session.expiresAt.getTime() ?? 0) - Date.now()) / 60_000;
    expect(minutesLeft).toBeGreaterThan(58);
    expect(minutesLeft).toBeLessThanOrEqual(60);

    const stopped = await auth.api.stopViewingAs({ headers: viewing, returnHeaders: true });
    expect(await whoIs(cookieFrom(stopped.headers, viewing.get("cookie") ?? ""))).toBe(person.email);
    expect(await whoIs(viewing)).toBeNull();
  });

  it("can't start from a session that is itself viewing someone, or without one", async () => {
    const admin = await join();
    const { id: guestId } = await join(guest);
    const { headers } = await auth.api.startViewingAs({ body: { userId: guestId }, headers: admin.browser, returnHeaders: true });
    const viewing = cookieFrom(headers, admin.browser.get("cookie") ?? "");
    const start = (browser: Headers) => callAuth(auth.api.startViewingAs({ body: { userId: admin.id }, headers: browser }));
    expect(await start(viewing)).toMatchObject({ ok: false, code: "NOT_OWN_SESSION" });
    expect(await start(new Headers())).toMatchObject({ ok: false, code: "NOT_OWN_SESSION" });
  });

  it("is never renewed, even if the admin removes the cookie that says so", async () => {
    const admin = await join();
    const { id: guestId } = await join(guest);
    const { headers } = await auth.api.startViewingAs({ body: { userId: guestId }, headers: admin.browser, returnHeaders: true });
    const token = cookieFrom(headers).get("cookie")?.split("; ").find((pair) => pair.startsWith("__Secure-meda.session_token=")) ?? "";
    await callAuth(auth.api.getSession({ headers: new Headers({ cookie: token }) }));
    const [session] = await test.db.select().from(sessions).where(eq(sessions.impersonatedBy, admin.id));
    expect(session.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 60 * 60 * 1000);
  });
});

describe("the second step (MED-44)", () => {
  const signInFrom = (headers?: Headers) => auth.api.signInEmail({ body: { email: person.email, password: person.password }, headers, returnHeaders: true });

  /** Joins and turns the second step on. */
  async function joinWithSecondStep() {
    const joined = await join();
    const started = await auth.api.enableTwoFactor({ body: { password: person.password, method: "totp" }, headers: joined.browser });
    if (started.method !== "totp") throw new Error("Expected an app's secret");
    const key = new URL(started.totpURI).searchParams.get("secret") ?? "";
    const { headers, response } = await auth.api.verifyTOTP({ body: { code: totpCode(key) }, headers: joined.browser, returnHeaders: true });
    return { ...joined, key, backupCodes: started.backupCodes, token: response.token, browser: cookieFrom(headers, joined.browser.get("cookie") ?? "") };
  }
  /** The browser after a right password: it holds only the cookie that waits for the code. */
  async function afterPassword(): Promise<Headers> {
    return cookieFrom((await signInFrom()).headers);
  }
  const wrong = (key: string) => (totpCode(key) === "000000" ? "111111" : "000000");
  const type = (browser: Headers, code: string) => callAuth(auth.api.verifyTOTP({ body: { code }, headers: browser, returnHeaders: true }));

  it("isn't on until a code from the app is right", async () => {
    const { browser } = await join();
    await auth.api.enableTwoFactor({ body: { password: person.password, method: "totp" }, headers: browser });
    expect(await callAuth(auth.api.verifyTOTP({ body: { code: "12345" }, headers: browser }))).toMatchObject({ ok: false, code: "INVALID_CODE" });
    expect(cookieFrom((await signInFrom()).headers).get("cookie")).toContain("session_token");
  });

  it("leaves a right password with no session, then a right code signs in", async () => {
    const { key } = await joinWithSecondStep();
    await test.db.delete(sessions);
    const answer = await signInFrom();
    expect(answer.response).toMatchObject({ twoFactorRedirect: true });
    expect(JSON.stringify(answer.response)).not.toContain("token");
    expect(await test.db.select().from(sessions)).toEqual([]);
    const waiting = cookieFrom(answer.headers);
    expect(await whoIs(waiting)).toBeNull();

    expect(await type(waiting, wrong(key))).toMatchObject({ ok: false, code: "INVALID_CODE" });
    const passed = await type(waiting, totpCode(key));
    if (!passed.ok) throw new Error("Expected the right code to work");
    expect(await whoIs(cookieFrom(passed.data.headers))).toBe(person.email);
    // The waiting cookie is used up.
    expect(await type(waiting, totpCode(key))).toMatchObject({ ok: false, code: "INVALID_TWO_FACTOR_COOKIE" });
  });

  it("ends a sign-in after five wrong codes, and checks none for the account after ten", async () => {
    const { key } = await joinWithSecondStep();
    const first = await afterPassword();
    for (let tries = 0; tries < 5; tries += 1) expect(await type(first, wrong(key))).toMatchObject({ code: "INVALID_CODE" });
    expect(await type(first, totpCode(key))).toMatchObject({ ok: false, code: "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE" });
    const second = await afterPassword();
    for (let tries = 0; tries < 5; tries += 1) await type(second, wrong(key));
    expect(await type(await afterPassword(), totpCode(key))).toMatchObject({ ok: false, code: "ACCOUNT_TEMPORARILY_LOCKED" });
  });

  it("takes each backup code exactly once, even twice at the same moment", async () => {
    const { backupCodes } = await joinWithSecondStep();
    expect(backupCodes).toHaveLength(10);
    const use = async (code: string) => callAuth(auth.api.verifyBackupCode({ body: { code }, headers: await afterPassword() }));
    expect(await use(backupCodes[0])).toMatchObject({ ok: true });
    expect(await use(backupCodes[0])).toMatchObject({ ok: false, code: "INVALID_BACKUP_CODE" });
    const both = await Promise.all([use(backupCodes[1]), use(backupCodes[1])]);
    expect(both.filter(({ ok }) => ok)).toHaveLength(1);
  });

  it("stores neither the secret nor the backup codes readable", async () => {
    const { key, backupCodes } = await joinWithSecondStep();
    const [stored] = await test.db.select().from(twoFactors);
    for (const secret of [key, ...backupCodes]) expect(JSON.stringify(stored)).not.toContain(secret);
  });

  it("can't be walked around with an emailed code, and survives a password reset", async () => {
    await joinWithSecondStep();
    const code = await sendCode("email-verification");
    expect(await callAuth(auth.api.verifyEmailOTP({ body: { email: person.email, otp: code } }))).toMatchObject({ ok: false, code: "SECOND_STEP_NEEDED" });
    const reset = await sendCode("forget-password");
    await auth.api.resetPasswordEmailOTP({ body: { email: person.email, otp: reset, password: "new-password" } });
    expect(await test.db.select().from(sessions)).toEqual([]);
    expect(await auth.api.signInEmail({ body: { email: person.email, password: "new-password" } })).toMatchObject({ twoFactorRedirect: true });
  });

  it("stays on when the password changes, and turning it off needs the password", async () => {
    const { browser } = await joinWithSecondStep();
    const changed = await auth.api.changePassword({ body: { currentPassword: person.password, newPassword: "new-password", revokeOtherSessions: true }, headers: browser, returnHeaders: true });
    const now = cookieFrom(changed.headers, browser.get("cookie") ?? "");
    expect(await whoIs(now)).toBe(person.email);
    expect(await callAuth(auth.api.disableTwoFactor({ body: { password: "wrong" }, headers: now }))).toMatchObject({ ok: false, code: "INVALID_PASSWORD" });
    expect(await auth.api.signInEmail({ body: { email: person.email, password: "new-password" } })).toMatchObject({ twoFactorRedirect: true });
    expect(await callAuth(auth.api.disableTwoFactor({ body: { password: "new-password" }, headers: now }))).toMatchObject({ ok: true });
    expect(await signIn("new-password")).toMatchObject({ ok: true, data: { user: { email: person.email } } });
  });

  it("doesn't stop an admin from viewing someone who has it", async () => {
    const guest = await joinWithSecondStep();
    const admin = await join({ name: "Hana", email: "hana@example.com", password: "hana-password" });
    const { headers } = await auth.api.startViewingAs({ body: { userId: guest.id }, headers: admin.browser, returnHeaders: true });
    expect(await whoIs(cookieFrom(headers, admin.browser.get("cookie") ?? ""))).toBe(person.email);
  });
});

describe("requests at the same moment", () => {
  it("create one account for one email", async () => {
    const answers = await Promise.all([callAuth(auth.api.signUpEmail({ body: person })), callAuth(auth.api.signUpEmail({ body: person }))]);
    expect(answers).toHaveLength(2);
    expect(await test.db.select().from(users)).toHaveLength(1);
    expect(await test.db.select().from(accounts)).toHaveLength(1);
  });
});

it("leaves the cookies of a session it only read to proxy.ts", () => {
  const plugin = (auth.options.plugins as BetterAuthPlugin[]).find(({ id }) => id === "next-cookies");
  const writesCookies = (path: string) => plugin?.hooks?.after?.some(({ matcher }) => matcher({ path } as Parameters<typeof matcher>[0]));
  expect([writesCookies("/get-session"), writesCookies("/sign-in/email")]).toEqual([false, true]);
});
