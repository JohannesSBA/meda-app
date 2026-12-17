// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AUTH_COPY } from "@/lib/auth/copy";

// Neon Auth is faked at our thin wrapper (AGENTS.md §14); nothing here touches the network.
const fakeAuth = vi.hoisted(() => ({
  signIn: { email: vi.fn() },
  signUp: { email: vi.fn() },
  signOut: vi.fn(),
}));

vi.mock("@/lib/auth/server", () => ({
  AFTER_SIGN_IN_PATH: "/account",
  getAuth: () => fakeAuth,
}));

// Next's redirect() ends the action by throwing; mirror that so code after it can't run.
vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => {
    throw new Error(`REDIRECT ${path}`);
  }),
}));

const { signInAction, signOutAction, signUpAction } = await import("@/app/auth/actions");

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

const errors = AUTH_COPY.errors;

beforeEach(() => {
  vi.clearAllMocks();
});

describe("signInAction", () => {
  it("signs in and goes to the account page", async () => {
    fakeAuth.signIn.email.mockResolvedValue({ data: {}, error: null });

    await expect(signInAction(null, form({ email: "A@B.et", password: "secret" }))).rejects.toThrow(
      "REDIRECT /account",
    );
    expect(fakeAuth.signIn.email).toHaveBeenCalledWith({ email: "a@b.et", password: "secret" });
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
  });
});

describe("signUpAction", () => {
  const valid = { name: "Abebe Bikila", email: "abebe@example.com", password: "marathon" };

  it("creates the account and goes to the account page", async () => {
    fakeAuth.signUp.email.mockResolvedValue({ data: {}, error: null });

    await expect(signUpAction(null, form(valid))).rejects.toThrow("REDIRECT /account");
    expect(fakeAuth.signUp.email).toHaveBeenCalledWith(valid);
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

describe("signOutAction", () => {
  it("signs out and returns to the home page", async () => {
    fakeAuth.signOut.mockResolvedValue({ data: {}, error: null });

    await expect(signOutAction()).rejects.toThrow("REDIRECT /");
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
