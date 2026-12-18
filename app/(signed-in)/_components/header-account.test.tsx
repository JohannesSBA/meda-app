// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const signedInUser = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/app/auth/actions", () => ({ signOutAction: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => {
    throw new Error(`REDIRECT ${path}`);
  }),
}));

const { HeaderAccount } = await import("@/app/(signed-in)/_components/header-account");

beforeEach(() => {
  vi.clearAllMocks();
});

describe("HeaderAccount", () => {
  it("shows the signed-in person's menu", async () => {
    signedInUser.mockResolvedValue({ id: "u1", name: "Abebe Bikila", email: "abebe@example.com", image: null });

    const html = renderToStaticMarkup(await HeaderAccount());

    expect(html).toContain("AB");
    expect(html).toContain("abebe@example.com");
  });

  it("sends someone whose session expired to sign in", async () => {
    signedInUser.mockResolvedValue(null);

    await expect(HeaderAccount()).rejects.toThrow("REDIRECT /auth/sign-in");
  });
});
