// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
const blocked = vi.fn();
const refresh = vi.fn();
const refusedByLimit = vi.fn();
const changes = { recordMoney: vi.fn(), removeMoney: vi.fn() };
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/lib/admin/viewing-as", () => ({ blockedWhileViewingAs: blocked }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("@/lib/limits/service", () => ({ refusedByLimit }));
vi.mock("@/lib/money/service", () => changes);
vi.mock("next/cache", () => ({ refresh }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
}));

const { addMoneyAction, removeMoneyAction } = await import("@/app/(partner)/partner/money/actions");

const NOW = new Date("2026-12-24T12:00:00Z");
const VALUES = { category: "water", amount: "800", day: "2026-11-20", method: "cash", spaceId: "", note: "Tank" };
const entry = { kind: "expense", category: "water", amountSantim: 80_000, method: "cash", day: "2026-11-20", spaceId: null, note: "Tank" };

function add(values: Record<string, string> = VALUES) {
  const formData = new FormData();
  for (const [key, value] of Object.entries(values)) formData.set(key, value);
  return addMoneyAction("expense", null, formData);
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  signedInUser.mockResolvedValue({ id: "owner" });
  blocked.mockResolvedValue(null);
  refusedByLimit.mockResolvedValue(null);
  changes.recordMoney.mockResolvedValue({ ok: true });
  changes.removeMoney.mockResolvedValue({ ok: true });
});

it("saves as the signed-in person and opens that month", async () => {
  await expect(add()).rejects.toThrow("redirected to /partner/money?month=2026-11");
  expect(changes.recordMoney).toHaveBeenCalledWith({ actorId: "owner", entry, now: NOW });
  expect(refusedByLimit).toHaveBeenCalledWith("recordMoney", { account: "owner" });
});

it("keeps what was typed when it's refused", async () => {
  expect(await add({ ...VALUES, amount: "" })).toEqual({ error: "Check the marked fields.", errors: { amount: true }, values: { ...VALUES, amount: "" } });
  refusedByLimit.mockResolvedValueOnce("Too many tries.");
  expect(await add()).toEqual({ error: "Too many tries.", errors: {}, values: VALUES });
  expect(changes.recordMoney).not.toHaveBeenCalled();
  changes.recordMoney.mockResolvedValue({ ok: false, reason: "not-allowed" });
  expect(await add()).toMatchObject({ error: "Your role doesn't include this. Ask the owner." });
});

it("removes one, and says when it was gone already", async () => {
  expect(await removeMoneyAction("m1")).toBeNull();
  expect(changes.removeMoney).toHaveBeenCalledWith({ actorId: "owner", entryId: "m1", now: NOW });
  expect(refresh).toHaveBeenCalledOnce();
  changes.removeMoney.mockResolvedValue({ ok: false, reason: "already-removed" });
  expect(await removeMoneyAction("m1")).toEqual({ error: "This was already removed." });
});

it("changes nothing for signed-out visitors or an admin viewing as the owner", async () => {
  signedInUser.mockResolvedValueOnce(null);
  await expect(add()).rejects.toThrow("redirected to /auth/sign-in");
  blocked.mockResolvedValue("You're viewing as someone.");
  expect(await add()).toMatchObject({ error: "You're viewing as someone." });
  expect(await removeMoneyAction("m1")).toEqual({ error: "You're viewing as someone." });
  expect(changes.recordMoney).not.toHaveBeenCalled();
  expect(changes.removeMoney).not.toHaveBeenCalled();
});
