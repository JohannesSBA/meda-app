// @vitest-environment node
import { prerender } from "react-dom/static";
import { beforeEach, describe, expect, it, vi } from "vitest";

const requireSetup = vi.hoisted(() => vi.fn());
vi.mock("@/lib/organizations/setup-service", () => ({ requireSetup }));
const loadPitchesWithHours = vi.hoisted(() => vi.fn());
const [loadTeam, loadBookingChoices, loadSpacesInUse, loadNextFreeHour] = vi.hoisted(() => [vi.fn(), vi.fn(), vi.fn(), vi.fn()]);
const loadVenuePlace = vi.hoisted(() => vi.fn());
vi.mock("@/app/(setup)/partner/setup/place-actions", () => ({ savePlaceStepAction: vi.fn() }));
vi.mock("@/lib/organizations/workspace", () => ({ loadPitchesWithHours, loadTeam, loadVenuePlace, loadBookingChoices, loadSpacesInUse, loadNextFreeHour }));
vi.mock("@/app/(setup)/partner/setup/team-actions", () => ({ inviteFromSetupAction: vi.fn(), withdrawFromSetupAction: vi.fn() }));
vi.mock("@/app/(setup)/partner/setup/first-actions", () => ({ addFirstEventAction: vi.fn(), bookFirstPitchAction: vi.fn() }));
vi.mock("@/lib/feature-flags/service", () => ({ featureEnabled: async () => true }));
vi.mock("@/lib/public-side", () => ({ isPublicSideOpen: async () => true }));
vi.mock("@/app/(setup)/partner/setup/pitch-actions", () => ({ addPitchLikeAction: vi.fn(), savePitchAction: vi.fn() }));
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
/** Waits for the parts of the page that load something themselves. */
const show = async (step: string, search = {}) => {
  const { prelude } = await prerender(await SetupStepPage({ params: Promise.resolve({ step }), searchParams: Promise.resolve(search) }));
  return (await new Response(prelude).text()).replaceAll("<!-- -->", "");
};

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
    expect(await show("place")).toContain("Skip for now");
    setUp({ offers: "both", done: ["welcome", "first"] });
    const html = await show("first");
    expect(html).toContain("already done this");
    expect(html).toContain("Go to the calendar");
    expect(html).not.toContain("Skip for now");
    expect(html).toContain('href="/partner/setup/team"');
  });

  describe("the first booking or event (MED-80)", () => {
    const pitch = { id: "p1", name: "Pitch 1", hourlyRateSantim: 150_000 };
    beforeEach(() => {
      loadBookingChoices.mockResolvedValue({ spaces: [pitch], hasPlace: true });
      loadSpacesInUse.mockResolvedValue([pitch]);
      loadVenuePlace.mockResolvedValue({ area: "Bole", latitude: 8.99, longitude: 38.78, isSaved: true });
      loadNextFreeHour.mockResolvedValue({ spaceId: "p1", day: "2099-12-23", time: "09:00", minutes: 60 });
    });

    it("fills in the next free hour for a partner that rents out pitches", async () => {
      setUp({ offers: "pitches" });
      const html = await show("first");
      expect(html).toContain('value="2099-12-23"');
      expect(html).toContain('value="09:00"');
      expect(html).toContain("have one yet");
      expect(html).not.toContain("Add an event");
    });

    it("leads back to the step that a booking still needs", async () => {
      setUp({ offers: "pitches" });
      loadBookingChoices.mockResolvedValue({ spaces: [], hasPlace: false });
      expect(await show("first")).toContain('href="/partner/setup/pitches"');
      loadBookingChoices.mockResolvedValue({ spaces: [pitch], hasPlace: false });
      expect(await show("first")).toContain('href="/partner/setup/place"');
    });

    it("starts an event at the partner's own venue", async () => {
      setUp({ offers: "events" });
      const html = await show("first");
      expect(html).toContain('value="Bole pitch"');
      expect(html).toContain('value="Bole"');
      expect(html).toContain("Repeats");
      expect(html).not.toContain("pitch booking");
    });

    it("lets a partner that does both pick, and change its mind", async () => {
      setUp({ offers: "both" });
      const choice = await show("first");
      expect(choice).toContain('href="/partner/setup/first?add=booking"');
      expect(choice).toContain('href="/partner/setup/first?add=event"');
      expect(await show("first", { add: "booking" })).toContain("Add an event instead");
      expect(await show("first", { add: "event" })).toContain("Write down a pitch booking instead");
    });
  });

  it("asks for the first pitch, then offers another like the latest one (MED-77)", async () => {
    setUp({ offers: "pitches", done: ["welcome"] });
    loadPitchesWithHours.mockResolvedValue([]);
    const first = await show("pitches");
    expect(first).toContain('value="08:00"');
    expect(first).toContain("Skip for now");
    expect(first).not.toContain("Cancel");

    setUp({ offers: "pitches", done: ["welcome", "pitches"] });
    const week = [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, opensMinute: 480, closesMinute: 1320 }));
    const pitch = (id: string, day: number, hours: object[]) => ({ space: { id, name: `Pitch ${id}`, hourlyRateSantim: 150_000, createdAt: new Date(2026, 0, day) }, hours });
    loadPitchesWithHours.mockResolvedValue([pitch("a", 2, week.slice(0, 5)), pitch("b", 1, week)]);
    const list = (await show("pitches")).replaceAll("\u202f", " ");
    expect(list).toContain("8:00 AM to 10:00 PM every day");
    expect(list).toContain("Mon to Fri: 8:00 AM to 10:00 PM");
    expect(list).toContain("Add another like Pitch a");
    expect(list).toContain("Continue");
    expect(list).toContain('href="/partner/setup/pitches?pitch=b"');

    const edit = await show("pitches", { pitch: "a" });
    expect(edit).toContain('value="Pitch a"');
    expect(edit).toContain("Cancel");
    expect(edit).not.toContain("Continue");
    expect(await show("pitches", { pitch: "new" })).toContain("Add pitch");
    // Someone else's, or one retired meanwhile: the list.
    expect(await show("pitches", { pitch: "z" })).toContain("Your pitches");
  });

  it("asks where the venue is, and says what skipping it means for pitches (MED-78)", async () => {
    loadVenuePlace.mockResolvedValue(null);
    setUp({ offers: "pitches", done: ["welcome"] });
    const html = await show("place");
    expect(html).toContain("Use my location");
    expect(html).toContain("Save and continue");
    expect(html).toContain("pitches can&#x27;t be booked until you set it");
    setUp({ offers: "events", done: ["welcome"] });
    expect(await show("place")).not.toContain("be booked until");
    loadVenuePlace.mockResolvedValue({ area: "Bole", latitude: 8.99, longitude: 38.78, isSaved: true });
    setUp({ offers: "pitches", done: ["welcome", "place"] });
    const saved = await show("place");
    expect(saved).toContain('value="Bole"');
    // Saving goes on, so there is no second button for it.
    expect(saved).not.toContain(">Continue<");
    expect(saved).not.toContain("Skip for now");
  });

  it("asks whether anyone else works here before asking for an address (MED-79)", async () => {
    const owner = { userId: "o", name: "Sara", email: "sara@example.com", role: "owner", seesReports: true };
    loadTeam.mockResolvedValue({ members: [owner], invites: [] });
    setUp({ offers: "pitches", done: ["welcome"] });
    const question = await show("team");
    expect(question).toContain("Just me");
    expect(question).toContain('href="/partner/setup/team?invite=yes"');
    expect(question).not.toContain("Skip for now");
    expect(question).not.toContain('name="email"');

    const form = await show("team", { invite: "yes" });
    expect(form).toContain("Use an address without a Meda account.");
    expect(form).toContain("Answers the phone, takes bookings and payments");
    expect(form).toContain("see the calendar, bookings or guest list.");
    expect(form).toContain("Skip for now");
  });

  it("lists the team with their roles, and lets the owner invite the next one", async () => {
    const member = (role: string, name: string) => ({ userId: name, name, email: `${name.toLowerCase()}@example.com`, role, seesReports: role === "manager" });
    const invites = [{ id: "i", email: "desk@example.com", role: "receptionist", seesReports: false, expiresAt: new Date("2200-01-01") }];
    loadTeam.mockResolvedValue({ members: [member("owner", "Sara"), member("manager", "Abel")], invites });
    setUp({ offers: "pitches", done: ["welcome", "team"] });
    const html = await show("team");
    expect(html).toContain("Manager, sees the reports");
    expect(html).toContain("desk@example.com");
    expect(html).not.toContain("sara@example.com");
    expect(html).toContain("Invite someone else");
    expect(html).toContain("Continue");
  });

  it("turns away unknown steps and ones that don't fit", async () => {
    await expect(show("bank")).rejects.toThrow("not found");
    setUp({ offers: "events" });
    await expect(show("pitches")).rejects.toThrow(/redirected to \/partner\/setup$/);
  });
});
