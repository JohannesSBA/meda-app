// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { deleteAccountData } from "@/lib/account/queries";
import type { Database } from "@/lib/db/client";
import { events, groups } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import { getEventDetails } from "@/lib/events/queries";
import { editGroup } from "@/lib/groups/members";
import { createGroup, listGroupsForAdmin, setGroupVerified } from "@/lib/groups/queries";

const ORG = "organizer";
const ADMIN = "admin-1";
const NOW = new Date("2026-12-19T08:00:00Z");

describe("verified groups (issue #79)", () => {
  let db: Database;
  let close: () => Promise<void>;
  let groupId: string;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
  });
  beforeEach(async () => {
    await db.delete(events);
    await db.delete(groups);
    await addPeople(db, ORG, ADMIN);
    groupId = await createGroup(db, { userId: ORG, input: { name: "Kirkos runners", kind: "club", area: "Kirkos" } });
  });
  afterAll(async () => {
    await close();
  });

  const row = async () => (await db.select().from(groups).where(eq(groups.id, groupId)))[0];

  it("records when and which admin verified a group, and can take it back", async () => {
    expect(await setGroupVerified(db, { groupId, adminId: ADMIN, verified: true, reviewedName: "Kirkos runners", now: NOW })).toEqual({ ok: true });
    expect(await row()).toMatchObject({ verifiedAt: NOW, verifiedBy: ADMIN });
    expect(await setGroupVerified(db, { groupId, adminId: ADMIN, verified: false, now: NOW })).toEqual({ ok: true });
    expect(await row()).toMatchObject({ verifiedAt: null, verifiedBy: null });
  });

  it("won't verify a group renamed after the admin looked at it (Codex review)", async () => {
    await editGroup(db, { groupId, userId: ORG, input: { name: "Fake runners", kind: "club", area: "Kirkos" } });
    expect(await setGroupVerified(db, { groupId, adminId: ADMIN, verified: true, reviewedName: "Kirkos runners", now: NOW })).toEqual({
      ok: false,
      reason: "renamed",
    });
    expect(await row()).toMatchObject({ verifiedAt: null });
    expect(await setGroupVerified(db, { groupId, adminId: ADMIN, verified: true, reviewedName: " fake RUNNERS ", now: NOW })).toEqual({ ok: true });
    expect(await setGroupVerified(db, { groupId, adminId: ADMIN, verified: true, now: NOW })).toEqual({ ok: false, reason: "renamed" });
  });

  it("answers no-group for a missing or malformed id", async () => {
    expect(await setGroupVerified(db, { groupId: "nope", adminId: ADMIN, verified: true, reviewedName: "x", now: NOW })).toEqual({ ok: false, reason: "no-group" });
    expect(await setGroupVerified(db, { groupId: "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d", adminId: ADMIN, verified: true, reviewedName: "x", now: NOW })).toEqual({
      ok: false,
      reason: "no-group",
    });
  });

  it("removes the badge when organizers rename the group, but not for a change of case or spaces", async () => {
    await setGroupVerified(db, { groupId, adminId: ADMIN, verified: true, reviewedName: "Kirkos runners", now: NOW });
    await editGroup(db, { groupId, userId: ORG, input: { name: "  KIRKOS RUNNERS ", kind: "club", area: "Arada" } });
    expect(await row()).toMatchObject({ verifiedAt: NOW, verifiedBy: ADMIN, area: "Arada" });
    await editGroup(db, { groupId, userId: ORG, input: { name: "Kirkos sprinters", kind: "club", area: "Arada" } });
    expect(await row()).toMatchObject({ name: "Kirkos sprinters", verifiedAt: null, verifiedBy: null });
  });

  it("keeps a group verified when the admin who verified it deletes their account, without their id", async () => {
    await setGroupVerified(db, { groupId, adminId: ADMIN, verified: true, reviewedName: "Kirkos runners", now: NOW });
    await deleteAccountData(db, { userId: ADMIN, now: new Date() });
    expect(await row()).toMatchObject({ verifiedAt: NOW, verifiedBy: null });
  });

  it("lists every group for admins, unverified first, and finds them by name", async () => {
    const other = await createGroup(db, { userId: ORG, input: { name: "Arada yoga", kind: "pickup", area: "" } });
    await setGroupVerified(db, { groupId: other, adminId: ADMIN, verified: true, reviewedName: "Arada yoga", now: NOW });
    const all = await listGroupsForAdmin(db, { query: "", page: 1 });
    expect(all.items.map((group) => [group.name, group.verifiedAt !== null, group.memberCount])).toEqual([
      ["Kirkos runners", false, 1],
      ["Arada yoga", true, 1],
    ]);
    expect((await listGroupsForAdmin(db, { query: "YOGA", page: 1 })).items.map((group) => group.name)).toEqual(["Arada yoga"]);
    expect((await listGroupsForAdmin(db, { query: "%", page: 1 })).items).toEqual([]);
  });

  it("tells the event page whether the event's group is verified", async () => {
    const [{ id }] = await db
      .insert(events)
      .values({
        title: "Sunday run",
        kind: "Group run",
        venue: "Meskel Square",
        area: "Kirkos",
        latitude: 9.01,
        longitude: 38.76,
        startsAt: new Date("2026-12-20T04:00:00Z"),
        durationMinutes: 60,
        priceSantim: 0,
        capacity: 20,
        organizerId: ORG,
        groupId,
      })
      .returning({ id: events.id });
    expect((await getEventDetails(db, id, NOW))?.groupVerified).toBe(false);
    await setGroupVerified(db, { groupId, adminId: ADMIN, verified: true, reviewedName: "Kirkos runners", now: NOW });
    expect((await getEventDetails(db, id, NOW))?.groupVerified).toBe(true);
  });
});
