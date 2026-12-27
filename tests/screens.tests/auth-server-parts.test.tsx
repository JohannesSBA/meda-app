// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AUTH_COPY } from "@/lib/auth/copy";
import { UrlToast } from "@/components/ui/toaster";

const signedInUser = vi.hoisted(() => vi.fn());
const sessionCookie = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/server", () => ({
  AFTER_SIGN_IN_PATH: "/dashboard",
  getSignedInUser: signedInUser,
  hasSessionCookie: sessionCookie,
}));

const pendingEmail = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/pending-email", () => ({ readPendingEmail: pendingEmail }));

vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => {
    throw new Error(`REDIRECT ${path}`);
  }),
}));

const { RedirectIfSignedIn } = await import("@/app/auth/_components/redirect-if-signed-in");
const { PendingEmailIntro } = await import("@/app/auth/_components/pending-email-intro");
const { PasswordChangedNotice } = await import("@/app/auth/_components/password-changed-notice");

beforeEach(() => {
  vi.clearAllMocks();
});

describe("RedirectIfSignedIn", () => {
  it("sends someone already signed in to their dashboard", async () => {
    sessionCookie.mockResolvedValue(true);
    signedInUser.mockResolvedValue({ id: "u1", name: "Abebe", email: "abebe@example.com" });

    await expect(RedirectIfSignedIn()).rejects.toThrow("REDIRECT /dashboard");
  });

  it("lets someone with an expired session see the form", async () => {
    sessionCookie.mockResolvedValue(true);
    signedInUser.mockResolvedValue(null);

    await expect(RedirectIfSignedIn()).resolves.toBeNull();
  });

  it("doesn't look up a session for visitors with no session cookie", async () => {
    sessionCookie.mockResolvedValue(false);

    await expect(RedirectIfSignedIn()).resolves.toBeNull();
    expect(signedInUser).not.toHaveBeenCalled();
  });
});

describe("PendingEmailIntro", () => {
  const props = { purpose: "verify-email" as const, template: AUTH_COPY.en.verifyEmail.intro, startPath: "/auth/sign-up" };

  it("names the address the code went to, partly hidden", async () => {
    pendingEmail.mockResolvedValue("abebe@example.com");

    const html = renderToStaticMarkup(await PendingEmailIntro(props));

    expect(html).toContain("ab•••@example.com");
    expect(html).not.toContain("abebe@");
  });

  it("sends visitors who skipped the first step back to it", async () => {
    pendingEmail.mockResolvedValue(null);

    await expect(PendingEmailIntro(props)).rejects.toThrow("REDIRECT /auth/sign-up");
  });
});

describe("PasswordChangedNotice", () => {
  it("confirms a finished reset with a toast that takes the flag out of the address", async () => {
    const notice = await PasswordChangedNotice({ searchParams: Promise.resolve({ password: "changed" }) });

    expect(notice).toMatchObject({ type: UrlToast, props: { kind: "success", text: AUTH_COPY.en.signIn.passwordChanged, param: "password" } });
  });

  it("stays hidden otherwise", async () => {
    await expect(PasswordChangedNotice({ searchParams: Promise.resolve({}) })).resolves.toBeNull();
  });
});
