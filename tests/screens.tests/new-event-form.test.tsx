import type { ReactNode } from "react";
import { screen, waitFor } from "@testing-library/react";
import { renderWithToaster, findToast } from "@/tests/support/test-toasts";
import { mapTiles } from "@/lib/maps/tiles";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { NewEventFormState } from "@/lib/events/new-event";

let canSellOnline = true;
// These fixtures model enabled payments; flag visibility has separate coverage.
vi.mock("@/components/feature-flags/provider", () => ({ FeatureGate: ({ children }: { children: ReactNode }) => children, useFeature: () => canSellOnline }));

// Leaflet needs a real browser layout; a stand-in map is enough here (the e2e test uses the real one).
vi.mock("leaflet", () => {
  const map = { setView: () => map, on: () => map, remove: () => {}, panTo: () => map };
  const layer = { addTo: () => layer, setLatLng: () => layer };
  return { map: () => map, tileLayer: () => layer, circleMarker: () => layer };
});
vi.mock("leaflet/dist/leaflet.css", () => ({}));

const { NewEventForm } = await import("@/app/(app)/events/new/_components/new-event-form");

describe("NewEventForm", () => {
  it("labels every field and offers types grouped by category", () => {
    renderWithToaster(<NewEventForm action={vi.fn()} tiles={mapTiles({})} minDate="2026-12-18" />);
    for (const label of ["Name", "Type", "Venue", "Area", "Date", "Start time (EAT)", "Length", "Price per spot (ETB)", "Spots"]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(screen.getByRole("option", { name: "5-a-side" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Running" })).toContainElement(screen.getByRole("option", { name: "Group run" }));
    expect(screen.getByRole("group", { name: "Fitness and wellness" })).toContainElement(screen.getByRole("option", { name: "Yoga" }));
    expect(screen.getByLabelText("Date")).toHaveAttribute("min", "2026-12-18");
    expect(screen.getByRole("button", { name: "Publish event" })).toBeInTheDocument();
  });

  it("shows each error beside its field and keeps what was typed", async () => {
    const failed: NewEventFormState = {
      errors: { title: "Give the event a name.", latitude: "Drop a pin on the map so people can find the venue." },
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
        payment: "",
        capacity: "14",
        spaceId: "",
      },
    };
    const action = vi.fn(async () => failed);
    renderWithToaster(<NewEventForm action={action} tiles={mapTiles({})} minDate="2026-12-18" />);

    await userEvent.click(screen.getByRole("button", { name: "Publish event" }));

    expect(await findToast("Fix the highlighted fields")).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Name")).toHaveAccessibleDescription(/Give the event a name/);
    expect(screen.getByText("Drop a pin on the map so people can find the venue.")).toBeInTheDocument();
    expect(screen.getByLabelText("Venue")).toHaveValue("Kazanchis turf");
    expect(screen.getByLabelText("Spots")).toHaveValue(14);
    // Both selects keep the non-default choices too.
    expect(screen.getByLabelText("Type")).toHaveValue("7-a-side");
    expect(screen.getByLabelText("Length")).toHaveValue("60");
  });

  it("asks a partner with pitches which one, and keeps the choice when it's taken (MED-58)", async () => {
    const values = { title: "Cup", kind: "5-a-side", venue: "Bole", area: "Bole", latitude: "9", longitude: "38", date: "2026-12-20", time: "18:00", durationMinutes: "90", payment: "direct", priceEtb: "0", capacity: "10", spaceId: "p2" };
    const action = vi.fn(async (): Promise<NewEventFormState> => ({ errors: { spaceId: "Far pitch is taken by Training." }, values }));
    const form = (spaces?: { id: string; name: string }[]) => <NewEventForm action={action} tiles={mapTiles({})} minDate="2026-12-18" visibility="private" spaces={spaces} />;
    const { rerender } = renderWithToaster(form());
    expect(screen.queryByLabelText("Pitch or room")).not.toBeInTheDocument();
    rerender(form([{ id: "p1", name: "Near pitch" }, { id: "p2", name: "Far pitch" }]));
    expect(screen.getByLabelText("Pitch or room")).toHaveValue("");
    await userEvent.selectOptions(screen.getByLabelText("Pitch or room"), "Far pitch");
    await userEvent.click(screen.getByRole("button", { name: "Publish event" }));
    expect(await screen.findByText("Far pitch is taken by Training.")).toBeInTheDocument();
    expect(screen.getByLabelText("Pitch or room")).toHaveValue("p2");
    expect(screen.getByLabelText("Pitch or room")).toHaveAccessibleDescription(/is taken by Training/);
  });

  it("fills the coordinates from the phone's location", async () => {
    const getCurrentPosition = vi.fn((success: PositionCallback) =>
      success({ coords: { latitude: 9.01, longitude: 38.76 } } as GeolocationPosition),
    );
    Object.defineProperty(navigator, "geolocation", { value: { getCurrentPosition }, configurable: true });
    renderWithToaster(<NewEventForm action={vi.fn()} tiles={mapTiles({})} minDate="2026-12-18" />);

    await userEvent.click(screen.getByRole("button", { name: "Use my location" }));

    expect(screen.getByText("Pinned at 9.01000, 38.76000")).toBeInTheDocument();
    expect(screen.getByLabelText("Latitude")).toHaveValue("9.010000");
  });

  it("keeps a group game's members-only box ticked after a refused submit", async () => {
    const failed: NewEventFormState = {
      errors: { title: "Give the event a name." },
      values: {
        title: "",
        kind: "5-a-side",
        venue: "Bole community pitch",
        area: "Bole",
        latitude: "8.9935",
        longitude: "38.7861",
        date: "2026-12-20",
        time: "18:00",
        durationMinutes: "90",
        payment: "online", priceEtb: "0",
        capacity: "10",
        spaceId: "",
      },
      membersOnly: true,
    };
    renderWithToaster(<NewEventForm action={vi.fn(async () => failed)} tiles={mapTiles({})} minDate="2026-12-18" group={{ id: "g", name: "Thursday 7s" }} />);
    await userEvent.click(screen.getByLabelText(/Only group members can book/));
    await userEvent.click(screen.getByRole("button", { name: "Publish event" }));

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByLabelText(/Only group members can book/)).toBeChecked();
  });

  it("offers who can see it only for a partner's event, and keeps the choice after a refused submit (MED-19)", async () => {
    const values = { title: "", kind: "5-a-side", venue: "Bole", area: "Bole", latitude: "9", longitude: "38", date: "2026-12-20", time: "18:00", durationMinutes: "90", payment: "online", priceEtb: "0", capacity: "10", spaceId: "" };
    const action = vi.fn(async (_previous: NewEventFormState, data: FormData): Promise<NewEventFormState> => ({ errors: { title: "Give the event a name." }, values, visibility: data.get("visibility") as "link" }));
    const { rerender } = renderWithToaster(<NewEventForm action={action} tiles={mapTiles({})} minDate="2026-12-18" />);
    expect(screen.queryByRole("group", { name: "Who can see it" })).not.toBeInTheDocument();

    rerender(<NewEventForm action={action} tiles={mapTiles({})} minDate="2026-12-18" visibility="private" />);
    expect(screen.getByRole("radio", { name: /^Private/ })).toBeChecked();
    for (const choice of [/^Link only/, /^Public/]) {
      await userEvent.click(screen.getByRole("radio", { name: choice }));
      await userEvent.click(screen.getByRole("button", { name: "Publish event" }));
      // The button names itself again once the refused submit is back.
      expect(await screen.findByRole("button", { name: "Publish event" })).toBeEnabled();
      await waitFor(() => expect(screen.getByRole("radio", { name: choice })).toBeChecked());
    }
    expect(action).toHaveBeenCalledTimes(2);
  });

  it("asks a partner how guests pay once there's a price, starting from paying them directly (MED-35)", async () => {
    const sent: (string | null)[] = [];
    const action = vi.fn(async (_previous: NewEventFormState, formData: FormData): Promise<NewEventFormState> => {
      sent.push(formData.get("payment") as string | null);
      await new Promise<void>((resolve) => (finish = resolve));
      return { errors: {}, values: Object.fromEntries(formData.entries()) as NonNullable<NewEventFormState>["values"] };
    });
    let finish = () => {};
    renderWithToaster(<NewEventForm action={action} tiles={mapTiles({})} minDate="2026-12-18" visibility="private" />);
    expect(screen.queryByRole("group", { name: "How guests pay" })).toBeNull();
    const price = screen.getByLabelText("Price per spot (ETB)");
    await userEvent.clear(price);
    await userEvent.type(price, "150");
    expect(screen.getByRole("radio", { name: /^They pay you directly/ })).toBeChecked();
    for (const choice of [/^Online on Meda/, /^They pay you directly/, /^Online on Meda/]) {
      await userEvent.click(screen.getByRole("radio", { name: choice }));
      await userEvent.click(screen.getByRole("button", { name: "Publish event" }));
      finish();
      // React resets the form after an action: the choice just sent must stay picked.
      await screen.findByRole("button", { name: "Publish event" });
      expect(screen.getByRole("radio", { name: choice })).toBeChecked();
    }
    expect(sent).toEqual(["online", "direct", "online"]);
    // Changed while the form is being sent: the newer choice stays.
    await userEvent.click(screen.getByRole("button", { name: "Publish event" }));
    await userEvent.click(screen.getByRole("radio", { name: /^They pay you directly/ }));
    finish();
    await screen.findByRole("button", { name: "Publish event" });
    expect(screen.getByRole("radio", { name: /^They pay you directly/ })).toBeChecked();
  });

  it("offers a partner only direct payment while online payments are off, and regular hosts no choice", async () => {
    canSellOnline = false;
    const { rerender } = renderWithToaster(<NewEventForm key="partner" action={vi.fn()} tiles={mapTiles({})} minDate="2026-12-18" visibility="private" />);
    await userEvent.type(screen.getByLabelText("Price per spot (ETB)"), "5");
    expect(screen.getByRole("radio", { name: /^Online on Meda/ })).toBeDisabled();
    expect(screen.getByRole("radio", { name: /^Online on Meda/ })).toHaveAccessibleDescription("Online payments are currently unavailable.");
    canSellOnline = true;
    rerender(<NewEventForm key="regular" action={vi.fn()} tiles={mapTiles({})} minDate="2026-12-18" />);
    await userEvent.type(screen.getByLabelText("Price per spot (ETB)"), "5");
    expect(screen.queryByRole("group", { name: "How guests pay" })).toBeNull();
  });

  it("changes one date of a series, or the later ones with their days, and keeps the choice after a refusal (MED-54)", async () => {
    const initial = { title: "Weeknight", kind: "5-a-side", venue: "Bole pitch", area: "Bole", latitude: "8.99", longitude: "38.78", date: "2026-12-29", time: "18:00", durationMinutes: "90", priceEtb: "0", payment: "online", capacity: "10", spaceId: "" };
    const repeat = { repeats: "weekly" as const, intervalWeeks: 1, weekdays: [2, 4], monthWeek: 1, monthDay: 2, ends: "never" as const, endsOn: "", maxDates: "" };
    const sent: Record<string, unknown>[] = [];
    const action = async (_previous: NewEventFormState, data: FormData): Promise<NewEventFormState> => {
      sent.push({ scope: data.get("scope"), date: data.get("date"), weekdays: data.getAll("weekdays") });
      return { errors: {}, values: { ...initial, title: "Typed" }, formError: "No", repeat: { values: { ...repeat, weekdays: [1] }, errors: {} } };
    };
    renderWithToaster(<NewEventForm action={action} tiles={mapTiles({})} minDate="2026-12-18" initial={initial} visibility="private" series={{ repeat }} />);
    expect(screen.getByRole("radio", { name: /^This date only/ })).toBeChecked();
    expect(screen.queryByLabelText("Repeats")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("radio", { name: /^This and later dates/ }));
    expect(screen.queryByLabelText("Date")).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Tuesday" })).toBeChecked();
    await userEvent.click(screen.getByRole("button", { name: "Publish event" }));
    expect(await findToast("No")).toBeInTheDocument();
    expect(sent).toEqual([{ scope: "later", date: "2026-12-29", weekdays: ["2", "4"] }]);
    expect(screen.getByRole("radio", { name: /^This and later dates/ })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Monday" })).toBeChecked();
  });

  it("offers later dates without their days while recurring events are off", async () => {
    renderWithToaster(<NewEventForm action={vi.fn()} tiles={mapTiles({})} minDate="2026-12-18" visibility="private" series={{}} />);
    await userEvent.click(screen.getByRole("radio", { name: /^This and later dates/ }));
    expect(screen.queryByLabelText("Repeats")).not.toBeInTheDocument();
  });

  it("doesn't ask a partner who can see the event while the public side is off", () => {
    renderWithToaster(<NewEventForm action={vi.fn()} tiles={mapTiles({})} minDate="2026-12-18" visibility="private" canChooseVisibility={false} />);
    expect(screen.queryByRole("group", { name: "Who can see it" })).not.toBeInTheDocument();
    expect(document.querySelector('[name="visibility"]')).toBeNull();
  });
});
