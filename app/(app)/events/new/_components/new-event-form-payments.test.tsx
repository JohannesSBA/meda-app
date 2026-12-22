import { mapTiles } from "@/lib/maps/tiles";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { FeatureFlagsProvider } from "@/components/feature-flags/provider";
import type { NewEventFormState } from "@/lib/events/new-event";

// The real payments gate around the price (MED-16); new-event-form.test.tsx covers the rest of the form.
vi.mock("next/navigation", () => ({ usePathname: () => "/events/new", useSearchParams: () => new URLSearchParams() }));
vi.mock("leaflet", () => {
  const map = { setView: () => map, on: () => map, remove: () => {}, panTo: () => map };
  const layer = { addTo: () => layer, setLatLng: () => layer };
  return { map: () => map, tileLayer: () => layer, circleMarker: () => layer };
});
vi.mock("leaflet/dist/leaflet.css", () => ({}));
const { NewEventForm } = await import("@/app/(app)/events/new/_components/new-event-form");

const request = vi.fn<typeof fetch>();
beforeEach(() => { request.mockReset(); vi.stubGlobal("fetch", request); });
afterEach(() => { vi.unstubAllGlobals(); });

const action = vi.fn<(previous: NewEventFormState, form: FormData) => Promise<NewEventFormState>>(async () => null);
async function typePriceThenRefocus(flags: object) {
  request.mockResolvedValue(Response.json(flags));
  render(
    <FeatureFlagsProvider initialFlags={{ chapa_payments: true }}>
      <NewEventForm action={action} tiles={mapTiles({})} minDate="2026-12-18" />
    </FeatureFlagsProvider>,
  );
  const price = screen.getByLabelText("Price per spot (ETB)");
  await userEvent.clear(price);
  await userEvent.type(price, "250");
  act(() => { window.dispatchEvent(new Event("focus")); });
}
async function submittedPrices() {
  await userEvent.click(screen.getByRole("button", { name: "Publish event" }));
  await waitFor(() => expect(action).toHaveBeenCalled());
  return action.mock.lastCall?.[1].getAll("priceEtb");
}

it("keeps the typed price when the host comes back to the tab and payments are still on", async () => {
  await typePriceThenRefocus({ chapa_payments: true });
  await waitFor(() => expect(screen.getByLabelText("Price per spot (ETB)")).toBeVisible());
  expect(screen.getByLabelText("Price per spot (ETB)")).toHaveValue("250");
  expect(await submittedPrices()).toEqual(["250"]);
});

it("still submits the typed price, never a free event, when payments were turned off meanwhile", async () => {
  await typePriceThenRefocus({ chapa_payments: false });
  expect(await screen.findByText("Online payments are currently unavailable.")).toBeVisible();
  expect(screen.queryByLabelText("Price per spot (ETB)")).toBeNull();
  expect(await submittedPrices()).toEqual(["250"]);
});
