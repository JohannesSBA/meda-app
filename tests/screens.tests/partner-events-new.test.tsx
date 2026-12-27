import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const requireWorkspace = vi.fn();
const loadEventToCopy = vi.fn();
const loadSpacesInUse = vi.fn();
const featureEnabled = vi.fn();
const form = vi.fn();
vi.mock("@/lib/organizations/workspace", () => ({ requireWorkspace, loadEventToCopy, loadSpacesInUse }));
vi.mock("@/lib/feature-flags/service", () => ({ featureEnabled }));
vi.mock("@/lib/public-side", () => ({ isPublicSideOpen: async () => true }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));
vi.mock("@/app/(partner)/partner/events/new/actions", () => ({ addPartnerEventAction: vi.fn() }));
vi.mock("@/app/(app)/events/new/_components/new-event-form", () => ({
  NewEventForm: (props: object) => {
    form(props);
    return null;
  },
}));

const { default: PartnerNewEventPage } = await import("@/app/(partner)/partner/events/new/page");

const ORIGINAL = {
  title: "Friday pickup",
  kind: "Pickup game",
  venue: "Bole pitch",
  area: "Bole",
  latitude: 8.99,
  longitude: 38.78,
  startsAt: new Date("2026-12-25T14:00:00Z"),
  durationMinutes: 90,
  priceSantim: 15_000,
  payment: "online",
  capacity: 20,
  visibility: "link",
  spaceId: "p1",
};

/** Renders the page's async part, the way its Suspense boundary would. */
async function renderPage(params: Record<string, string> = {}) {
  const page = await PartnerNewEventPage({ searchParams: Promise.resolve(params), params: Promise.resolve({}) } as PageProps<"/partner/events/new">);
  const part = page.props.children;
  render(await part.type(part.props));
}

beforeEach(() => {
  vi.resetAllMocks();
  requireWorkspace.mockResolvedValue({ organizationId: "o1", pausedAt: null });
  featureEnabled.mockResolvedValue(true);
  loadSpacesInUse.mockResolvedValue([{ id: "p1", name: "Near pitch" }]);
});

describe("adding an event to a partner's calendar", () => {
  it("starts empty and private", async () => {
    await renderPage();
    expect(loadEventToCopy).not.toHaveBeenCalled();
    expect(form).toHaveBeenCalledWith(expect.objectContaining({ initial: undefined, visibility: "private", spaces: [{ id: "p1", name: "Near pitch" }] }));
  });

  it("starts from a copy of one of its events, without the date (MED-57)", async () => {
    loadEventToCopy.mockResolvedValue(ORIGINAL);
    await renderPage({ copy: "e1" });
    expect(loadEventToCopy).toHaveBeenCalledWith({ organizationId: "o1", eventId: "e1" });
    expect(screen.getByText(/^Copied from Friday pickup\./)).toBeInTheDocument();
    expect(form).toHaveBeenCalledWith(expect.objectContaining({ visibility: "link", initial: expect.objectContaining({ title: "Friday pickup", date: "", time: "17:00", priceEtb: "150", payment: "online", capacity: "20", spaceId: "p1" }) }));
  });

  it("copies a price as paid directly while online payments are off", async () => {
    featureEnabled.mockImplementation(async (flag: string) => flag !== "chapa_payments");
    loadEventToCopy.mockResolvedValue(ORIGINAL);
    await renderPage({ copy: "e1" });
    expect(form).toHaveBeenCalledWith(expect.objectContaining({ initial: expect.objectContaining({ payment: "direct" }) }));
  });

  it("starts empty when the event isn't the partner's, and has no form while paused", async () => {
    loadEventToCopy.mockResolvedValue(null);
    await renderPage({ copy: "someone-elses" });
    expect(form).toHaveBeenCalledWith(expect.objectContaining({ initial: undefined }));
    form.mockClear();
    requireWorkspace.mockResolvedValue({ organizationId: "o1", pausedAt: new Date() });
    await renderPage({ copy: "e1" });
    expect(form).not.toHaveBeenCalled();
    expect(screen.getByText(/paused this account/)).toBeInTheDocument();
  });
});
