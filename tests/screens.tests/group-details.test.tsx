import { render, screen } from "@testing-library/react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople, person } from "@/tests/support/test-people";
import type { Database } from "@/lib/db/client";
import { events, groupMembers } from "@/lib/db/schema";
import { createGroup } from "@/lib/groups/queries";

let db: Database;
let close: () => Promise<void>;
const signedInUser = vi.fn();
let brokenDb = false;
vi.mock("@/lib/db/client", () => ({
  getDb: () => (brokenDb ? { select: () => { throw new Error("database down"); } } : db),
}));
const report = vi.hoisted(() => vi.fn<(error: unknown, context: unknown) => Promise<void>>(async () => {}));
vi.mock("@/lib/errors", async () => {
  const { createWithErrorReporting } = await import("@/lib/errors/with-error-reporting");
  return { withErrorReporting: createWithErrorReporting(report as never) };
});
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
const notFound = vi.fn(() => {
  throw new Error("not found");
});
vi.mock("next/navigation", () => ({ notFound, redirect: vi.fn(), unstable_rethrow: () => {} }));
vi.mock("next/cache", () => ({ io: async () => {}, refresh: vi.fn() }));
vi.mock("@/app/(app)/my-groups/[groupId]/actions", () => ({
  deleteGroupAction: vi.fn(),
  editGroupAction: vi.fn(),
  leaveGroupAction: vi.fn(),
  promoteMemberAction: vi.fn(),
  removeMemberAction: vi.fn(),
  resetInviteAction: vi.fn(),
}));

const { GroupDetails } = await import("@/app/(app)/my-groups/[groupId]/_components/group-details");

beforeAll(async () => {
  ({ db, close } = await createTestDb({ openPublicSide: true }));
  await addPeople(db, "boss", "org", "someone", "user-me", "abebe", "member-me");
});

afterAll(async () => {
  await close();
});

describe("GroupDetails", () => {
  it("shows the group to its members", async () => {
    signedInUser.mockResolvedValue({ id: "user-me" });
    const groupId = await createGroup(db, { userId: "user-me", input: { name: "Bole Lions", kind: "club", area: "Bole" } });

    render(await GroupDetails({ params: Promise.resolve({ groupId }) }));

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Bole Lions");
    expect(screen.getAllByText("Club")[0]).toBeInTheDocument();
    expect(screen.getByText("Meets in Bole")).toBeInTheDocument();
    expect(screen.getByText("1 member")).toBeInTheDocument();
    expect(screen.getByText("You organize this group")).toBeInTheDocument();
    expect((screen.getByLabelText("Invite link") as HTMLInputElement).value).toMatch(/\/join\/[0-9a-f]{32}$/);
    expect(screen.getByRole("link", { name: "Schedule an event" })).toHaveAttribute("href", `/events/new?group=${groupId}`);
    expect(screen.getByRole("button", { name: "Delete group" })).toBeInTheDocument();
  });

  it("lists members with names, upcoming games, and member-only controls for organizers", async () => {
    signedInUser.mockResolvedValue({ id: "org" });
    const groupId = await createGroup(db, { userId: "org", input: { name: "Kazanchis 7s", kind: "team", area: "" } });
    await db.insert(groupMembers).values({ groupId, userId: "abebe" });
    await addPeople(db,
      person("org", "Organizer One"),
      person("abebe", "Abebe Bikila"));
    await db.insert(events).values({
      title: "Tuesday 7s",
      kind: "7-a-side",
      venue: "Kazanchis turf",
      area: "Kazanchis",
      latitude: 9.0,
      longitude: 38.7,
      startsAt: new Date("2099-01-01T15:00:00Z"),
      durationMinutes: 90,
      priceSantim: 0,
      capacity: 14,
      organizerId: "org",
      groupId,
      membersOnly: true,
    });

    render(await GroupDetails({ params: Promise.resolve({ groupId }) }));

    const members = screen.getByRole("region", { name: "Members" });
    expect(members).toHaveTextContent("Organizer One (you)");
    expect(members).toHaveTextContent("Abebe Bikila");
    expect(screen.getByRole("button", { name: "Make Abebe Bikila an organizer" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove Abebe Bikila from the group" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Tuesday 7s" })).toBeInTheDocument();
    expect(screen.getByText("Members only · 14 spots left")).toBeInTheDocument();
    // The only organizer, with others in the group, is asked to hand over before leaving.
    expect(screen.getByText("Make someone else an organizer before you leave.")).toBeInTheDocument();
  });

  it("shows members no organizer controls and no invite link", async () => {
    const groupId = await createGroup(db, { userId: "boss", input: { name: "Piassa runners", kind: "club", area: "" } });
    await db.insert(groupMembers).values({ groupId, userId: "member-me" });
    signedInUser.mockResolvedValue({ id: "member-me" });

    render(await GroupDetails({ params: Promise.resolve({ groupId }) }));

    expect(screen.queryByLabelText("Invite link")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Remove/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Schedule an event" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Leave group" })).toBeInTheDocument();
  });

  it("is a 404 for anyone outside the group", async () => {
    const groupId = await createGroup(db, { userId: "someone", input: { name: "Private", kind: "team", area: "" } });
    signedInUser.mockResolvedValue({ id: "user-me" });
    await expect(GroupDetails({ params: Promise.resolve({ groupId }) })).rejects.toThrow("not found");
  });

  it("reports a failed load with the group and who asked, then rethrows", async () => {
    signedInUser.mockResolvedValue({ id: "user-me" });
    brokenDb = true;
    const groupId = "6f1c9a52-4d7e-4b8a-9c3f-2a1b0c9d8e7f";
    await expect(GroupDetails({ params: Promise.resolve({ groupId }) })).rejects.toThrow("database down");
    expect(report).toHaveBeenCalledWith(expect.any(Error), { operation: "groups.page", userId: "user-me", details: { groupId } });
    brokenDb = false;
  });
});
