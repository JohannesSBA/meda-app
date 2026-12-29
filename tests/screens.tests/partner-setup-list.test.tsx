// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const loadSetupList = vi.hoisted(() => vi.fn());
const changeListHidden = vi.hoisted(() => vi.fn());
const signedInUser = vi.hoisted(() => vi.fn());
const blocked = vi.hoisted(() => vi.fn());
const refresh = vi.hoisted(() => vi.fn());
vi.mock("@/lib/organizations/setup-service", () => ({ loadSetupList, changeListHidden }));
vi.mock("@/lib/organizations/workspace", () => ({ requireWorkspace: async () => ({ role: "owner" }) }));
vi.mock("@/app/(partner)/partner/_components/ask-second-step", () => ({ AskSecondStep: () => "asks alone" }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/lib/admin/viewing-as", () => ({ blockedWhileViewingAs: blocked }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("next/cache", () => ({ refresh }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
}));

const { SetupList } = await import("@/app/(partner)/partner/_components/setup-list");
const { hideSetupListAction, showSetupListAction } = await import("@/app/(partner)/partner/setup-list-actions");

const ITEMS = [
  { item: "pitches", isDone: true },
  { item: "place", isDone: false },
  { item: "second-step", isDone: false },
];
const show = async () => renderToStaticMarkup(await SetupList());

beforeEach(() => {
  vi.resetAllMocks();
  signedInUser.mockResolvedValue({ id: "owner" });
  blocked.mockResolvedValue(null);
});

describe("what's left to set up, on the calendar (MED-81)", () => {
  it("links each open step to where it's done, and ticks the rest", async () => {
    loadSetupList.mockResolvedValue({ items: ITEMS, isHidden: false });
    const html = await show();
    expect(html).toContain("2 setup steps left");
    expect(html).toContain('href="/partner/setup/place"');
    expect(html).toContain('href="/auth/second-step/set-up"');
    expect(html).not.toContain('href="/partner/setup/pitches"');
    expect(html).toContain("Add your pitches");
  });

  it("isn't there once hidden or done, and leaves the second step to its own card where there is no list", async () => {
    loadSetupList.mockResolvedValue({ items: ITEMS, isHidden: true });
    expect(await show()).toBe("");
    loadSetupList.mockResolvedValue({ items: [], isHidden: false });
    expect(await show()).toBe("");
    loadSetupList.mockResolvedValue(null);
    expect(await show()).toBe("asks alone");
  });

  it("is hidden on the calendar and brought back from Settings", async () => {
    expect(await hideSetupListAction()).toBeNull();
    expect(changeListHidden).toHaveBeenLastCalledWith({ ownerId: "owner", isHidden: true, now: expect.any(Date) });
    expect(refresh).toHaveBeenCalled();
    await expect(showSetupListAction()).rejects.toThrow(/redirected to \/partner$/);
    expect(changeListHidden).toHaveBeenLastCalledWith({ ownerId: "owner", isHidden: false, now: expect.any(Date) });
  });

  it("changes nothing for a visitor or an admin viewing as the owner", async () => {
    blocked.mockResolvedValue("Viewing as someone.");
    for (const run of [hideSetupListAction, showSetupListAction]) expect(await run()).toEqual({ error: "Viewing as someone." });
    signedInUser.mockResolvedValue(null);
    for (const run of [hideSetupListAction, showSetupListAction]) await expect(run()).rejects.toThrow("redirected to /auth/sign-in");
    expect(changeListHidden).not.toHaveBeenCalled();
  });
});
