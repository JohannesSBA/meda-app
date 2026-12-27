import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CheckInDesk } from "@/app/(app)/events/[eventId]/check-in/_components/check-in-desk";
import { findToast, renderWithToaster } from "@/tests/support/test-toasts";
import type { Arrival } from "@/lib/tickets/arrivals";
import { doorState, updateDoor } from "@/lib/tickets/door-store";
import { hashTicketCode, type DoorGuest } from "@/lib/tickets/offline";

const CODE = "T1.3f2b8c1e9d4a4b6e8f001234567890ab.AbCdEfGhIjKlMnOpQrStUv";
const LATE_CODE = "T1.4f2b8c1e9d4a4b6e8f001234567890ab.AbCdEfGhIjKlMnOpQrStUv";
const abebe = "3f2b8c1e-9d4a-4b6e-8f00-1234567890ab";
const event = { eventId: "e", path: "/events/e/check-in", endsAt: Date.now() + 60 * 60 * 1000, savedAt: "2026-12-19T13:05:00.000Z" };
const stopTrack = vi.fn();
const fetchMock = vi.fn<(url: string, init: { body: string }) => Promise<Response>>();
const createReader = vi.fn();
const onChange = vi.fn();
let guests: DoorGuest[];

const sent = () => fetchMock.mock.calls.flatMap(([, { body }]) => (JSON.parse(body) as { arrivals: Arrival[] }).arrivals);
/** Meda's answer to every arrival. */
const answerWith = (answer: object) =>
  fetchMock.mockImplementation(async (_url, { body }) => Response.json({ answers: (JSON.parse(body) as { arrivals: Arrival[] }).arrivals.map(({ id }) => ({ id, ...answer })) }));
const noInternet = () => fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
const show = (list = guests) => renderWithToaster(<CheckInDesk event={event} guests={list} keeping="ready" createReader={createReader} onChange={onChange} />);
const typeCode = (code: string) => {
  fireEvent.change(screen.getByRole("textbox", { name: "Ticket code" }), { target: { value: code } });
  fireEvent.click(screen.getByRole("button", { name: "Check in" }));
};

beforeEach(async () => {
  vi.clearAllMocks();
  localStorage.clear();
  updateDoor({ canReach: true, trouble: null });
  guests = [
    { bookingId: abebe, name: "Abebe Bikila", spots: 2, hash: await hashTicketCode(CODE), checkedInAt: null },
    { bookingId: "b", name: "Tirunesh Dibaba", spots: 1, hash: "b", checkedInAt: "2026-12-19T13:00:00.000Z" },
    { bookingId: "c", name: null, spots: 1, hash: "c", checkedInAt: null },
  ];
  answerWith({ ok: true, name: "Abebe Bikila", spots: 2, alreadyAt: null });
  vi.stubGlobal("fetch", fetchMock);
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: undefined });
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("CheckInDesk with internet", () => {
  it("lists guests with a check-in button for those not yet in, and counts spots", () => {
    show();
    expect(screen.getByText("1 of 4 spots checked in")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Check in Abebe Bikila" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Check in Guest without a name" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Check in Tirunesh Dibaba" })).not.toBeInTheDocument();
    expect(screen.getByText("Works without internet. Guest list saved on this device at 4:05 PM.")).toBeInTheDocument();
    expect(screen.getByText("Every arrival is sent.")).toBeInTheDocument();
  });

  it("finds guests by name", () => {
    show();
    fireEvent.change(screen.getByRole("searchbox", { name: "Search by name" }), { target: { value: "tiru" } });
    expect(screen.getByText("Tirunesh Dibaba")).toBeInTheDocument();
    expect(screen.queryByText("Abebe Bikila")).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox", { name: "Search by name" }), { target: { value: "zzz" } });
    expect(screen.getByText("Nobody by that name.")).toBeInTheDocument();
  });

  it("asks Meda about a code, and marks the guest at once", async () => {
    show();
    typeCode(CODE);
    expect(await findToast("Abebe Bikila is in · 2 spots")).toBeInTheDocument();
    expect(sent()).toMatchObject([{ ticket: { code: CODE }, agoMs: 0, admitted: false }]);
    expect(onChange).toHaveBeenCalled();
    expect(screen.getByText("3 of 4 spots checked in")).toBeInTheDocument();
    expect(doorState().unsent).toEqual([]);
  });

  it("says when a ticket was already used, and why one is refused", async () => {
    answerWith({ ok: true, name: "Abebe Bikila", spots: 2, alreadyAt: "2026-12-19T13:05:00.000Z" });
    show();
    typeCode(CODE);
    expect(await findToast("Abebe Bikila was already checked in at 4:05 PM.")).toBeInTheDocument();
    answerWith({ ok: false, reason: "other-event" });
    typeCode(LATE_CODE);
    expect(await findToast("That ticket is for a different event.")).toBeInTheDocument();
  });

  it("says when the person is signed out, and offers signing in to come back here", async () => {
    fetchMock.mockResolvedValue(Response.json({}, { status: 401 }));
    show();
    fireEvent.click(screen.getByRole("button", { name: "Check in Abebe Bikila" }));
    expect(await screen.findByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/auth/sign-in?next=%2Fevents%2Fe%2Fcheck-in");
    expect(doorState().unsent).toEqual([]);
  });
});

describe("CheckInDesk without internet (MED-91)", () => {
  it("lets a listed guest in when Meda can't be reached, warns, and keeps the arrival under the id it tried", async () => {
    noInternet();
    show();
    typeCode(CODE);
    expect(await findToast("Abebe Bikila is in · 2 spots")).toBeInTheDocument();
    expect(screen.getByText("No internet")).toBeInTheDocument();
    expect(screen.getByText(/Other devices can't see who you let in/)).toBeInTheDocument();
    expect(screen.getByText("1 arrival not sent yet")).toBeInTheDocument();
    expect(screen.getByText("3 of 4 spots checked in")).toBeInTheDocument();
    expect(doorState().unsent).toMatchObject([{ id: sent()[0].id, eventId: "e", ticket: { bookingId: abebe } }]);

    // Now it knows, so the next guest doesn't wait for another try.
    typeCode(CODE);
    expect(await findToast(/^Abebe Bikila was already checked in at/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("lets nobody in while an admin views Meda as the host", async () => {
    updateDoor({ canReach: false });
    renderWithToaster(<CheckInDesk event={event} guests={guests} keeping="viewing" createReader={createReader} />);
    fireEvent.click(screen.getByRole("button", { name: "Check in Abebe Bikila" }));
    expect(await findToast(/You're viewing Meda as this host/)).toBeInTheDocument();
    expect(doorState().unsent).toEqual([]);
    expect(screen.getByText("1 of 4 spots checked in")).toBeInTheDocument();
  });

  it("lets staff decide on a ticket that isn't on the list", async () => {
    updateDoor({ canReach: false });
    show();
    typeCode(LATE_CODE);
    expect(await screen.findByText("Can't confirm this ticket. Booked late?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Don't let them in" }));
    expect(doorState().unsent).toEqual([]);

    typeCode(LATE_CODE);
    fireEvent.click(await screen.findByRole("button", { name: "Let them in" }));
    expect(doorState().unsent).toMatchObject([{ ticket: { code: LATE_CODE } }]);
    expect(await findToast(/They're in/)).toBeInTheDocument();
  });

  it("refuses what isn't a ticket", async () => {
    updateDoor({ canReach: false });
    show();
    typeCode("hello");
    expect(await findToast("That isn't a valid Meda ticket code.")).toBeInTheDocument();
  });

  it("says so when the device can't keep the arrival", async () => {
    updateDoor({ canReach: false });
    show();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    fireEvent.click(screen.getByRole("button", { name: "Check in Abebe Bikila" }));
    expect(await findToast(/couldn't save that arrival/)).toBeInTheDocument();
  });

  it("sends everything once the internet is back, and keeps showing the guest as in", async () => {
    noInternet();
    show();
    fireEvent.click(screen.getByRole("button", { name: "Check in Abebe Bikila" }));
    await screen.findByText("1 arrival not sent yet");
    answerWith({ ok: true, name: "Abebe Bikila", spots: 2, alreadyAt: null });
    onChange.mockClear();
    await act(async () => void window.dispatchEvent(new Event("online")));
    expect(await screen.findByText("Every arrival is sent.")).toBeInTheDocument();
    expect(sent().at(-1)).toMatchObject({ ticket: { bookingId: abebe }, admitted: true });
    expect(onChange).toHaveBeenCalled();
    expect(screen.getByText("3 of 4 spots checked in")).toBeInTheDocument();
  });

  it("notices at once when the device loses its connection, and sends when asked", async () => {
    show();
    act(() => void window.dispatchEvent(new Event("offline")));
    expect(screen.getByText("No internet")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Check in Abebe Bikila" }));
    fireEvent.click(await screen.findByRole("button", { name: "Send now" }));
    expect(await screen.findByText("Every arrival is sent.")).toBeInTheDocument();
  });
});

describe("scanning", () => {
  const giveCamera = (getUserMedia = vi.fn(async () => ({ getTracks: () => [{ stop: stopTrack }] }))) =>
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });

  it("explains when the browser can't scan, so the host types the code", () => {
    show([]);
    fireEvent.click(screen.getByRole("button", { name: "Scan a ticket" }));
    expect(screen.getByText(/can't use a camera here/)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Ticket code" })).toBeInTheDocument();
    expect(screen.getByText("No confirmed guests yet.")).toBeInTheDocument();
  });

  it("checks in the code the camera finds", async () => {
    giveCamera();
    createReader.mockResolvedValue({ read: vi.fn().mockResolvedValueOnce(null).mockResolvedValue(CODE) });
    show();
    fireEvent.click(screen.getByRole("button", { name: "Scan a ticket" }));
    expect(screen.getByText("Point the camera at the ticket's QR code.")).toBeInTheDocument();
    await waitFor(() => expect(sent()).toMatchObject([{ ticket: { code: CODE } }]), { timeout: 2000 });
    expect(await findToast("Abebe Bikila is in · 2 spots")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Stop scanning" }));
    expect(stopTrack).toHaveBeenCalled();
  });

  it("says the scanner didn't load and lets the camera go, so the host types the code", async () => {
    giveCamera();
    createReader.mockRejectedValue(new Error("offline"));
    show();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Scan a ticket" }));
    });
    expect(await screen.findByText(/The scanner didn't load/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Scan a ticket" })).toBeInTheDocument();
    expect(stopTrack).toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("says when the camera is refused", async () => {
    giveCamera(vi.fn().mockRejectedValue(new Error("NotAllowedError")));
    createReader.mockResolvedValue({ read: vi.fn() });
    show();
    fireEvent.click(screen.getByRole("button", { name: "Scan a ticket" }));
    expect(await screen.findByText(/can't use the camera/)).toBeInTheDocument();
  });
});
