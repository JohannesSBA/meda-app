// @vitest-environment node
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { events, featureFlags, organizationInvites, organizationMembers, organizations, users, securityEvents } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import { acceptInvite, replaceOwnerInvite } from "@/lib/organizations/changes";
import { findMembership } from "@/lib/organizations/queries";
import { TEAM_MAX, type StaffAccess } from "@/lib/organizations/rules";
import { changeStaffAccess, inviteStaff, listTeam, removeStaff, withdrawStaffInvite } from "@/lib/organizations/team";

const NOW = new Date("2026-12-22T09:00:00Z");
const EMAIL = "staff@pitch.et";
const DEAL = { dealAmountSantim: 500_000, dealPeriod: "month" } as const;

let db: Database;
let close: () => Promise<void>;
let bole = "";
let other = "";

const setFlag = (enabled: boolean) => db.update(featureFlags).set({ enabled }).where(eq(featureFlags.key, "partner_workspace"));
const MANAGER = { role: "manager", seesReports: true } as const;
const invite = (email = EMAIL, access: StaffAccess = MANAGER) => inviteStaff(db, { ownerId: "owner", email, access, now: NOW });

async function invitedCode(email = EMAIL): Promise<string> {
  const result = await invite(email);
  if (!result.ok) throw new Error(`inviteStaff refused: ${result.reason}`);
  return result.invite.code;
}

beforeAll(async () => {
  ({ db, close } = await createTestDb());
});
beforeEach(async () => {
  await db.delete(events);
  await db.delete(organizations);
  await db.delete(users);
  await addPeople(db, "owner", "staff", "other-owner", "other-staff", "new", "new-staff", "new-owner");
  await setFlag(true);
  [{ id: bole }, { id: other }] = await db.insert(organizations).values([{ ...DEAL, name: "Bole pitch" }, { ...DEAL, name: "Other pitch" }]).returning({ id: organizations.id });
  await db.insert(organizationMembers).values([
    { userId: "owner", organizationId: bole, role: "owner", joinedAt: NOW },
    { userId: "staff", organizationId: bole, role: "manager", joinedAt: new Date("2026-12-01T00:00:00Z") },
    { userId: "other-owner", organizationId: other, role: "owner", joinedAt: NOW },
    { userId: "other-staff", organizationId: other, role: "manager", joinedAt: NOW },
  ]);
});
afterAll(() => close());

describe("a partner's staff", () => {
  it("are managers without the reports when the version before the roles added them (MED-64)", async () => {
    const formerly = { role: "manager", seesReports: false };
    const code = await invitedCode();
    await db.execute(sql`update organization_invites set role = 'staff', sees_reports = false`);
    await db.execute(sql`update organization_members set role = 'staff' where user_id = 'staff'`);
    expect(await findMembership(db, "staff")).toMatchObject(formerly);
    const team = await listTeam(db, bole);
    expect([team.members[1], team.invites[0]]).toMatchObject([formerly, formerly]);
    expect(await acceptInvite(db, { code, user: { id: "new", email: EMAIL, emailVerified: true, createdAt: NOW }, now: NOW })).toMatchObject({ ok: true });
    expect(await findMembership(db, "new")).toMatchObject(formerly);
    expect(await changeStaffAccess(db, { ownerId: "owner", userId: "staff", access: MANAGER, now: NOW })).toEqual({ ok: true });
    expect(await findMembership(db, "staff")).toMatchObject(MANAGER);
  });

  it("join through the owner's invite and are listed after the owner", async () => {
    const code = await invitedCode();
    expect((await listTeam(db, bole)).invites).toMatchObject([{ email: EMAIL, ...MANAGER }]);
    const user = { id: "new", email: EMAIL, emailVerified: true, createdAt: NOW };
    expect(await acceptInvite(db, { code, user, now: NOW })).toEqual({ ok: true, organizationId: bole, role: "manager" });
    expect(await db.select({ kind: securityEvents.kind, userId: securityEvents.userId }).from(securityEvents)).toContainEqual({ kind: "staff-added", userId: user.id });
    expect(await findMembership(db, "new")).toMatchObject({ ...MANAGER, organizationName: "Bole pitch" });
    const team = await listTeam(db, bole);
    expect(team.members.map((member) => member.userId)).toEqual(["owner", "staff", "new"]);
    expect(team.invites).toEqual([]);
  });

  it("are invited, removed and withdrawn only by the owner", async () => {
    await invitedCode();
    const [{ id: inviteId }] = (await listTeam(db, bole)).invites;
    for (const ownerId of ["staff", "nobody"]) {
      expect(await inviteStaff(db, { ownerId, email: "x@pitch.et", access: MANAGER, now: NOW })).toEqual({ ok: false, reason: "not-owner" });
      expect(await withdrawStaffInvite(db, { ownerId, inviteId })).toEqual({ ok: false, reason: "not-owner" });
      expect(await removeStaff(db, { ownerId, userId: "staff" })).toEqual({ ok: false, reason: "not-owner" });
    }
    // Another partner's owner can't reach into this one.
    await withdrawStaffInvite(db, { ownerId: "other-owner", inviteId });
    await removeStaff(db, { ownerId: "other-owner", userId: "staff" });
    const team = await listTeam(db, bole);
    expect(team.members).toHaveLength(2);
    expect(team.invites).toHaveLength(1);
  });

  it("get another role from the owner only, and a new invite carries the role picked last (MED-64)", async () => {
    const accountant = { role: "accountant", seesReports: false } as const;
    await db.delete(securityEvents);
    for (const ownerId of ["staff", "other-owner", "nobody"]) expect(await changeStaffAccess(db, { ownerId, userId: "staff", access: MANAGER, now: NOW })).toMatchObject({ ok: false });
    expect(await findMembership(db, "staff")).toMatchObject({ role: "manager", seesReports: false });
    expect(await changeStaffAccess(db, { ownerId: "owner", userId: "staff", access: accountant, now: NOW })).toEqual({ ok: true });
    expect(await findMembership(db, "staff")).toMatchObject(accountant);
    // Saving the same role again is no change.
    expect(await changeStaffAccess(db, { ownerId: "owner", userId: "staff", access: accountant, now: new Date(NOW.getTime() + 2 * 60 * 60_000) })).toEqual({ ok: true });
    // The owner stays the owner, and someone already removed is no longer there to change.
    for (const userId of ["owner", "new"]) expect(await changeStaffAccess(db, { ownerId: "owner", userId, access: accountant, now: NOW })).toEqual({ ok: false, reason: "gone" });
    expect(await findMembership(db, "owner")).toMatchObject({ role: "owner" });
    expect(await db.select({ kind: securityEvents.kind, userId: securityEvents.userId }).from(securityEvents)).toEqual([{ kind: "staff-role", userId: "staff" }]);

    await invite();
    await invite(EMAIL, accountant);
    expect((await listTeam(db, bole)).invites).toEqual([expect.objectContaining({ email: EMAIL, ...accountant })]);
  });

  it("lose access when removed, but the owner can't be", async () => {
    await db.delete(securityEvents);
    expect(await removeStaff(db, { ownerId: "owner", userId: "staff" })).toEqual({ ok: true });
    expect(await db.select({ kind: securityEvents.kind, userId: securityEvents.userId }).from(securityEvents)).toEqual([{ kind: "staff-removed", userId: "staff" }]);
    expect(await findMembership(db, "staff")).toBeNull();
    await removeStaff(db, { ownerId: "owner", userId: "owner" });
    expect(await findMembership(db, "owner")).toMatchObject({ role: "owner" });
  });

  it("can't use a withdrawn or replaced link", async () => {
    const first = await invitedCode();
    const second = await invitedCode();
    const user = { id: "new", email: EMAIL, emailVerified: true, createdAt: NOW };
    expect(await acceptInvite(db, { code: first, user, now: NOW })).toEqual({ ok: false, reason: "invalid" });
    const [{ id: inviteId }] = (await listTeam(db, bole)).invites;
    expect(await withdrawStaffInvite(db, { ownerId: "owner", inviteId })).toEqual({ ok: true });
    expect(await acceptInvite(db, { code: second, user, now: NOW })).toEqual({ ok: false, reason: "invalid" });
  });

  it("can't be invited with an address in use, past the limit, or while the feature is off", async () => {
    await addPeople(db, { id: "sara", name: "Sara", email: "sara@example.com" });
    expect(await invite("sara@example.com")).toEqual({ ok: false, reason: "email-used" });
    await inviteStaff(db, { ownerId: "other-owner", email: "taken@pitch.et", access: MANAGER, now: NOW });
    expect(await invite("taken@pitch.et")).toEqual({ ok: false, reason: "email-invited" });

    await invitedCode();
    const already = 3;
    const more = Array.from({ length: TEAM_MAX - already }, (_, index) => `more-${index}`);
    await addPeople(db, ...more);
    await db.insert(organizationMembers).values(more.map((userId) => ({ userId, organizationId: bole, role: "manager" as const })));
    expect(await invite("late@pitch.et")).toEqual({ ok: false, reason: "team-full" });
    // Sending a waiting invite again takes no extra place.
    expect(await invite()).toMatchObject({ ok: true });

    await setFlag(false);
    expect(await invite()).toEqual({ ok: false, reason: "feature-disabled" });
    expect(await db.select().from(organizationInvites).where(eq(organizationInvites.organizationId, bole))).toHaveLength(1);
  });
});

it("hands the partner's events to a new owner, and nobody else's", async () => {
  const game = { title: "5-a-side", kind: "5-a-side", venue: "Bole", area: "Bole", latitude: 8.99, longitude: 38.78, startsAt: NOW, durationMinutes: 60, priceSantim: 0, capacity: 10 } as const;
  await db.insert(events).values([
    { ...game, title: "Theirs", organizerId: "gone", organizationId: bole },
    { ...game, title: "Not theirs", organizerId: "gone" },
  ]);
  const code = await invitedCode();
  await acceptInvite(db, { code, user: { id: "new-staff", email: EMAIL, emailVerified: true, createdAt: NOW }, now: NOW });
  expect((await db.select().from(events)).map((event) => event.organizerId)).toEqual(["gone", "gone"]);

  await db.delete(organizationMembers).where(eq(organizationMembers.userId, "owner"));
  const [{ updatedAt }] = await db.select({ updatedAt: organizations.updatedAt }).from(organizations).where(eq(organizations.id, bole));
  const again = await replaceOwnerInvite(db, { adminId: "admin", organizationId: bole, seen: updatedAt.toISOString(), email: "next@pitch.et", now: NOW });
  if (!again.ok) throw new Error(again.reason);
  await acceptInvite(db, { code: again.invite.code, user: { id: "new-owner", email: "next@pitch.et", emailVerified: true, createdAt: NOW }, now: NOW });
  const rows = await db.select({ title: events.title, organizerId: events.organizerId }).from(events).orderBy(events.title);
  expect(rows).toEqual([
    { title: "Not theirs", organizerId: "gone" },
    { title: "Theirs", organizerId: "new-owner" },
  ]);
});
