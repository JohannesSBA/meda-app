import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OfflineScreen } from "@/app/offline/_components/offline-screen";
import { forgetArrivals, keepArrival, markOnList, saveList, saveTicket, updateDoor } from "@/lib/tickets/door-store";
import type { SavedList, SavedTicket } from "@/lib/tickets/offline";

const HOUR = 60 * 60 * 1000;
const list: SavedList = {
  owner: "host",
  locale: "en",
  eventId: "e",
  path: "/partner/events/e/check-in",
  title: "Saturday 5-a-side",
  endsAt: Date.now() + HOUR,
  savedAt: Date.parse("2026-12-19T13:05:00Z"),
  guests: [{ bookingId: "a", name: "Abebe Bikila", spots: 1, hash: "h", checkedInAt: null }],
};
const ticket: SavedTicket = {
  owner: "host",
  locale: "en",
  endsAt: Date.now() + HOUR,
  ticket: { bookingId: "b", code: "T1.x", qrSvg: "<svg/>", spots: 2, checkedInAt: null, title: "Sunrise run", venue: "Meskel Square", area: "Kirkos", startsAt: "2026-12-19T13:00:00.000Z", durationMinutes: 60 },
};
const open = (wanted?: string) => {
  window.history.replaceState(null, "", wanted ? `/offline?for=${encodeURIComponent(wanted)}` : "/offline");
  render(<OfflineScreen />);
};

beforeEach(() => {
  localStorage.clear();
  updateDoor({ canReach: false, trouble: null });
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
});
afterEach(() => vi.unstubAllGlobals());

describe("OfflineScreen", () => {
  it("opens the saved guest list and lets guests in", async () => {
    saveList(list);
    open(list.path);
    expect(await screen.findByText("Saturday 5-a-side")).toBeInTheDocument();
    expect(screen.getByText(/from the list saved at 4:05 PM/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Check in Abebe Bikila" }));
    expect(await screen.findByText("1 of 1 spots checked in")).toBeInTheDocument();
    expect(screen.getByText("1 arrival not sent yet")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open the live page" })).not.toBeInTheDocument();
  });

  it("offers the live page once Meda answers", async () => {
    vi.mocked(fetch).mockImplementation(async () => Response.json({ answers: [] }));
    saveList(list);
    open(list.path);
    expect(await screen.findByRole("link", { name: "Open the live page" })).toHaveAttribute("href", "/partner/events/e/check-in?wait");
  });

  it("still shows a guest as in after another tab let them in and sent it", async () => {
    saveList(list);
    open(list.path);
    await screen.findByText("0 of 1 spots checked in");
    act(() => void keepArrival({ id: "1", eventId: "e", at: Date.now(), endsAt: list.endsAt, ticket: { bookingId: "a" } }));
    expect(screen.getByText("1 of 1 spots checked in")).toBeInTheDocument();
    act(() => {
      markOnList("e", new Map([["a", new Date().toISOString()]]));
      forgetArrivals(["1"]);
      updateDoor();
    });
    expect(screen.getByText("Every arrival is sent.")).toBeInTheDocument();
    expect(screen.getByText("1 of 1 spots checked in")).toBeInTheDocument();
  });

  it("shows a saved ticket with its QR code", async () => {
    saveTicket(ticket);
    open("/tickets/b");
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("Sunrise run");
    expect(screen.getByRole("img", { name: "QR code for your ticket to Sunrise run" })).toHaveAttribute("src", "data:image/svg+xml,%3Csvg%2F%3E");
    expect(screen.getByText("T1.x")).toBeInTheDocument();
  });

  it("lists what is saved when the wanted page isn't", async () => {
    saveList(list);
    saveTicket(ticket);
    open("/tickets/other");
    expect(await screen.findByText("The page you wanted isn't saved on this device.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Saturday 5-a-side" })).toHaveAttribute("href", "/offline?for=%2Fpartner%2Fevents%2Fe%2Fcheck-in");
    expect(screen.getByRole("link", { name: "Sunrise run" })).toHaveAttribute("href", "/offline?for=%2Ftickets%2Fb");
    expect(screen.getByRole("link", { name: "Try again" })).toHaveAttribute("href", "/tickets/other?wait");
  });

  it("explains itself with nothing saved, and never links to another site", async () => {
    open("https://evil.test/");
    expect(await screen.findByText(/Nothing is saved yet/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Try again" })).toHaveAttribute("href", "/");
  });

  it("speaks the language the list was saved in", async () => {
    saveList({ ...list, locale: "am" });
    open(list.path);
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("Saturday 5-a-side");
    expect(screen.getByText("ተሳታፊዎችን ያስገቡ")).toBeInTheDocument();
  });
});
