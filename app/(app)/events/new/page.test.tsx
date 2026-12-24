import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
const requirePublicSide = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/app/(app)/events/new/actions", () => ({ createEventAction: vi.fn() }));
vi.mock("@/app/(app)/events/new/_components/new-event-form", () => ({
  NewEventForm: ({ minDate, group }: { minDate: string; group?: { name: string } }) => (
    <p>
      form from {minDate}
      {group ? ` for ${group.name}` : ""}
    </p>
  ),
}));
const groupForMember = vi.fn();
vi.mock("@/lib/db/client", () => ({ getDb: () => ({}) }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("@/lib/groups/queries", () => ({ getGroupForMember: (_db: unknown, input: unknown) => groupForMember(input) }));
const sendPartnersToWorkspace = vi.fn();
vi.mock("@/lib/organizations/workspace", () => ({ sendPartnersToWorkspace }));
vi.mock("@/lib/public-side", () => ({ requirePublicSide }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));

const { default: NewEventPage } = await import("@/app/(app)/events/new/page");

/** Renders the page and awaits its async part, the way the Suspense boundary would. */
async function renderPage(params: Record<string, string> = {}) {
  const page = await NewEventPage({ searchParams: Promise.resolve(params), params: Promise.resolve({}) } as PageProps<"/events/new">);
  const suspense = page.props.children[1];
  render(await suspense.props.children.type(suspense.props.children.props));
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

  it("sets the form up for a group game when an organizer schedules one", async () => {
    signedInUser.mockResolvedValue({ id: "u1", name: "Abebe", email: "a@example.com" });
    groupForMember.mockResolvedValue({ id: "g1", name: "Bole Lions", role: "organizer" });
    await renderPage({ group: "g1" });
    expect(groupForMember).toHaveBeenCalledWith({ groupId: "g1", userId: "u1" });
    expect(screen.getByText("form from 2026-12-19 for Bole Lions")).toBeInTheDocument();
  });

  it("leaves the group out for a member who isn't an organizer", async () => {
    signedInUser.mockResolvedValue({ id: "u1", name: "Abebe", email: "a@example.com" });
    groupForMember.mockResolvedValue({ id: "g1", name: "Bole Lions", role: "member" });
    await renderPage({ group: "g1" });
    expect(screen.getByText("form from 2026-12-19")).toBeInTheDocument();
  });

  it("sends a partner account to its workspace, where its events belong", async () => {
    signedInUser.mockResolvedValue({ id: "u1", name: "Abebe", email: "a@example.com" });
    sendPartnersToWorkspace.mockRejectedValueOnce(new Error("redirect:/partner"));
    await expect(renderPage()).rejects.toThrow("redirect:/partner");
  });

  it("sends someone whose session expired to sign in before they start typing", async () => {
    signedInUser.mockResolvedValue(null);
    await expect(renderPage()).rejects.toThrow("redirect:/auth/sign-in");
  });
});
