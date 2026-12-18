import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { NewEventFormState } from "@/lib/events/new-event";

// Leaflet needs a real browser layout; a stand-in map is enough here (the e2e test uses the real one).
vi.mock("leaflet", () => {
  const map = { setView: () => map, on: () => map, remove: () => {}, panTo: () => map };
  const layer = { addTo: () => layer, setLatLng: () => layer };
  return { map: () => map, tileLayer: () => layer, circleMarker: () => layer };
});
vi.mock("leaflet/dist/leaflet.css", () => ({}));

const { NewEventForm } = await import("@/app/(app)/events/new/_components/new-event-form");

describe("NewEventForm", () => {
  it("labels every field and offers the formats", () => {
    render(<NewEventForm action={vi.fn()} minDate="2026-12-18" />);
    for (const label of ["Name", "Format", "Venue", "Area", "Date", "Start time (EAT)", "Length", "Price per spot (ETB)", "Spots"]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(screen.getByRole("option", { name: "5-a-side" })).toBeInTheDocument();
    expect(screen.getByLabelText("Date")).toHaveAttribute("min", "2026-12-18");
    expect(screen.getByRole("button", { name: "Publish event" })).toBeInTheDocument();
  });

  it("shows each error beside its field and keeps what was typed", async () => {
    const failed: NewEventFormState = {
      errors: { title: "Give the event a name.", latitude: "Drop a pin on the map so players can find the venue." },
      values: {
        title: "",
        kind: "7-a-side",
        venue: "Kazanchis turf",
        area: "Kazanchis",
        latitude: "",
        longitude: "",
        date: "2026-12-20",
        time: "18:00",
        durationMinutes: "60",
        priceEtb: "200",
        capacity: "14",
      },
    };
    const action = vi.fn(async () => failed);
    render(<NewEventForm action={action} minDate="2026-12-18" />);

    await userEvent.click(screen.getByRole("button", { name: "Publish event" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Fix the highlighted fields");
    expect(screen.getByLabelText("Name")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Name")).toHaveAccessibleDescription(/Give the event a name/);
    expect(screen.getByText("Drop a pin on the map so players can find the venue.")).toBeInTheDocument();
    expect(screen.getByLabelText("Venue")).toHaveValue("Kazanchis turf");
    expect(screen.getByLabelText("Spots")).toHaveValue(14);
    // Both selects keep the non-default choices too.
    expect(screen.getByLabelText("Format")).toHaveValue("7-a-side");
    expect(screen.getByLabelText("Length")).toHaveValue("60");
  });

  it("fills the coordinates from the phone's location", async () => {
    const getCurrentPosition = vi.fn((success: PositionCallback) =>
      success({ coords: { latitude: 9.01, longitude: 38.76 } } as GeolocationPosition),
    );
    Object.defineProperty(navigator, "geolocation", { value: { getCurrentPosition }, configurable: true });
    render(<NewEventForm action={vi.fn()} minDate="2026-12-18" />);

    await userEvent.click(screen.getByRole("button", { name: "Use my location" }));

    expect(screen.getByText("Pinned at 9.01000, 38.76000")).toBeInTheDocument();
    expect(screen.getByLabelText("Latitude")).toHaveValue("9.010000");
  });
});
