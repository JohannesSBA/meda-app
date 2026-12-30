import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EventCard } from "@/app/(app)/_components/event-card";

const event = {
  id: "e1",
  title: "Bole Saturday long run",
  kind: "Long run",
  venue: "Bole Medhanialem",
  area: "Bole",
  startsAt: "2026-12-19T13:00:00.000Z",
  durationMinutes: 90,
  priceSantim: 15000,
  cover: null,
  going: 0,
};

describe("EventCard", () => {
  it("shows when, what, where and the price, and links once, named after the event", () => {
    render(<EventCard event={event} locale="en" />);
    expect(screen.getByText("Sat, Dec 19, 4:00 PM")).toBeInTheDocument();
    expect(screen.getByText("Bole Medhanialem, Bole")).toBeInTheDocument();
    expect(screen.getByText("150 ETB")).toBeInTheDocument();
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByRole("link", { name: event.title })).toHaveAttribute("href", "/events/e1");
    expect(screen.getByRole("heading", { level: 2, name: event.title })).toBeInTheDocument();
  });

  it("shows the cover, or a drawing until there is one", () => {
    const { container, rerender } = render(<EventCard event={event} locale="en" />);
    expect(screen.getByTestId("cover-fallback")).toBeInTheDocument();
    rerender(<EventCard event={{ ...event, cover: "https://pictures.example/run.webp" }} locale="en" />);
    expect(container.querySelector("img")).toHaveAttribute("src", "https://pictures.example/run.webp");
    expect(screen.queryByTestId("cover-fallback")).toBeNull();
  });

  it("says how many are going, once someone is", () => {
    const { rerender } = render(<EventCard event={event} locale="en" />);
    expect(screen.queryByText(/going/)).toBeNull();
    rerender(<EventCard event={{ ...event, going: 12 }} locale="en" />);
    expect(screen.getByText("12 going")).toBeInTheDocument();
  });

  it("reads in Amharic, with a note and another address when given", () => {
    render(<EventCard event={event} locale="am" href="/events/e1/manage" note="You're hosting" titleAs="h3" />);
    expect(screen.getByText("150 ብር")).toBeInTheDocument();
    expect(screen.getByText("You're hosting")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3 })).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute("href", "/events/e1/manage");
  });
});
