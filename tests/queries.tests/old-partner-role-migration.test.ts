// @vitest-environment node
import { readFileSync } from "node:fs";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { organizationInvites, organizationMembers, organizations } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";

// Migration 0001 (MED-88) runs on databases that were there before the clean start (MED-29). Replays it on such a database.
let db: Database;
let close: () => Promise<void>;

beforeAll(async () => {
  ({ db, close } = await createTestDb());
});
afterAll(() => close());

it("turns the old \"staff\" role into \"manager\" and gives the limits table its key's new name", async () => {
  await addPeople(db, "owner", "old", "receptionist");
  const [{ id: organizationId }] = await db.insert(organizations).values({ name: "Bole pitch", dealAmountSantim: 500_000, dealPeriod: "month" }).returning({ id: organizations.id });
  await db.insert(organizationMembers).values([
    { userId: "owner", organizationId, role: "owner" },
    { userId: "old", organizationId, role: "manager" },
    { userId: "receptionist", organizationId, role: "receptionist" },
  ]);
  await db.insert(organizationInvites).values({ organizationId, email: "new@pitch.et", role: "manager", codeHash: "hash", expiresAt: new Date() });
  await db.execute(sql`update organization_members set role = 'staff' where user_id = 'old'`);
  await db.execute(sql`update organization_invites set role = 'staff'`);
  await db.execute(sql`alter table limit_counts rename constraint limit_counts_pkey to auth_attempts_pkey`);

  const statements = readFileSync("drizzle/0001_old_partner_role.sql", "utf8").split("--> statement-breakpoint");
  for (const statement of statements) await db.execute(sql.raw(statement));

  const members = await db.select({ userId: organizationMembers.userId, role: organizationMembers.role, seesReports: organizationMembers.seesReports }).from(organizationMembers).orderBy(organizationMembers.userId);
  expect(members).toEqual([
    { userId: "old", role: "manager", seesReports: false },
    { userId: "owner", role: "owner", seesReports: false },
    { userId: "receptionist", role: "receptionist", seesReports: false },
  ]);
  expect(await db.select({ role: organizationInvites.role }).from(organizationInvites)).toEqual([{ role: "manager" }]);
  const keys = await db.execute(sql`select conname from pg_constraint where conrelid = 'limit_counts'::regclass and contype = 'p'`);
  expect(keys).toMatchObject({ rows: [{ conname: "limit_counts_pkey" }] });
});
