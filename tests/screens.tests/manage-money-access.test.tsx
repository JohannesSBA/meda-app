import { screen, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { renderWithToaster } from "@/tests/support/test-toasts";

const loadManageView = vi.fn();
vi.mock("@/lib/events/service", () => ({ loadManageView }));
vi.mock("@/lib/auth/server", () => ({ SIGN_IN_PATH: "/auth/sign-in", getSignedInUser: async () => ({ id: "u1" }) }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));
vi.mock("@/lib/payouts/service", () => ({
  loadHostEarnings: async () => ({ earnings: { paidSantim: 0, feeSantim: 0, hostSantim: 0, refundsSantim: 0, refundedSantim: 0, owedByMedaSantim: 0 }, payout: null, hasPayoutAccount: true }),
}));
vi.mock("@/lib/pictures/service", () => ({ loadPictures: async () => [], picturesEnabled: async () => false }));
vi.mock("@/lib/feature-flags/service", () => ({ featureEnabled: async () => false }));
vi.mock("@/lib/public-side", () => ({ isPublicSideOpen: async () => false }));
vi.mock("@/app/(app)/events/[eventId]/manage/actions", () => ({ cancelEventAction: vi.fn(), editEventAction: vi.fn(), messageGuestsAction: vi.fn() }));
vi.mock("@/app/(partner)/partner/events/[eventId]/actions", () => ({ cancelBookingAction: vi.fn(), changeSpotsAction: vi.fn(), markPaidAction: vi.fn(), undoPaidAction: vi.fn() }));
vi.mock("@/app/(app)/_actions/pictures", () => ({ makeCoverAction: vi.fn(), removePictureAction: vi.fn(), uploadPictureAction: vi.fn() }));

const { ManageScreen } = await import("@/app/(app)/events/[eventId]/manage/_components/manage-screen");

const EVENT = { id: "e1", title: "Friday 5-a-side", organizationId: "o1", organizerId: "u1", venue: "Bole pitch", spaceId: null, startsAt: new Date("2026-12-25T13:00:00Z"), durationMinutes: 90, priceSantim: 15_000, payment: "direct", capacity: 10, visibility: "private", seriesDate: null, cancelledAt: new Date("2026-12-24T13:00:00Z") };
const payment = (id: string, amountSantim: number) => ({ id, amountSantim, method: "cash", paidAt: "2026-12-23T12:00:00.000Z" });
const open = async (showsMoney: boolean) => renderWithToaster(await ManageScreen({ params: Promise.resolve({ eventId: "e1" }), byHand: { canAdd: false }, showsMoney }));

beforeEach(() => {
  loadManageView.mockResolvedValue({ event: EVENT, canChangeEvent: false, spotsTaken: 0, attendees: [], paymentsWithoutBooking: [payment("p1", 15_000), payment("p2", 30_000)], series: null, spaces: [], history: new Map() });
});

it("sums the payments of deleted accounts only for those who see the reports (MED-64)", async () => {
  const { unmount } = await open(true);
  const name = "Paid by guests who deleted their account";
  expect(within(screen.getByRole("region", { name })).getByText("450 ETB")).toBeInTheDocument();
  unmount();
  await open(false);
  const section = within(screen.getByRole("region", { name }));
  // Each record stays, so it can still be undone.
  expect(section.getAllByRole("listitem")).toHaveLength(2);
  expect(screen.queryByText(/450 ETB/)).not.toBeInTheDocument();
});
