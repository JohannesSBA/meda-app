// @vitest-environment node
import { readFileSync } from "node:fs";
import { asc, sql } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { organizationInvites, organizationMembers, organizations } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import { addPeople } from "@/lib/db/test-people";

// Migration 0049 (MED-64) replaces the role "staff". Replays it on a database that still has it.
let db: Database;
let close: () => Promise<void>;

beforeAll(async () => {
  ({ db, close } = await createTestDb());
});
afterAll(() => close());

it("turns staff into managers who don't see the reports, and keeps owners", async () => {
  for (const table of ["organization_members", "organization_invites"]) {
    await db.execute(sql.raw(`alter table ${table} drop column sees_reports cascade`));
    await db.execute(sql.raw(`alter table ${table} drop constraint ${table}_role_known`));
    await db.execute(sql.raw(`alter table ${table} add constraint ${table}_role_known check (role in ('owner', 'staff'))`));
  }
  await addPeople(db, "owner", "staff");
  const [{ id }] = await db.insert(organizations).values({ name: "Bole", dealAmountSantim: 1, dealPeriod: "month" }).returning({ id: organizations.id });
  await db.execute(sql`insert into organization_members (user_id, organization_id, role) values ('owner', ${id}, 'owner'), ('staff', ${id}, 'staff')`);
  await db.execute(sql`insert into organization_invites (organization_id, email, role, code_hash, expires_at) values (${id}, 'new@pitch.et', 'staff', 'hash', now())`);

  for (const statement of readFileSync("drizzle/0050_add_staff_roles.sql", "utf8").split("--> statement-breakpoint")) await db.execute(sql.raw(statement));

  expect(await db.select({ userId: organizationMembers.userId, role: organizationMembers.role, seesReports: organizationMembers.seesReports }).from(organizationMembers).orderBy(asc(organizationMembers.userId))).toEqual([
    { userId: "owner", role: "owner", seesReports: false },
    { userId: "staff", role: "manager", seesReports: false },
  ]);
  expect(await db.select({ role: organizationInvites.role, seesReports: organizationInvites.seesReports }).from(organizationInvites)).toEqual([{ role: "manager", seesReports: false }]);
  await expect(db.update(organizationMembers).set({ seesReports: true }).where(sql`user_id = 'owner'`)).rejects.toThrow();
});
