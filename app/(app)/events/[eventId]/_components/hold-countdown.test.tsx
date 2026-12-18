import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
const { formatTimeLeft, HoldCountdown, RETRY_MS } = await import("@/app/(app)/events/[eventId]/_components/hold-countdown");

const NOW = new Date("2026-12-18T10:00:00Z");

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  refresh.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("formatTimeLeft", () => {
  it("shows minutes and seconds, rounding up, never below zero", () => {
    expect(formatTimeLeft(15 * 60_000)).toBe("15:00");
    expect(formatTimeLeft(65_500)).toBe("1:06");
    expect(formatTimeLeft(1)).toBe("0:01");
    expect(formatTimeLeft(-5000)).toBe("0:00");
  });
});

describe("HoldCountdown", () => {
  it("counts down each second, then reloads the page's data once when the hold ends", () => {
    render(<HoldCountdown until={new Date(NOW.getTime() + 2000).toISOString()} />);
    expect(screen.getByRole("timer")).toHaveTextContent("0:02 left to pay");

    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByRole("timer")).toHaveTextContent("0:01 left to pay");
    expect(refresh).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByRole("timer")).toHaveTextContent("Your hold has ended.");
    expect(refresh).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(RETRY_MS - 1000));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("reloads again while the server, with a slower clock, still shows the hold", () => {
    render(<HoldCountdown until={new Date(NOW.getTime() + 1000).toISOString()} />);
    act(() => vi.advanceTimersByTime(1000));
    expect(refresh).toHaveBeenCalledTimes(1);

    // The reload came back with the same hold, so the countdown is still on the page.
    act(() => vi.advanceTimersByTime(RETRY_MS));
    expect(refresh).toHaveBeenCalledTimes(2);
    act(() => vi.advanceTimersByTime(RETRY_MS));
    expect(refresh).toHaveBeenCalledTimes(3);
  });
});
