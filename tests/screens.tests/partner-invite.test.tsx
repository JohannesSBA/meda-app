import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
const blocked = vi.fn();
const loadPartnerInvite = vi.fn();
const acceptPartnerInvite = vi.fn();
const featureEnabled = vi.fn();
vi.mock("@/lib/feature-flags/service", () => ({ featureEnabled }));
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in", SIGN_UP_PATH: "/auth/sign-up" }));
vi.mock("@/lib/admin/viewing-as", () => ({ blockedWhileViewingAs: blocked }));
const hasChosenLocale = vi.fn(async () => true);
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en", hasChosenLocale }));
vi.mock("@/lib/i18n/actions", () => ({ setLocaleAction: vi.fn() }));
vi.mock("@/lib/organizations/service", () => ({ loadPartnerInvite, acceptPartnerInvite }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
}));

const { PartnerInviteView } = await import("@/app/(app)/partner-invite/[code]/_components/partner-invite-view");
const { acceptPartnerInviteAction } = await import("@/app/(app)/partner-invite/[code]/actions");

const USER = { id: "owner-1", email: "owner@pitch.et", name: "Owner" };

async function show(view: object, user: typeof USER | null = USER) {
  signedInUser.mockResolvedValue(user);
  loadPartnerInvite.mockResolvedValue(view);
  render(await PartnerInviteView({ params: Promise.resolve({ code: "abc" }) }));
}

beforeEach(() => {
  vi.clearAllMocks();
  blocked.mockResolvedValue(null);
  featureEnabled.mockResolvedValue(true);
  signedInUser.mockResolvedValue(USER);
});

describe("partner invite page", () => {
  it("sends a new owner to sign up and back here", async () => {
    await show({ state: "sign-up", role: "owner", organizationName: "Bole pitch", email: "owner@pitch.et" }, null);
    expect(screen.getByRole("heading", { name: "Run Bole pitch on Meda" })).toBeInTheDocument();
    expect(screen.getByText(/create your account with that address/)).toHaveTextContent("owner@pitch.et");
    expect(screen.getAllByRole("listitem").find((step) => step.getAttribute("aria-current") === "step")).toHaveTextContent("1. Create your account");
    expect(screen.getByRole("link", { name: "Create account" })).toHaveAttribute("href", "/auth/sign-up?next=%2Fpartner-invite%2Fabc");
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/auth/sign-in?next=%2Fpartner-invite%2Fabc");
  });

  it("offers to accept only when the person can", async () => {
    await show({ state: "ready", role: "owner", organizationName: "Bole pitch", email: "owner@pitch.et" });
    expect(screen.getByRole("button", { name: "Accept invite" })).toBeEnabled();
  });

  it("tells staff they join, not own", async () => {
    await show({ state: "ready", role: "manager", organizationName: "Bole pitch", email: "owner@pitch.et" });
    expect(screen.getByRole("heading", { name: "Join Bole pitch on Meda" })).toBeInTheDocument();
    expect(screen.getByText(/Accept to join the staff\. Your role: Manager\./)).toBeInTheDocument();
  });

  it("asks for a language only until one is picked (MED-85)", async () => {
    const view = { state: "sign-up", role: "manager", organizationName: "Bole pitch", email: "a@pitch.et" };
    await show(view, null);
    expect(screen.queryByRole("button", { name: "አማርኛ" })).not.toBeInTheDocument();
    hasChosenLocale.mockResolvedValueOnce(false);
    await show(view, null);
    expect(screen.getByRole("button", { name: "አማርኛ" })).toBeInTheDocument();
  });

  it("says who to ask for a new link once it has expired (MED-85)", async () => {
    await show({ state: "expired", organizationName: "Bole pitch", role: "receptionist" }, null);
    expect(screen.getByText("Ask the owner of Bole pitch to send you a new one.")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    await show({ state: "expired", organizationName: "Bole pitch", role: "owner" }, null);
    expect(screen.getByText("Ask Meda for a new one for Bole pitch.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Contact Meda" })).toHaveAttribute("href", "/contact");
  });

  it.each([
    [{ state: "accepted", organizationName: "Bole pitch" }, "You're part of Bole pitch"],
    [{ state: "wrong-email", organizationName: "Bole pitch", email: "other@pitch.et" }, "This invite is for another address"],
    [{ state: "invalid" }, "This link doesn't work"],
    [{ state: "closed" }, "Partner accounts aren't open yet"],
    [{ state: "existing-account", organizationName: "Bole pitch", email: "owner@pitch.et" }, "This account can't become a partner account"],
  ])("explains %o without a button", async (view, title) => {
    await show(view);
    expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("accepting", () => {
  it("accepts as the signed-in person and opens the workspace", async () => {
    acceptPartnerInvite.mockResolvedValue({ ok: true, role: "owner" });
    await expect(acceptPartnerInviteAction("abc")).rejects.toThrow(/^redirected to \/partner$/);
    expect(acceptPartnerInvite).toHaveBeenCalledWith({ code: "abc", user: USER, now: expect.any(Date) });
  });

  it("welcomes staff with what they can do, while the setup screens are on (MED-82)", async () => {
    acceptPartnerInvite.mockResolvedValue({ ok: true, role: "receptionist" });
    await expect(acceptPartnerInviteAction("abc")).rejects.toThrow("redirected to /partner/welcome");
    featureEnabled.mockResolvedValue(false);
    await expect(acceptPartnerInviteAction("abc")).rejects.toThrow(/^redirected to \/partner$/);
  });

  it("says why it was refused", async () => {
    acceptPartnerInvite.mockResolvedValue({ ok: false, reason: "expired" });
    expect(await acceptPartnerInviteAction("abc")).toEqual({ error: "This invite has expired. Ask whoever invited you for a new one." });
  });

  it("needs an account, and isn't done by an admin viewing as someone", async () => {
    blocked.mockResolvedValue("Not while viewing as someone");
    expect(await acceptPartnerInviteAction("abc")).toEqual({ error: "Not while viewing as someone" });
    signedInUser.mockResolvedValue(null);
    await expect(acceptPartnerInviteAction("abc")).rejects.toThrow("redirected to /auth/sign-in?next=%2Fpartner-invite%2Fabc");
    expect(acceptPartnerInvite).not.toHaveBeenCalled();
  });
});
