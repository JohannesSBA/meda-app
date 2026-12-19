import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EventSummary } from "@/app/(app)/_components/event-summary";

const event = {
  title: "Bole Saturday long run",
  kind: "Long run",
  venue: "Bole Medhanialem",
  area: "Bole",
  startsAt: new Date("2026-12-19T13:00:00Z"),
  durationMinutes: 90,
  priceSantim: 15000,
};

describe("EventSummary", () => {
  it("shows when, what, where and the price, in Addis Ababa time", () => {
    render(<EventSummary event={event} href="/events/e1" note="Hosting" />);
    expect(screen.getByRole("link", { name: event.title })).toHaveAttribute("href", "/events/e1");
    expect(screen.getByText("Long run · Bole Medhanialem, Bole")).toBeInTheDocument();
    expect(screen.getByText("Sat, Dec 19")).toBeInTheDocument();
    expect(screen.getByText("150 ETB")).toBeInTheDocument();
    expect(screen.getByText("Hosting")).toBeInTheDocument();
  });

  it("reads in Amharic: the date, the type and the price", () => {
    render(<EventSummary event={event} locale="am" />);
    expect(screen.getByText("ቅዳሜ፣ ዲሴም 19")).toBeInTheDocument();
    expect(screen.getByText("ረጅም ሩጫ · Bole Medhanialem, Bole")).toBeInTheDocument();
    expect(screen.getByText("150 ብር")).toBeInTheDocument();
  });

  it("starts with the cover picture when the list has room for one", () => {
    const { container } = render(<EventSummary event={event} cover="https://pictures.example/run.webp" />);
    expect(container.querySelector("img")).toHaveAttribute("src", "https://pictures.example/run.webp");
  });

  it("shows the type's first letters until the event has a cover", () => {
    render(<EventSummary event={event} cover={null} />);
    expect(screen.getByTestId("cover-fallback")).toHaveTextContent("LR");
  });

  it("leaves the picture out where the list didn't ask for one", () => {
    const { container } = render(<EventSummary event={event} />);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.queryByTestId("cover-fallback")).toBeNull();
  });
});
