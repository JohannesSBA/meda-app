// @vitest-environment node
import { asc } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { organizationContacts, organizationMembers, organizations } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import { editContact, eraseContact, saveContact } from "@/lib/organizations/contacts";

const NOW = new Date("2026-12-22T12:00:00Z");
const DEAL = { dealAmountSantim: 500_000, dealPeriod: "month" } as const;
const KEBEDE = { name: "Kebede", phone: "+251911234567", email: "kebede@example.com", notes: "Far pitch" };
const ALMAZ = { name: "Almaz", phone: "+251911000102", email: null, notes: null };
const BLANK = { name: null, phone: null, email: null, notes: null };

let db: Database;
let close: () => Promise<void>;
let organizationId: string;
let contactId: string;

const save = (contact: typeof KEBEDE | typeof ALMAZ) => saveContact(db, { organizationId, contact, now: NOW });
const edit = (contact: typeof KEBEDE | typeof ALMAZ, request = {}) => editContact(db, { contactId, actorId: "staff", contact, now: NOW, ...request });
const erase = (request = {}) => eraseContact(db, { contactId, actorId: "staff", now: NOW, ...request });
const { name, phone, email, notes } = organizationContacts;
const rows = () => db.select({ name, phone, email, notes }).from(organizationContacts).orderBy(asc(name));

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  await addPeople(db, "staff", "other-owner");
});
beforeEach(async () => {
  await db.delete(organizations);
  // Paused: the partner's records stay its own to correct.
  const [bole, other] = await db.insert(organizations).values([{ ...DEAL, name: "Bole pitch", pausedAt: NOW }, { ...DEAL, name: "Other" }]).returning({ id: organizations.id });
  organizationId = bole.id;
  await db.insert(organizationMembers).values([
    { userId: "staff", organizationId, role: "manager" },
    { userId: "other-owner", organizationId: other.id, role: "owner" },
  ]);
  contactId = (await save(KEBEDE)).id;
});
afterAll(() => close());

describe("editing a guest", () => {
  it("replaces what was saved, blanks included", async () => {
    expect(await edit(ALMAZ)).toEqual({ ok: true });
    expect(await rows()).toEqual([ALMAZ]);
  });

  it("refuses a phone number that is another guest's, and keeps both", async () => {
    await save(ALMAZ);
    expect(await edit({ ...KEBEDE, phone: ALMAZ.phone })).toEqual({ ok: false, reason: "phone-taken" });
    expect(await rows()).toEqual([ALMAZ, KEBEDE]);
  });
});

describe("erasing a guest", () => {
  it("leaves nothing that says who they were, and can't be undone or edited after", async () => {
    expect(await erase()).toEqual({ ok: true });
    expect(await rows()).toEqual([BLANK]);
    expect(await erase()).toEqual({ ok: false, reason: "gone" });
    expect(await edit(KEBEDE)).toEqual({ ok: false, reason: "gone" });
    expect(await rows()).toEqual([BLANK]);
  });

  it("makes the same phone number a new guest", async () => {
    await erase();
    expect((await save(KEBEDE)).id).not.toBe(contactId);
    expect(await rows()).toHaveLength(2);
  });

  it("must be whole: the database keeps no details without a name", async () => {
    await expect(db.update(organizationContacts).set({ name: null })).rejects.toThrow();
  });
});

it("is only for the partner's own people, about its own guests", async () => {
  for (const change of [erase, (request: object) => edit(ALMAZ, request)]) {
    expect(await change({ actorId: "other-owner" })).toEqual({ ok: false, reason: "gone" });
    expect(await change({ actorId: "nobody" })).toEqual({ ok: false, reason: "not-partner" });
    expect(await change({ contactId: "tirunesh" })).toEqual({ ok: false, reason: "gone" });
  }
  expect(await rows()).toEqual([KEBEDE]);
});
