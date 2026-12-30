import { render, screen, within } from "@testing-library/react";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { bookings, events, groupMembers, groups, users, type NewEventRow } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople, person } from "@/tests/support/test-people";

let db: Database;
let close: () => Promise<void>;
const signedInUser = vi.fn();
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
// The picture actions talk to the database; they have their own tests.
vi.mock("@/app/(app)/profile/actions", () => ({
  uploadProfilePictureAction: vi.fn(),
  removeProfilePictureAction: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));

const { ProfileDetails } = await import("@/app/(app)/profile/_components/profile-details");

const abebe = {
  id: "user-me",
  name: "Abebe Bikila",
  email: "abebe@example.com",
  image: null,
  createdAt: "2026-11-02T10:00:00.000Z",
};
const run: NewEventRow = {
  title: "Sunrise run",
  kind: "Group run",
  venue: "Entoto Park gate",
  area: "Gullele",
  latitude: 9.08,
  longitude: 38.76,
  startsAt: new Date("2099-12-19T04:00:00Z"),
  durationMinutes: 60,
  priceSantim: 0,
  capacity: 20,
  organizerId: "someone",
};

beforeAll(async () => {
  ({ db, close } = await createTestDb({ openPublicSide: true }));
});
beforeEach(async () => {
  await db.delete(events);
  await db.delete(groups);
  await db.delete(users);
  signedInUser.mockResolvedValue(abebe);
});
afterAll(() => close());

describe("ProfileDetails", () => {
  it("shows someone new who they are and what to do next, with no public profile and no hosting figures", async () => {
    render(await ProfileDetails());

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Abebe Bikila");
    // Their email and password are in Settings.
    expect(screen.queryByText("abebe@example.com")).toBeNull();
    expect(screen.getByText("On Meda since November 2026")).toBeInTheDocument();
    expect(screen.getByText("AB")).toBeInTheDocument();
    expect(screen.getByLabelText("Choose a picture")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Settings/ })).toHaveAttribute("href", "/settings");
    expect(screen.getByText("Events joined").nextElementSibling).toHaveTextContent("0");
    expect(screen.queryByText("Guests checked in")).toBeNull();
    expect(screen.queryByText("Events hosted")).toBeNull();
    expect(screen.queryByRole("link", { name: "See your public profile" })).toBeNull();
    expect(screen.getByRole("link", { name: "Find an event" })).toHaveAttribute("href", "/events");
    expect(screen.getByRole("link", { name: "Start a group" })).toHaveAttribute("href", "/my-groups");
  });

  it("shows their record, next events and groups, and links to their public profile", async () => {
    await addPeople(db, person(abebe.id, abebe.name));
    const [mine, , attended] = await db
      .insert(events)
      .values([{ ...run, title: "My own run", organizerId: abebe.id }, run, { ...run, title: "Old run", startsAt: new Date("2026-01-10T04:00:00Z") }])
      .returning();
    await db.insert(bookings).values({ eventId: attended.id, userId: abebe.id, spots: 2, status: "confirmed", checkedInAt: new Date("2026-01-10T04:00:00Z") });
    const [group] = await db.insert(groups).values({ name: "Entoto runners", kind: "club", createdBy: abebe.id }).returning();
    await db.insert(groupMembers).values({ groupId: group.id, userId: abebe.id, role: "organizer" });
    render(await ProfileDetails());

    expect(screen.getByText("Events joined").nextElementSibling).toHaveTextContent("1");
    const next = within(screen.getByRole("region", { name: "Coming up" }));
    expect(next.getAllByRole("listitem")).toHaveLength(1);
    expect(next.getByRole("link", { name: "My own run" })).toHaveAttribute("href", `/events/${mine.id}/manage`);
    expect(next.getByText("Hosting")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Entoto runners/ })).toHaveAttribute("href", `/my-groups/${group.id}`);
    expect(screen.getByRole("link", { name: "See your public profile" })).toHaveAttribute("href", "/people/user-me");
  });

  it("shows the uploaded picture and offers to remove it", async () => {
    signedInUser.mockResolvedValue({ ...abebe, image: "/api/profile-pictures/user-me?v=1" });
    const { container } = render(await ProfileDetails());

    expect(container.querySelector("img")).toHaveAttribute("src", "/api/profile-pictures/user-me?v=1");
    expect(screen.getByRole("button", { name: "Remove picture", hidden: true })).toBeInTheDocument();
  });

  it("sends someone whose session expired to sign in", async () => {
    signedInUser.mockResolvedValue(null);
    await expect(ProfileDetails()).rejects.toThrow("redirect:/auth/sign-in");
  });
});
