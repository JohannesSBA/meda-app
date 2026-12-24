// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const isAdmin = vi.hoisted(() => vi.fn(async () => false));
vi.mock("@/lib/admin/access", () => ({ isAdminAccount: isAdmin }));

const canUsePublicSide = vi.hoisted(() => vi.fn(async () => true));
vi.mock("@/lib/public-side", () => ({ canUsePublicSide }));

const loadMembership = vi.hoisted(() => vi.fn(async (): Promise<object | null> => null));
vi.mock("@/lib/organizations/workspace", () => ({ loadMembership }));

const signedInUser = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/app/auth/actions", () => ({ signOutAction: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/events/abc",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  redirect: vi.fn((path: string) => {
    throw new Error(`REDIRECT ${path}`);
  }),
}));

const { HeaderAccount } = await import("@/app/(app)/_components/header-account");

beforeEach(() => {
  vi.clearAllMocks();
});

describe("HeaderAccount", () => {
  it("shows the signed-in person's menu", async () => {
    signedInUser.mockResolvedValue({ id: "u1", name: "Abebe Bikila", email: "abebe@example.com", image: null });

    const html = renderToStaticMarkup(await HeaderAccount());

    expect(isAdmin).toHaveBeenCalledWith("u1");
    expect(html).toContain("AB");
    expect(html).toContain("abebe@example.com");
  });

  it("doesn't offer hosting while only partners add events", async () => {
    signedInUser.mockResolvedValue({ id: "u1", name: "Abebe Bikila", email: "abebe@example.com", image: null });
    expect(renderToStaticMarkup(await HeaderAccount())).toContain('href="/events/new"');
    canUsePublicSide.mockResolvedValueOnce(false);
    const html = renderToStaticMarkup(await HeaderAccount());
    expect(html).not.toContain('href="/events/new"');
    expect(html).toContain('href="/my-events"');
  });

  it("gives a partner account only what its workspace has", async () => {
    signedInUser.mockResolvedValue({ id: "u1", name: "Abebe Bikila", email: "abebe@example.com", image: null });
    loadMembership.mockResolvedValueOnce({ organizationId: "o1", organizationName: "Bole pitch", role: "manager", pausedAt: null });

    const html = renderToStaticMarkup(await HeaderAccount());

    expect(loadMembership).toHaveBeenCalledWith("u1");
    expect(html).toContain('href="/partner"');
    expect(html).not.toContain('href="/my-events"');
  });

  it("offers signed-out visitors a sign-in link instead of the menu", async () => {
    signedInUser.mockResolvedValue(null);

    const html = renderToStaticMarkup(await HeaderAccount());

    expect(html).toContain('href="/auth/sign-in?next=%2Fevents%2Fabc"');
    expect(html).toContain("Sign in");
    expect(html).not.toContain("Open your account menu");
    expect(isAdmin).not.toHaveBeenCalled();
  });
});
