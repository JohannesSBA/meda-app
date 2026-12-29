// @vitest-environment node
import { APIError } from "better-auth/api";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AUTH_COPY } from "@/lib/auth/copy";
import { tooManyTriesMessage } from "@/lib/limits/answer";

// Sign-in is faked at our thin wrapper (AGENTS.md §14); tests/services.tests/auth-create.test.ts runs the real one.

const api = vi.hoisted(() => ({
  signInEmail: vi.fn(),
  signUpEmail: vi.fn(),
  signOut: vi.fn(),
  sendVerificationOTP: vi.fn(),
  verifyEmailOTP: vi.fn(),
  verifyTOTP: vi.fn(),
  verifyBackupCode: vi.fn(),
  resetPasswordEmailOTP: vi.fn(),
  checkVerificationOTP: vi.fn(),
}));
const requestHeaders = vi.hoisted(() => new Headers());
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => requestHeaders }));
vi.mock("@/lib/db/client", () => ({ getDb: () => "db" }));
const findPasswordOwner = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/password-rules", async (original) => ({ ...(await original<typeof import("@/lib/auth/password-rules")>()), findPasswordOwner }));
const maySignUp = vi.hoisted(() => vi.fn(async () => true));
vi.mock("@/lib/auth/sign-up-access", () => ({ maySignUp }));
const isPersonKnown = vi.hoisted(() => vi.fn());
vi.mock("@/lib/people/queries", () => ({ isPersonKnown }));
const countSignedOutTry = vi.hoisted(() => vi.fn());
const giveBack = vi.hoisted(() => vi.fn());
const rememberBrowser = vi.hoisted(() => vi.fn());
const checkLimit = vi.hoisted(() => vi.fn());
vi.mock("@/lib/limits/service", () => ({ checkLimit }));
vi.mock("@/lib/auth/known-browser", () => ({ countSignedOutTry, rememberBrowser }));
const tellAboutAccountChange = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/change-emails", () => ({ tellAboutAccountChange }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));

const getSignedInUser = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/server", () => ({
  AFTER_SIGN_IN_PATH: "/dashboard",
  SECOND_STEP_PATH: "/auth/second-step",
  getSignedInUser,
  SIGN_UP_PATH: "/auth/sign-up",
  VERIFY_EMAIL_PATH: "/auth/verify-email",
  FORGOT_PASSWORD_PATH: "/auth/forgot-password",
  RESET_PASSWORD_PATH: "/auth/reset-password",
  PASSWORD_CHANGED_PATH: "/auth/sign-in?password=changed",
  getAuth: () => ({ api }),
}));

// The pending-email cookie, kept in a Map so tests can see what each step remembered.
const pending = vi.hoisted(() => new Map<string, string>());
vi.mock("@/lib/auth/pending-email", () => ({
  rememberPendingEmail: vi.fn(async (purpose: string, email: string) => void pending.set(purpose, email)),
  readPendingEmail: vi.fn(async (purpose: string) => pending.get(purpose) ?? null),
  forgetPendingEmail: vi.fn(async (purpose: string) => void pending.delete(purpose)),
}));

// Where to go after signing in: back to the page they asked for, or told about a signed-out device first (tests/services.tests/devices.test.ts).
const returnTo = vi.hoisted(() => ({ path: null as string | null }));
const finishSignIn = vi.hoisted(() => vi.fn());
vi.mock("@/lib/devices/service", () => ({ finishSignIn }));
vi.mock("@/lib/auth/return-cookie", () => ({
  rememberReturnPath: vi.fn(async (formData: FormData) => {
    returnTo.path = (formData.get("next") as string | null) ?? returnTo.path;
  }),
}));

const reportError = vi.hoisted(() => vi.fn());
vi.mock("@/lib/errors", async () => {
  const { createWithErrorReporting } = await import("@/lib/errors/with-error-reporting");
  return { reportError, withErrorReporting: createWithErrorReporting(reportError) };
});


const {
  requestPasswordResetAction,
  resendVerificationCodeAction,
  resetPasswordAction,
  secondStepAction,
  signInAction,
  signOutAction,
  signUpAction,
  verifyEmailAction,
} = await import("@/app/auth/actions");

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

const errors = AUTH_COPY.en.errors;
const TOO_MANY = tooManyTriesMessage(12);

// Next's real redirect() ends an action by throwing an error whose digest names the target.
function redirectTo(path: string) {
  return { digest: expect.stringContaining(`;${path};`) };
}

function refuse(code: string, status: "BAD_REQUEST" | "FORBIDDEN" | "UNAUTHORIZED" | "INTERNAL_SERVER_ERROR" = "BAD_REQUEST") {
  return new APIError(status, { code, message: code });
}

beforeEach(() => {
  vi.clearAllMocks();
  pending.clear();
  returnTo.path = null;
  finishSignIn.mockImplementation(async () => returnTo.path ?? "/dashboard");
  countSignedOutTry.mockResolvedValue({ ok: true, giveBack });
  checkLimit.mockResolvedValue({ ok: true });
  isPersonKnown.mockResolvedValue(true);
  findPasswordOwner.mockResolvedValue({ name: "Abebe", email: "abebe@example.com", minLength: 8 });
  for (const call of Object.values(api)) call.mockResolvedValue({ token: "token-1" });
});

const input = { email: "a@b.et", password: "secret" };

describe("secondStepAction (MED-44)", () => {
  it("signs in with the app's code or a backup code", async () => {
    const passed = { token: "token-2", user: { email: "a@b.et" } };
    api.verifyTOTP.mockResolvedValue(passed);
    api.verifyBackupCode.mockResolvedValue(passed);
    await expect(secondStepAction(null, form({ code: "123 456" }))).rejects.toMatchObject(redirectTo("/dashboard"));
    expect(api.verifyTOTP).toHaveBeenCalledWith({ body: { code: "123456" }, headers: requestHeaders });
    await expect(secondStepAction(null, form({ code: "K7M2P-X9QRT" }))).rejects.toMatchObject(redirectTo("/dashboard"));
    expect(api.verifyBackupCode).toHaveBeenCalledWith({ body: { code: "k7m2p-x9qrt" }, headers: requestHeaders });
    expect(rememberBrowser).toHaveBeenCalledWith("a@b.et");
    expect(finishSignIn).toHaveBeenCalledWith("token-2");
  });

  it("explains a wrong code, and checks none that can't be one or once there were too many", async () => {
    api.verifyTOTP.mockRejectedValue(refuse("INVALID_CODE", "UNAUTHORIZED"));
    expect((await secondStepAction(null, form({ code: "123456" })))?.error).toBe(errors.secondStepWrong);
    api.verifyTOTP.mockClear();
    expect((await secondStepAction(null, form({ code: "12" })))?.error).toBe(errors.secondStepInvalid);
    checkLimit.mockResolvedValue({ ok: false, waitMinutes: 12 });
    expect((await secondStepAction(null, form({ code: "123456" })))?.error).toBe(TOO_MANY);
    expect(api.verifyTOTP).not.toHaveBeenCalled();
    expect(reportError).not.toHaveBeenCalled();
  });

  it("has nothing to check for someone already signed in", async () => {
    getSignedInUser.mockResolvedValueOnce({ id: "u1" });
    await expect(secondStepAction(null, form({ code: "123456" }))).rejects.toMatchObject(redirectTo("/dashboard"));
    expect(api.verifyTOTP).not.toHaveBeenCalled();
  });
});

describe("signInAction", () => {
  it("signs in and goes to the dashboard", async () => {
    await expect(signInAction(null, form({ ...input, email: "A@B.et" }))).rejects.toMatchObject(redirectTo("/dashboard"));
    expect(api.signInEmail).toHaveBeenCalledWith({ body: input, headers: requestHeaders });
    expect(finishSignIn).toHaveBeenCalledExactlyOnceWith("token-1");
  });

  it("remembers the browser and gives the try back only for a right password (MED-42)", async () => {
    await expect(signInAction(null, form(input))).rejects.toMatchObject(redirectTo("/dashboard"));
    expect(rememberBrowser).toHaveBeenCalledExactlyOnceWith("a@b.et");
    expect(giveBack).toHaveBeenCalledOnce();
    api.signInEmail.mockRejectedValue(refuse("INVALID_EMAIL_OR_PASSWORD", "UNAUTHORIZED"));
    await signInAction(null, form(input));
    expect(rememberBrowser).toHaveBeenCalledOnce();
    expect(giveBack).toHaveBeenCalledOnce();
  });

  it("asks for the second step after a right password, and signs nobody in before it (MED-44)", async () => {
    api.signInEmail.mockResolvedValue({ twoFactorRedirect: true });
    await expect(signInAction(null, form(input))).rejects.toMatchObject(redirectTo("/auth/second-step"));
    expect(giveBack).toHaveBeenCalledOnce();
    expect(rememberBrowser).not.toHaveBeenCalled();
    expect(finishSignIn).not.toHaveBeenCalled();
  });

  it("goes back to the page the person was trying to open", async () => {
    await expect(signInAction(null, form({ ...input, next: "/my-events" }))).rejects.toMatchObject(redirectTo("/my-events"));
  });

  it("asks for a real email before trying anything", async () => {
    expect(await signInAction(null, form({ email: "a.b.et", password: "secret" }))).toEqual({ error: errors.emailInvalid, field: "email", values: { email: "a.b.et" } });
    expect(countSignedOutTry).not.toHaveBeenCalled();
    expect(api.signInEmail).not.toHaveBeenCalled();
  });

  it("explains wrong credentials and never echoes the password", async () => {
    api.signInEmail.mockRejectedValue(refuse("INVALID_EMAIL_OR_PASSWORD", "UNAUTHORIZED"));
    const state = await signInAction(null, form({ email: "a@b.et", password: "wrong" }));
    expect(state).toEqual({ error: errors.wrongCredentials, values: { email: "a@b.et" } });
    expect(JSON.stringify(state)).not.toContain("wrong");
    expect(reportError).not.toHaveBeenCalled();
  });

  it("tells a banned person", async () => {
    api.signInEmail.mockRejectedValue(refuse("BANNED_USER", "FORBIDDEN"));
    expect((await signInAction(null, form(input)))?.error).toBe(errors.banned);
  });

  it("emails an unconfirmed account a new code and goes to the code screen", async () => {
    api.signInEmail.mockRejectedValue(refuse("EMAIL_NOT_VERIFIED", "FORBIDDEN"));
    await expect(signInAction(null, form(input))).rejects.toMatchObject(redirectTo("/auth/verify-email"));
    expect(api.sendVerificationOTP).toHaveBeenCalledWith({ body: { email: "a@b.et", type: "email-verification" } });
    expect(pending.get("verify-email")).toBe("a@b.et");
  });

  it("checks no password once there were too many tries", async () => {
    countSignedOutTry.mockResolvedValue({ ok: false, waitMinutes: 12 });
    expect((await signInAction(null, form(input)))?.error).toBe(TOO_MANY);
    expect(countSignedOutTry).toHaveBeenCalledWith("signIn", "a@b.et");
    expect(api.signInEmail).not.toHaveBeenCalled();
  });

  it("reports an error code we don't know, without the email or password", async () => {
    api.signInEmail.mockRejectedValue(refuse("FAILED_TO_CREATE_SESSION", "INTERNAL_SERVER_ERROR"));
    expect((await signInAction(null, form(input)))?.error).toBe(errors.unknown);
    expect(reportError).toHaveBeenCalledOnce();
    const report = JSON.stringify(reportError.mock.calls[0]);
    expect(report).toContain("auth.sign_in");
    expect(report).not.toContain("a@b.et");
    expect(report).not.toContain("secret");
  });
});

describe("signUpAction", () => {
  it("creates no account with a password that is easy to guess (MED-46)", async () => {
    for (const password of ["ethiopia123", "Abebe Bikila"]) {
      const state = await signUpAction(null, form({ name: "Abebe Bikila", email: "abebe@example.com", password }));
      expect([errors.passwordCommon, errors.passwordOwnName]).toContain(state?.error);
    }
    expect(countSignedOutTry).not.toHaveBeenCalled();
    expect(api.signUpEmail).not.toHaveBeenCalled();
  });

  const valid = { name: "Abebe Bikila", email: "abebe@example.com", password: "marathon-1960" };
  const user = { id: "new-person", name: valid.name, email: valid.email };
  beforeEach(() => void api.signUpEmail.mockResolvedValue({ token: null, user }));

  it("creates the account and asks for the emailed code", async () => {
    await expect(signUpAction(null, form(valid))).rejects.toMatchObject(redirectTo("/auth/verify-email"));
    expect(api.signUpEmail).toHaveBeenCalledWith({ body: valid });
    expect(api.sendVerificationOTP).toHaveBeenCalledWith({ body: { email: valid.email, type: "email-verification" } });
    expect(pending.get("verify-email")).toBe(valid.email);
  });

  it("asks for a longer password before creating anything", async () => {
    expect((await signUpAction(null, form({ ...valid, password: "short" })))?.error).toBe(errors.passwordTooShort);
    expect(api.signUpEmail).not.toHaveBeenCalled();
  });

  it("creates nothing for an address without an invite while sign-up is by invite only", async () => {
    maySignUp.mockResolvedValueOnce(false);
    expect(await signUpAction(null, form({ name: "Abebe", email: "stranger@example.com", password: "long-enough" }))).toEqual({
      error: AUTH_COPY.en.errors.inviteOnly,
      values: { name: "Abebe", email: "stranger@example.com" },
    });
    expect(maySignUp).toHaveBeenCalledWith({ email: "stranger@example.com", now: expect.any(Date) });
    expect(api.signUpEmail).not.toHaveBeenCalled();
    expect(api.sendVerificationOTP).not.toHaveBeenCalled();
  });

  it("tells people when the email already has an account, and emails nobody", async () => {
    isPersonKnown.mockResolvedValue(false);
    expect(await signUpAction(null, form(valid))).toEqual({ error: errors.emailTaken, values: { name: "Abebe Bikila", email: "abebe@example.com" } });
    expect(api.sendVerificationOTP).not.toHaveBeenCalled();
  });

  it("creates nothing once there were too many tries", async () => {
    checkLimit.mockResolvedValue({ ok: false, waitMinutes: 12 });
    expect((await signUpAction(null, form(valid)))?.error).toBe(TOO_MANY);
    expect(api.signUpEmail).not.toHaveBeenCalled();
  });
});

describe("verifyEmailAction", () => {
  it("sends people who never started sign-up back to it", async () => {
    await expect(verifyEmailAction(null, form({ code: "123456" }))).rejects.toMatchObject(redirectTo("/auth/sign-up"));
    expect(api.verifyEmailOTP).not.toHaveBeenCalled();
  });

  it("checks the code, forgets the email and opens the page the person was trying to reach", async () => {
    pending.set("verify-email", "abebe@example.com");
    returnTo.path = "/events/abc";
    await expect(verifyEmailAction(null, form({ code: "123 456" }))).rejects.toMatchObject(redirectTo("/events/abc"));
    expect(api.verifyEmailOTP).toHaveBeenCalledWith({ body: { email: "abebe@example.com", otp: "123456" }, headers: requestHeaders });
    expect(finishSignIn).toHaveBeenCalledExactlyOnceWith("token-1");
    expect(pending.has("verify-email")).toBe(false);
  });

  it("asks again for a code that isn't 6 digits", async () => {
    pending.set("verify-email", "abebe@example.com");
    expect(await verifyEmailAction(null, form({ code: "12a" }))).toEqual({ error: errors.codeInvalid, field: "code", values: {} });
    expect(api.verifyEmailOTP).not.toHaveBeenCalled();
  });

  it("explains a wrong or expired code without reporting it", async () => {
    pending.set("verify-email", "abebe@example.com");
    api.verifyEmailOTP.mockRejectedValue(refuse("INVALID_OTP"));
    expect((await verifyEmailAction(null, form({ code: "000000" })))?.error).toBe(errors.codeWrong);
    expect(pending.get("verify-email")).toBe("abebe@example.com");
    expect(reportError).not.toHaveBeenCalled();
  });

  it("checks no code once there were too many tries", async () => {
    pending.set("verify-email", "abebe@example.com");
    countSignedOutTry.mockResolvedValue({ ok: false, waitMinutes: 12 });
    expect((await verifyEmailAction(null, form({ code: "123456" })))?.error).toBe(TOO_MANY);
    expect(api.verifyEmailOTP).not.toHaveBeenCalled();
  });
});

describe("resendVerificationCodeAction", () => {
  beforeEach(() => void pending.set("verify-email", "abebe@example.com"));

  it("sends a new confirmation code", async () => {
    expect(await resendVerificationCodeAction()).toEqual({ notice: AUTH_COPY.en.verifyEmail.resent });
    expect(api.sendVerificationOTP).toHaveBeenCalledWith({ body: { email: "abebe@example.com", type: "email-verification" } });
  });

  it("stops filling an inbox", async () => {
    countSignedOutTry.mockResolvedValue({ ok: false, waitMinutes: 12 });
    expect(await resendVerificationCodeAction()).toEqual({ error: TOO_MANY });
    expect(countSignedOutTry).toHaveBeenCalledWith("sendCode", "abebe@example.com");
    expect(api.sendVerificationOTP).not.toHaveBeenCalled();
  });
});

describe("requestPasswordResetAction", () => {
  it("emails a reset code and moves to the reset screen", async () => {
    await expect(requestPasswordResetAction(null, form({ email: "Abebe@Example.com" }))).rejects.toMatchObject(redirectTo("/auth/reset-password"));
    expect(api.sendVerificationOTP).toHaveBeenCalledWith({ body: { email: "abebe@example.com", type: "forget-password" } });
    expect(pending.get("reset-password")).toBe("abebe@example.com");
  });

  it("checks the email first, and stops after too many requests", async () => {
    expect((await requestPasswordResetAction(null, form({ email: "nope" })))?.error).toBe(errors.emailInvalid);
    countSignedOutTry.mockResolvedValue({ ok: false, waitMinutes: 12 });
    expect((await requestPasswordResetAction(null, form({ email: "abebe@example.com" })))?.error).toBe(TOO_MANY);
    expect(api.sendVerificationOTP).not.toHaveBeenCalled();
  });
});

describe("resetPasswordAction", () => {
  const filled = { code: "123456", password: "new-password" };

  it("sends people who never asked for a code to the start", async () => {
    await expect(resetPasswordAction(null, form(filled))).rejects.toMatchObject(redirectTo("/auth/forgot-password"));
  });

  it("changes the password and asks the person to sign in with it", async () => {
    pending.set("reset-password", "abebe@example.com");
    await expect(resetPasswordAction(null, form(filled))).rejects.toMatchObject(redirectTo("/auth/sign-in?password=changed"));
    expect(api.resetPasswordEmailOTP).toHaveBeenCalledWith({ body: { email: "abebe@example.com", otp: "123456", password: "new-password" } });
    expect(pending.has("reset-password")).toBe(false);
    expect(tellAboutAccountChange).toHaveBeenCalledWith({ email: "abebe@example.com" }, "password");
  });

  it("checks the new password first, and stops after too many tries", async () => {
    pending.set("reset-password", "abebe@example.com");
    expect((await resetPasswordAction(null, form({ ...filled, password: "short" })))?.error).toBe(errors.passwordTooShort);
    countSignedOutTry.mockResolvedValue({ ok: false, waitMinutes: 12 });
    expect((await resetPasswordAction(null, form(filled)))?.error).toBe(TOO_MANY);
    expect(api.resetPasswordEmailOTP).not.toHaveBeenCalled();
  });

  it("refuses an easy or too short new password only once the code is right (MED-46)", async () => {
    pending.set("reset-password", "abebe@example.com");
    expect((await resetPasswordAction(null, form({ ...filled, password: "ethiopia123" })))?.error).toBe(errors.passwordCommon);
    findPasswordOwner.mockResolvedValue({ name: "Abebe", email: "abebe@example.com", minLength: 12 });
    expect((await resetPasswordAction(null, form({ ...filled, password: "ten-goats" })))?.error).toBe(errors.passwordTooShortFor(12));

    // Someone guessing codes must not learn which accounts need a longer one.
    api.checkVerificationOTP.mockRejectedValue(refuse("INVALID_OTP", "BAD_REQUEST"));
    expect((await resetPasswordAction(null, form({ ...filled, password: "ten-goats" })))?.error).toBe(errors.codeWrong);
    expect(api.resetPasswordEmailOTP).not.toHaveBeenCalled();
  });

  it("explains a code that had too many wrong tries", async () => {
    pending.set("reset-password", "abebe@example.com");
    api.resetPasswordEmailOTP.mockRejectedValue(refuse("TOO_MANY_ATTEMPTS", "FORBIDDEN"));
    expect((await resetPasswordAction(null, form(filled)))?.error).toBe(errors.codeWrong);
  });
});

describe("signOutAction", () => {
  it("signs out and returns to the home page", async () => {
    await expect(signOutAction()).rejects.toMatchObject(redirectTo("/"));
    expect(api.signOut).toHaveBeenCalledWith({ headers: requestHeaders });
  });

  it("stays on the page and says so when signing out is refused", async () => {
    api.signOut.mockRejectedValue(refuse("FAILED", "INTERNAL_SERVER_ERROR"));
    expect(await signOutAction()).toEqual({ error: errors.signOutFailed });
    expect(reportError).toHaveBeenCalledOnce();
  });

  it("reports a crash and rethrows it", async () => {
    api.signOut.mockRejectedValue(new Error("socket hang up"));
    await expect(signOutAction()).rejects.toThrow("socket hang up");
    expect(reportError).toHaveBeenCalledWith(expect.any(Error), { operation: "auth.sign_out" });
  });
});
