// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const requireSetup = vi.hoisted(() => vi.fn());
vi.mock("@/lib/organizations/setup-service", () => ({ requireSetup }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));
vi.mock("@/app/(setup)/partner/setup/actions", () => ({ leaveSetupStepAction: vi.fn(), putOffSetupAction: vi.fn(), saveOffersAction: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("not found");
  },
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
}));

const { default: SetupPage } = await import("@/app/(setup)/partner/setup/page");
const { default: SetupStepPage } = await import("@/app/(setup)/partner/setup/[step]/page");

const FRESH = { isStarted: false, offers: null, done: [] as string[], skipped: [] as string[], closedAt: null };
const setUp = (setup: Partial<Record<keyof typeof FRESH, unknown>>) => requireSetup.mockResolvedValue({ workspace: { organizationName: "Bole pitch" }, setup: { ...FRESH, ...setup } });
const show = async (step: string) => renderToStaticMarkup(await SetupStepPage({ params: Promise.resolve({ step }), searchParams: Promise.resolve({}) }));

beforeEach(() => setUp({}));

describe("the setup wizard's screens (MED-76)", () => {
  it("goes on where the owner left off, or to the calendar", async () => {
    setUp({ offers: "pitches", done: ["welcome"], skipped: ["pitches"] });
    await expect(SetupPage()).rejects.toThrow(/\/partner\/setup\/place$/);
    setUp({ offers: "events", done: ["welcome", "place", "team", "first"] });
    await expect(SetupPage()).rejects.toThrow(/redirected to \/partner$/);
  });

  it("greets the partner by name and picks no answer for them", async () => {
    const html = await show("welcome");
    expect(html).toContain("Welcome, Bole pitch");
    expect(html).toContain("Step 1 of 5");
    expect(html).toContain("Skip for now");
    expect(html).not.toContain("checked=");
  });

  it("shows an earlier answer, with nothing to skip", async () => {
    setUp({ offers: "events", done: ["welcome"] });
    const html = await show("welcome");
    expect(html).toMatch(/<input[^>]*checked=""[^>]*value="events"|<input[^>]*value="events"[^>]*checked=""/);
    expect(html).not.toContain("Skip for now");
    expect(html).toContain("Step 1 of 4");
  });

  it("skips a step that isn't done and continues from one that is", async () => {
    setUp({ offers: "both", done: ["welcome"] });
    expect(await show("team")).toContain("Skip for now");
    setUp({ offers: "both", done: ["welcome", "team"] });
    const html = await show("team");
    expect(html).toContain("already done this");
    expect(html).toContain("Continue");
    expect(html).not.toContain("Skip for now");
    expect(html).toContain('href="/partner/setup/place"');
  });

  it("offers a first booking or event to fit what they do", async () => {
    setUp({ offers: "pitches" });
    expect(await show("first")).not.toContain("Add an event");
    setUp({ offers: "events" });
    expect(await show("first")).not.toContain("Book a pitch");
  });

  it("turns away unknown steps and ones that don't fit", async () => {
    await expect(show("bank")).rejects.toThrow("not found");
    setUp({ offers: "events" });
    await expect(show("pitches")).rejects.toThrow(/redirected to \/partner\/setup$/);
  });
});
