// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
import { parseEventsFilter } from "@/lib/organizations/event-filter";

const requireWorkspace = vi.fn();
const loadEventsToExport = vi.fn();
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));
vi.mock("@/lib/organizations/workspace", () => ({ requireWorkspace, loadEventsToExport }));

const { GET } = await import("@/app/(partner)/partner/events/export/route");
const get = (query = "") => GET(new NextRequest(`http://localhost/partner/events/export${query}`));

beforeEach(() => {
  vi.resetAllMocks();
  loadEventsToExport.mockResolvedValue([]);
});

it("downloads what the list shows for the same address, for a paused partner too", async () => {
  requireWorkspace.mockResolvedValue({ organizationId: "o1", role: "owner", pausedAt: new Date() });
  const response = await get("?view=past&q=bole&page=2");
  expect(loadEventsToExport).toHaveBeenCalledWith({ organizationId: "o1", filter: parseEventsFilter({ view: "past", q: "bole" }), now: expect.any(Date) });
  expect(response.headers.get("content-type")).toBe("text/csv; charset=utf-8");
  expect(response.headers.get("content-disposition")).toMatch(/^attachment; filename="events-\d{4}-\d\d-\d\d\.csv"$/);
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(await response.text()).toContain("Collected (ETB)");
});

it("leaves money out for staff, and gives nothing to anyone outside a partner", async () => {
  requireWorkspace.mockResolvedValueOnce({ organizationId: "o1", role: "staff", pausedAt: null });
  expect(await (await get()).text()).not.toContain("Collected");
  requireWorkspace.mockRejectedValueOnce(new Error("not found"));
  await expect(get()).rejects.toThrow("not found");
  expect(loadEventsToExport).toHaveBeenCalledOnce();
});
