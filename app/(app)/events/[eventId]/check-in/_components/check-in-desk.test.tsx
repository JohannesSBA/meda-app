import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { renderWithToaster, findToast } from "@/lib/test-toasts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const checkInAction = vi.hoisted(() => vi.fn(async () => ({ tone: "ok" as const, message: "Abebe Bikila is checked in." })));
vi.mock("@/app/(app)/events/[eventId]/check-in/actions", () => ({ checkInAction }));
// The camera and the QR reader are the browser's; fake them at lib/tickets/qr-reader.ts.
const reader = vi.hoisted(() => ({ canUseCamera: vi.fn(() => false), createQrReader: vi.fn() }));
vi.mock("@/lib/tickets/qr-reader", () => reader);
const { CheckInDesk } = await import("@/app/(app)/events/[eventId]/check-in/_components/check-in-desk");

const CODE = "T1.3f2b8c1e9d4a4b6e8f001234567890ab.AbCdEfGhIjKlMnOpQrStUv";
const stopTrack = vi.fn();

beforeEach(() => {
  reader.canUseCamera.mockReturnValue(false);
  checkInAction.mockClear();
  stopTrack.mockClear();
  vi.stubGlobal("navigator", { ...navigator, mediaDevices: { getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop: stopTrack }] })) } });
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const guests = [
  { bookingId: "a", name: "Abebe Bikila", spots: 2, checkedIn: false },
  { bookingId: "b", name: "Tirunesh Dibaba", spots: 1, checkedIn: true },
  { bookingId: "c", name: null, spots: 1, checkedIn: false },
];

describe("CheckInDesk", () => {
  it("lists guests with a check-in button for those not yet in", () => {
    renderWithToaster(<CheckInDesk eventId="e" guests={guests} />);
    expect(screen.getByRole("button", { name: "Check in Abebe Bikila" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Check in Guest without a name" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Check in Tirunesh Dibaba" })).not.toBeInTheDocument();
    expect(screen.getByText("Checked in")).toBeInTheDocument();
  });

  it("finds guests by name", () => {
    renderWithToaster(<CheckInDesk eventId="e" guests={guests} />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search by name" }), { target: { value: "tiru" } });
    expect(screen.getByText("Tirunesh Dibaba")).toBeInTheDocument();
    expect(screen.queryByText("Abebe Bikila")).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox", { name: "Search by name" }), { target: { value: "zzz" } });
    expect(screen.getByText("Nobody by that name.")).toBeInTheDocument();
  });

  it("explains when the browser can't scan, so the host types the code", () => {
    renderWithToaster(<CheckInDesk eventId="e" guests={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Scan a ticket" }));
    expect(screen.getByText(/can't use a camera here/)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Ticket code" })).toBeInTheDocument();
    expect(screen.getByText("No confirmed guests yet.")).toBeInTheDocument();
  });

  it("scans with the camera where the browser has no reader of its own (iPhone), and checks the code in", async () => {
    reader.canUseCamera.mockReturnValue(true);
    const read = vi.fn().mockResolvedValueOnce(null).mockResolvedValue(CODE);
    reader.createQrReader.mockResolvedValue({ read });
    renderWithToaster(<CheckInDesk eventId="e" guests={guests} />);

    fireEvent.click(screen.getByRole("button", { name: "Scan a ticket" }));
    expect(screen.getByText("Point the camera at the ticket's QR code.")).toBeInTheDocument();
    await waitFor(() => expect(checkInAction).toHaveBeenCalled(), { timeout: 2000 });
    const form = (checkInAction.mock.calls[0] as unknown[])[1] as FormData;
    expect(form.get("code")).toBe(CODE);
    expect(form.get("eventId")).toBe("e");
    expect(await findToast("Abebe Bikila is checked in.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Stop scanning" }));
    expect(stopTrack).toHaveBeenCalled();
  });

  it("says the scanner didn't load and lets the camera go, so the host types the code", async () => {
    reader.canUseCamera.mockReturnValue(true);
    reader.createQrReader.mockRejectedValue(new Error("offline"));
    renderWithToaster(<CheckInDesk eventId="e" guests={guests} />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Scan a ticket" }));
    });
    expect(await screen.findByText(/The scanner didn't load/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Scan a ticket" })).toBeInTheDocument();
    expect(stopTrack).toHaveBeenCalled();
    expect(checkInAction).not.toHaveBeenCalled();
  });

  it("says when the camera is refused", async () => {
    reader.canUseCamera.mockReturnValue(true);
    reader.createQrReader.mockResolvedValue({ read: vi.fn() });
    vi.mocked(navigator.mediaDevices.getUserMedia).mockRejectedValue(new Error("NotAllowedError"));
    renderWithToaster(<CheckInDesk eventId="e" guests={guests} />);

    fireEvent.click(screen.getByRole("button", { name: "Scan a ticket" }));
    expect(await screen.findByText(/can't use the camera/)).toBeInTheDocument();
  });
});
