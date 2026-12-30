import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EventGrid } from "@/app/(app)/_components/event-grid";
import type { EventCardBatch } from "@/lib/events/cards";

const batch = (names: string[], next: string | null): EventCardBatch => ({
  events: names.map((title) => ({ id: title, title, kind: "Group run", venue: "Entoto", area: "Gullele", startsAt: "2099-01-01T05:00:00.000Z", durationMinutes: 60, priceSantim: 0, cover: null, going: 0 })),
  next,
});

// jsdom has no IntersectionObserver: this one reports only when a test scrolls to the end.
let watching: (() => void)[] = [];
const scrollToEnd = () => act(async () => watching.forEach((report) => report()));
const answer = vi.fn<(url: string, init: { signal: AbortSignal }) => Promise<Response>>();

beforeEach(() => {
  watching = [];
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      private report = () => this.callback([{ isIntersecting: true }]);
      constructor(private callback: (entries: { isIntersecting: boolean }[]) => void) {}
      observe() {
        watching.push(this.report);
      }
      disconnect() {
        watching = watching.filter((report) => report !== this.report);
      }
    },
  );
  answer.mockReset();
  vi.stubGlobal("fetch", answer);
});
afterEach(() => vi.unstubAllGlobals());

const show = (first: EventCardBatch, source = "/api/events/search?q=run") => <EventGrid first={first} source={source} pageHref="/events?q=run" />;
const titles = () => screen.getAllByRole("listitem").map((item) => item.querySelector("h2")?.textContent);

describe("EventGrid", () => {
  it("loads the next events when the end comes near, until there are none", async () => {
    answer.mockResolvedValueOnce(Response.json(batch(["C"], "cursor-2"))).mockResolvedValueOnce(Response.json(batch(["D"], null)));
    render(show(batch(["A", "B"], "cursor-1")));
    expect(answer).not.toHaveBeenCalled();

    await scrollToEnd();
    expect(answer.mock.calls[0][0]).toBe("/api/events/search?q=run&after=cursor-1");
    expect(titles()).toEqual(["A", "B", "C"]);
    expect(screen.getByRole("status")).toHaveTextContent("Showing 3 events");

    await scrollToEnd();
    expect(answer.mock.calls[1][0]).toBe("/api/events/search?q=run&after=cursor-2");
    expect(titles()).toEqual(["A", "B", "C", "D"]);
    expect(screen.getByRole("status")).toHaveTextContent("Showing all 4 events");
    expect(screen.queryByRole("link", { name: "Show more events" })).toBeNull();
    expect(watching).toEqual([]);
  });

  it("asks once while an answer is on its way", async () => {
    answer.mockReturnValue(new Promise(() => {}));
    render(show(batch(["A"], "cursor-1")));
    await scrollToEnd();
    fireEvent.click(screen.getByRole("link", { name: "Loading more events" }));
    expect(answer).toHaveBeenCalledTimes(1);
  });

  it("says when loading fails, stops asking by itself, and tries again when told to", async () => {
    answer.mockResolvedValueOnce(new Response(null, { status: 500 })).mockResolvedValueOnce(Response.json(batch(["B"], null)));
    render(show(batch(["A"], "cursor-1")));
    await scrollToEnd();
    expect(screen.getByRole("alert")).toHaveTextContent("More events didn't load.");
    await scrollToEnd();
    expect(answer).toHaveBeenCalledTimes(1);

    await act(async () => fireEvent.click(screen.getByRole("link", { name: "Try again" })));
    expect(titles()).toEqual(["A", "B"]);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("starts over for another search", async () => {
    answer.mockResolvedValueOnce(Response.json(batch(["B"], null)));
    const { rerender } = render(show(batch(["A"], "cursor-1")));
    await scrollToEnd();
    rerender(show(batch(["Yoga"], null), "/api/events/search?q=yoga"));
    expect(titles()).toEqual(["Yoga"]);
  });

  it("links to the next events for when JavaScript hasn't loaded, and stops loading when left", async () => {
    answer.mockReturnValue(new Promise(() => {}));
    const { unmount } = render(show(batch(["A"], "cursor-1")));
    expect(screen.getByRole("link", { name: "Show more events" })).toHaveAttribute("href", "/events?q=run&after=cursor-1");
    await scrollToEnd();
    unmount();
    expect(answer.mock.calls[0][1].signal.aborted).toBe(true);
  });
});
