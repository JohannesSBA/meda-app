import { render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ArrivalSender } from "@/app/_components/arrival-sender";
import { updateDoor } from "@/lib/tickets/door-store";
import type { UnsentArrival } from "@/lib/tickets/offline";

const fetchMock = vi.fn(async () => Response.json({ answers: [{ id: "a", ok: true, name: "Abebe", spots: 1, alreadyAt: null }] }));

beforeEach(() => {
  localStorage.clear();
  updateDoor({ canReach: true, trouble: null });
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

it("sends nothing when there is nothing to send", () => {
  render(<ArrivalSender />);
  window.dispatchEvent(new Event("online"));
  expect(fetchMock).not.toHaveBeenCalled();
});

it("sends what another tab kept after this page opened", async () => {
  render(<ArrivalSender />);
  const arrival: UnsentArrival = { id: "a", eventId: "e", at: Date.now(), endsAt: Date.now() + 60_000, ticket: { bookingId: "b" } };
  localStorage.setItem("meda.v1.arrival.a", JSON.stringify(arrival));
  window.dispatchEvent(new Event("online"));
  await vi.waitFor(() => expect(localStorage.getItem("meda.v1.arrival.a")).toBeNull());
  expect(fetchMock).toHaveBeenCalledOnce();
});
