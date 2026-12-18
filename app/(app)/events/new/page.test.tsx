import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/app/(app)/events/new/actions", () => ({ createEventAction: vi.fn() }));
vi.mock("@/app/(app)/events/new/_components/new-event-form", () => ({
  NewEventForm: ({ minDate }: { minDate: string }) => <p>form from {minDate}</p>,
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));

const { default: NewEventPage } = await import("@/app/(app)/events/new/page");

/** Renders the page and awaits its async part, the way the Suspense boundary would. */
async function renderPage() {
  const page = NewEventPage();
  const suspense = page.props.children[1];
  render(await suspense.props.children.type());
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-18T22:00:00Z"), toFake: ["Date"] });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("NewEventPage", () => {
  it("shows the form from today's date in Addis Ababa", async () => {
    signedInUser.mockResolvedValue({ id: "u1", name: "Abebe", email: "a@example.com" });
    await renderPage();
    // 22:00 UTC is already the 19th in Addis Ababa.
    expect(screen.getByText("form from 2026-12-19")).toBeInTheDocument();
  });

  it("sends someone whose session expired to sign in before they start typing", async () => {
    signedInUser.mockResolvedValue(null);
    await expect(renderPage()).rejects.toThrow("redirect:/auth/sign-in");
  });
});
