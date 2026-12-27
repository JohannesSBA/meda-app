// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const isAdmin = vi.hoisted(() => vi.fn());
vi.mock("@/lib/admin/access", () => ({ isAdmin }));
const getSignedInUser = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/server", () => ({ getSignedInUser }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));
const loadSecurityReport = vi.hoisted(() => vi.fn());
vi.mock("@/lib/security-log/service", () => ({ loadSecurityReport }));

const { SecurityReportView } = await import("@/app/(app)/admin/security/_components/security-report");

beforeEach(() => {
  vi.clearAllMocks();
  getSignedInUser.mockResolvedValue({ id: "a1" });
  isAdmin.mockResolvedValue(true);
  loadSecurityReport.mockResolvedValue({ refusals: [], events: [] });
});

describe("SecurityReportView (MED-47)", () => {
  it("shows how often each limit refused someone, and what changed", async () => {
    loadSecurityReport.mockResolvedValue({
      refusals: [{ limit: "signIn", times: 1240, accounts: 2, busiest: { hour: new Date("2026-12-22T09:00:00Z"), times: 900 } }],
      events: [{ kind: "bank-replaced", times: 3 }],
    });
    const html = renderToStaticMarkup(await SecurityReportView());
    for (const text of ["Signing in", "1,240 refusals", "2 accounts", "Busiest hour: 900", "Changed their bank account"]) expect(html).toContain(text);
  });

  it("says so when there is nothing", async () => {
    const html = renderToStaticMarkup(await SecurityReportView());
    expect(html).toContain("No limit refused anyone");
    expect(html).toContain("Nothing in the last 7 days.");
  });

  it("is a 404 for everyone but admins, before anything is read", async () => {
    const notFound = { digest: expect.stringContaining("404") };
    isAdmin.mockResolvedValue(false);
    await expect(SecurityReportView()).rejects.toMatchObject(notFound);
    getSignedInUser.mockResolvedValue(null);
    await expect(SecurityReportView()).rejects.toMatchObject(notFound);
    expect(loadSecurityReport).not.toHaveBeenCalled();
  });
});
