import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { FeatureFlagsProvider, FeatureGate, FLAGS_CHANGED_EVENT } from "@/components/feature-flags/provider";
const url = vi.hoisted(() => ({ path: "/one", query: "" }));
vi.mock("next/navigation", () => ({ usePathname: () => url.path, useSearchParams: () => new URLSearchParams(url.query) }));
const request = vi.fn<typeof fetch>();
beforeEach(() => { request.mockReset(); vi.stubGlobal("fetch", request); });
afterEach(() => { vi.unstubAllGlobals(); url.path = "/one"; url.query = ""; });
const ON = { feature_flags_demo: true };
const content = (
  <>
    <FeatureGate feature="feature_flags_demo" fallback={<p>Unavailable</p>}><label>Protected<input /></label></FeatureGate>
    <FeatureGate feature="unknown">Unknown UI</FeatureGate>
  </>
);
const tree = (initialFlags = {}) => <FeatureFlagsProvider initialFlags={initialFlags}>{content}</FeatureFlagsProvider>;
/** A response the test releases when it wants. */
function held() {
  let release: (flags: object) => void = () => {};
  const response = new Promise<Response>((resolve) => { release = (flags) => resolve(Response.json(flags)); });
  return { response, release };
}
const refocus = () => act(() => { window.dispatchEvent(new Event("focus")); });

it("trusts the flags the server just read, without asking again on first load", () => {
  render(tree(ON));
  expect(screen.getByLabelText("Protected")).toBeVisible();
  expect(screen.queryByText("Unknown UI")).toBeNull();
  expect(request).not.toHaveBeenCalled();
});
it("hides the feature during a recheck, keeps what was typed, and shows it again when still on", async () => {
  const { response, release } = held();
  request.mockReturnValueOnce(response);
  render(tree(ON));
  await userEvent.type(screen.getByLabelText("Protected"), "1000 1234");
  refocus();
  expect(screen.getByLabelText("Protected")).not.toBeVisible();
  expect(screen.queryByText("Unavailable")).toBeNull();
  await act(async () => { release(ON); });
  expect(screen.getByLabelText("Protected")).toBeVisible();
  expect(screen.getByLabelText("Protected")).toHaveValue("1000 1234");
});
it.each([
  ["the flag is off", () => Promise.resolve(Response.json({ feature_flags_demo: false }))],
  ["the person is signed out", () => Promise.resolve(Response.json({ error: "unauthorized" }, { status: 401 }))],
  ["the network fails", () => Promise.reject(new Error("offline"))],
])("removes the feature and shows the fallback when %s", async (_case, answer) => {
  request.mockImplementationOnce(answer);
  render(tree(ON));
  refocus();
  expect(await screen.findByText("Unavailable")).toBeVisible();
  expect(screen.queryByLabelText("Protected")).toBeNull();
});
it.each([
  ["path", () => { url.path = "/two"; }],
  ["query", () => { url.query = "view=map"; }],
])("rechecks when only the %s changes, hiding the feature at once", async (_part, navigate) => {
  const { response, release } = held();
  request.mockReturnValueOnce(response);
  const view = render(tree(ON));
  navigate();
  view.rerender(tree(ON));
  expect(screen.getByLabelText("Protected")).not.toBeVisible();
  expect(request).toHaveBeenCalledTimes(1);
  await act(async () => { release({ feature_flags_demo: false }); });
  expect(screen.queryByLabelText("Protected")).toBeNull();
});
it("rechecks after an admin change, ignores the older response and aborts on unmount", async () => {
  const first = held();
  request.mockReturnValueOnce(first.response).mockResolvedValueOnce(Response.json({ feature_flags_demo: false })).mockReturnValueOnce(new Promise(() => {}));
  const view = render(tree(ON));
  refocus();
  act(() => { window.dispatchEvent(new Event(FLAGS_CHANGED_EVENT)); });
  await waitFor(() => expect(screen.getByText("Unavailable")).toBeVisible());
  await act(async () => { first.release(ON); });
  expect(screen.queryByLabelText("Protected")).toBeNull();
  refocus();
  view.unmount();
  expect(request.mock.calls[2][1]?.signal?.aborted).toBe(true);
});
