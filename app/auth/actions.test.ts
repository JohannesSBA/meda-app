// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AUTH_COPY } from "@/lib/auth/copy";

// Neon Auth is faked at our thin wrapper (AGENTS.md §14); nothing here touches the network.
const synchronizeAuthProfile = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/lib/people/service", () => ({ synchronizeAuthProfile }));

const fakeAuth = vi.hoisted(() => ({
  signIn: { email: vi.fn() },
  signUp: { email: vi.fn() },
  signOut: vi.fn(),
  emailOtp: { sendVerificationOtp: vi.fn(), verifyEmail: vi.fn(), resetPassword: vi.fn() },
}));

vi.mock("@/lib/auth/server", () => ({
  AFTER_SIGN_IN_PATH: "/dashboard",
  SIGN_UP_PATH: "/auth/sign-up",
  VERIFY_EMAIL_PATH: "/auth/verify-email",
  FORGOT_PASSWORD_PATH: "/auth/forgot-password",
  RESET_PASSWORD_PATH: "/auth/reset-password",
  PASSWORD_CHANGED_PATH: "/auth/sign-in?password=changed",
  getAuth: () => fakeAuth,
}));

// The pending-email cookie, kept in a Map so tests can see what each step remembered.
const pending = vi.hoisted(() => new Map<string, string>());
vi.mock("@/lib/auth/pending-email", () => ({
  rememberPendingEmail: vi.fn(async (purpose: string, email: string) => void pending.set(purpose, email)),
  readPendingEmail: vi.fn(async (purpose: string) => pending.get(purpose) ?? null),
  forgetPendingEmail: vi.fn(async (purpose: string) => void pending.delete(purpose)),
}));

// The page remembered when the proxy sent someone to sign in (lib/auth/return-cookie.ts).
const returnTo = vi.hoisted(() => ({ path: null as string | null }));
vi.mock("@/lib/auth/return-cookie", () => ({
  takeReturnPath: vi.fn(async (fallback: string) => {
    const path = returnTo.path ?? fallback;
    returnTo.path = null;
    return path;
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

// Next's real redirect() ends an action by throwing an error whose digest names the target.
function redirectTo(path: string) {
  return { digest: expect.stringContaining(`;${path};`) };
}

function apiError(code: string, status = 400) {
  return { data: null, error: { code, message: "", status, statusText: "" } };
}

beforeEach(() => {
  vi.clearAllMocks();
  pending.clear();
  returnTo.path = null;
});

describe("signInAction", () => {
  it("signs in and goes to the account page", async () => {
    fakeAuth.signIn.email.mockResolvedValue({ data: {}, error: null });

    await expect(signInAction(null, form({ email: "A@B.et", password: "secret" }))).rejects.toMatchObject(redirectTo("/dashboard"));
    expect(fakeAuth.signIn.email).toHaveBeenCalledWith({ email: "a@b.et", password: "secret" });
  });

  it("goes back to the page the person was trying to open", async () => {
    fakeAuth.signIn.email.mockResolvedValue({ data: {}, error: null });
    returnTo.path = "/my-events";

    await expect(signInAction(null, form({ email: "a@b.et", password: "secret" }))).rejects.toMatchObject(redirectTo("/my-events"));
  });

  it("stops before calling Neon Auth when the email is mistyped", async () => {
    const state = await signInAction(null, form({ email: "a.b.et", password: "secret" }));

    expect(state).toEqual({ error: errors.emailInvalid, values: { email: "a.b.et" } });
    expect(fakeAuth.signIn.email).not.toHaveBeenCalled();
  });

  it("explains wrong credentials and never echoes the password", async () => {
    fakeAuth.signIn.email.mockResolvedValue({
      data: null,
      error: { code: "invalid_credentials", message: "Invalid", status: 401, statusText: "" },
    });

    const state = await signInAction(null, form({ email: "a@b.et", password: "wrong" }));

    expect(state).toEqual({ error: errors.wrongCredentials, values: { email: "a@b.et" } });
    expect(JSON.stringify(state)).not.toContain("wrong");
    expect(reportError).not.toHaveBeenCalled();
  });

  it("sends an unconfirmed account to the code screen", async () => {
    fakeAuth.signIn.email.mockResolvedValue(apiError("email_not_confirmed", 403));

    await expect(signInAction(null, form({ email: "a@b.et", password: "secret" }))).rejects.toMatchObject(redirectTo("/auth/verify-email"));
    expect(pending.get("verify-email")).toBe("a@b.et");
  });

  it("reports an error code we don't know, without the email or password", async () => {
    fakeAuth.signIn.email.mockResolvedValue(apiError("something_new", 500));

    const state = await signInAction(null, form({ email: "a@b.et", password: "secret" }));

    expect(state?.error).toBe(errors.unknown);
    expect(reportError).toHaveBeenCalledOnce();
    const report = JSON.stringify(reportError.mock.calls[0]);
    expect(report).toContain("auth.sign_in");
    expect(report).not.toContain("a@b.et");
    expect(report).not.toContain("secret");
  });
});

describe("signUpAction", () => {
  const valid = { name: "Abebe Bikila", email: "abebe@example.com", password: "marathon" };

  it("creates the account and asks for the emailed code", async () => {
    fakeAuth.signUp.email.mockResolvedValue({ data: { user: { id: "new-person", name: "Hana", email: "hana@example.com", emailVerified: false } }, error: null });

    await expect(signUpAction(null, form(valid))).rejects.toMatchObject(redirectTo("/auth/verify-email"));
    expect(fakeAuth.signUp.email).toHaveBeenCalledWith(valid);
    expect(synchronizeAuthProfile).toHaveBeenCalledWith(expect.objectContaining({ id: "new-person", emailVerified: false }));
    expect(pending.get("verify-email")).toBe(valid.email);
  });

  it("goes straight to the account page when no confirmation is needed", async () => {
    fakeAuth.signUp.email.mockResolvedValue({ data: { user: { emailVerified: true } }, error: null });

    await expect(signUpAction(null, form(valid))).rejects.toMatchObject(redirectTo("/dashboard"));
    expect(pending.size).toBe(0);
  });

  it("stops before calling Neon Auth when the password is too short", async () => {
    const state = await signUpAction(null, form({ ...valid, password: "short" }));

    expect(state?.error).toBe(errors.passwordTooShort);
    expect(fakeAuth.signUp.email).not.toHaveBeenCalled();
  });

  it("tells people when the email already has an account", async () => {
    fakeAuth.signUp.email.mockResolvedValue({
      data: null,
      error: { code: "user_already_exists", message: "", status: 422, statusText: "" },
    });

    const state = await signUpAction(null, form(valid));

    expect(state).toEqual({
      error: errors.emailTaken,
      values: { name: "Abebe Bikila", email: "abebe@example.com" },
    });
  });

  it("says when the sign-in service can't be reached", async () => {
    fakeAuth.signUp.email.mockResolvedValue({
      data: null,
      error: { code: "NETWORK_TIMEOUT", message: "", status: 0, statusText: "" },
    });

    expect((await signUpAction(null, form(valid)))?.error).toBe(errors.unreachable);
  });
});

describe("verifyEmailAction", () => {
  it("sends people who never started sign-up back to it", async () => {
    await expect(verifyEmailAction(null, form({ code: "123456" }))).rejects.toMatchObject(redirectTo("/auth/sign-up"));
    expect(fakeAuth.emailOtp.verifyEmail).not.toHaveBeenCalled();
  });

  it("checks the code, forgets the email and opens the account", async () => {
    pending.set("verify-email", "abebe@example.com");
    fakeAuth.emailOtp.verifyEmail.mockResolvedValue({ data: {}, error: null });

    await expect(verifyEmailAction(null, form({ code: "123 456" }))).rejects.toMatchObject(redirectTo("/dashboard"));
    expect(fakeAuth.emailOtp.verifyEmail).toHaveBeenCalledWith({ email: "abebe@example.com", otp: "123456" });
    expect(pending.has("verify-email")).toBe(false);
  });

  it("opens the page the person was trying to reach before signing up", async () => {
    pending.set("verify-email", "abebe@example.com");
    returnTo.path = "/events/abc";
    fakeAuth.emailOtp.verifyEmail.mockResolvedValue({ data: {}, error: null });

    await expect(verifyEmailAction(null, form({ code: "123456" }))).rejects.toMatchObject(redirectTo("/events/abc"));
  });

  it("asks again for a code that isn't 6 digits", async () => {
    pending.set("verify-email", "abebe@example.com");

    expect(await verifyEmailAction(null, form({ code: "12a" }))).toEqual({ error: errors.codeInvalid, values: {} });
    expect(fakeAuth.emailOtp.verifyEmail).not.toHaveBeenCalled();
  });

  it("explains a wrong or expired code without reporting it", async () => {
    pending.set("verify-email", "abebe@example.com");
    fakeAuth.emailOtp.verifyEmail.mockResolvedValue(apiError("validation_failed"));

    expect((await verifyEmailAction(null, form({ code: "000000" })))?.error).toBe(errors.codeWrong);
    expect(pending.get("verify-email")).toBe("abebe@example.com");
    expect(reportError).not.toHaveBeenCalled();
  });
});

describe("resendVerificationCodeAction", () => {
  it("sends a new confirmation code", async () => {
    pending.set("verify-email", "abebe@example.com");
    fakeAuth.emailOtp.sendVerificationOtp.mockResolvedValue({ data: {}, error: null });

    expect(await resendVerificationCodeAction()).toEqual({ notice: AUTH_COPY.en.verifyEmail.resent });
    expect(fakeAuth.emailOtp.sendVerificationOtp).toHaveBeenCalledWith({
      email: "abebe@example.com",
      type: "email-verification",
    });
  });

  it("passes on a rate limit", async () => {
    pending.set("verify-email", "abebe@example.com");
    fakeAuth.emailOtp.sendVerificationOtp.mockResolvedValue(apiError("over_request_rate_limit", 429));

    expect(await resendVerificationCodeAction()).toEqual({ error: errors.tooManyTries });
  });
});

describe("requestPasswordResetAction", () => {
  it("emails a reset code and moves to the reset screen", async () => {
    fakeAuth.emailOtp.sendVerificationOtp.mockResolvedValue({ data: {}, error: null });

    await expect(requestPasswordResetAction(null, form({ email: "Abebe@Example.com" }))).rejects.toMatchObject(redirectTo("/auth/reset-password"));
    expect(fakeAuth.emailOtp.sendVerificationOtp).toHaveBeenCalledWith({
      email: "abebe@example.com",
      type: "forget-password",
    });
    expect(pending.get("reset-password")).toBe("abebe@example.com");
  });

  it("acts the same for an email with no account, so nobody can probe who signed up", async () => {
    fakeAuth.emailOtp.sendVerificationOtp.mockResolvedValue(apiError("user_not_found", 404));

    await expect(requestPasswordResetAction(null, form({ email: "nobody@example.com" }))).rejects.toMatchObject(redirectTo("/auth/reset-password"));
  });

  it("checks the email before calling Neon Auth", async () => {
    expect((await requestPasswordResetAction(null, form({ email: "nope" })))?.error).toBe(errors.emailInvalid);
    expect(fakeAuth.emailOtp.sendVerificationOtp).not.toHaveBeenCalled();
  });
});

describe("resetPasswordAction", () => {
  it("sends people who never asked for a code to the start", async () => {
    await expect(resetPasswordAction(null, form({ code: "123456", password: "new-password" }))).rejects.toMatchObject(redirectTo("/auth/forgot-password"));
  });

  it("changes the password and asks the person to sign in with it", async () => {
    pending.set("reset-password", "abebe@example.com");
    fakeAuth.emailOtp.resetPassword.mockResolvedValue({ data: {}, error: null });

    await expect(resetPasswordAction(null, form({ code: "123456", password: "new-password" }))).rejects.toMatchObject(redirectTo("/auth/sign-in?password=changed"));
    expect(fakeAuth.emailOtp.resetPassword).toHaveBeenCalledWith({
      email: "abebe@example.com",
      otp: "123456",
      password: "new-password",
    });
    expect(pending.has("reset-password")).toBe(false);
  });

  it("checks the new password before calling Neon Auth", async () => {
    pending.set("reset-password", "abebe@example.com");

    expect((await resetPasswordAction(null, form({ code: "123456", password: "short" })))?.error).toBe(
      errors.passwordTooShort,
    );
    expect(fakeAuth.emailOtp.resetPassword).not.toHaveBeenCalled();
  });

  it("explains too many wrong codes", async () => {
    pending.set("reset-password", "abebe@example.com");
    fakeAuth.emailOtp.resetPassword.mockResolvedValue(apiError("feature_not_supported", 403));

    expect((await resetPasswordAction(null, form({ code: "123456", password: "new-password" })))?.error).toBe(
      errors.codeWrong,
    );
  });
});

describe("thrown errors", () => {
  it("reports a crash inside an action and rethrows it", async () => {
    fakeAuth.signOut.mockRejectedValue(new Error("socket hang up"));

    await expect(signOutAction()).rejects.toThrow("socket hang up");
    expect(reportError).toHaveBeenCalledWith(expect.any(Error), { operation: "auth.sign_out" });
  });
});

describe("signOutAction", () => {
  it("signs out and returns to the home page", async () => {
    fakeAuth.signOut.mockResolvedValue({ data: {}, error: null });

    await expect(signOutAction()).rejects.toMatchObject(redirectTo("/"));
    expect(fakeAuth.signOut).toHaveBeenCalledOnce();
  });

  it("stays on the page and says so when signing out fails", async () => {
    fakeAuth.signOut.mockResolvedValue({
      data: null,
      error: { code: "NETWORK_TIMEOUT", message: "", status: 0, statusText: "" },
    });

    await expect(signOutAction()).resolves.toEqual({ error: errors.signOutFailed });
  });
});
