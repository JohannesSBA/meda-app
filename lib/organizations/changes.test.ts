// @vitest-environment node
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { adminActions, featureFlags, organizationInvites, organizationMembers, organizations, userProfiles } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import { acceptInvite, createPartner, editDeal, recordDealPayment, replaceOwnerInvite, setPartnerPaused } from "@/lib/organizations/changes";
import { emailHasAccount, findInvite, findMembership, getPartner, listPartners } from "@/lib/organizations/queries";

const ADMIN = "admin-1";
const NOW = new Date("2026-12-22T09:00:00Z");
const LATER = new Date("2026-12-23T09:00:00Z");
const TODAY = "2026-12-22";
const DEAL = { name: "Bole pitch", dealAmountSantim: 500_000, dealPeriod: "month", paidUntil: null, notes: null } as const;
const OWNER = { id: "owner-1", email: "owner@pitch.et", emailVerified: true, createdAt: LATER };

let db: Database;
let close: () => Promise<void>;

async function add(email: string = OWNER.email, deal: Partial<Parameters<typeof editDeal>[1]["input"]> = {}, now = NOW) {
  const result = await createPartner(db, { adminId: ADMIN, input: { ...DEAL, ...deal, email }, now });
  if (!result.ok) throw new Error(`createPartner refused: ${result.reason}`);
  return { organizationId: result.organizationId, code: result.invite.code };
}

const setFlag = (enabled: boolean) => db.update(featureFlags).set({ enabled }).where(eq(featureFlags.key, "partner_workspace"));
const log = () => db.select({ action: adminActions.action, targetId: adminActions.targetId, label: adminActions.targetLabel, reason: adminActions.reason }).from(adminActions);

beforeAll(async () => {
  ({ db, close } = await createTestDb());
});
beforeEach(async () => {
  await db.delete(organizations);
  await db.delete(adminActions);
  await db.delete(userProfiles);
  await setFlag(true);
});
afterAll(() => close());

describe("adding a partner", () => {
  it("saves the deal, one owner invite and the log entry, and never the code itself", async () => {
    const { organizationId, code } = await add();
    expect(await getPartner(db, organizationId)).toMatchObject({ ...DEAL, pausedAt: null, owner: null, invite: { email: OWNER.email, expiresAt: new Date("2027-01-05T09:00:00Z") } });
    const [invite] = await db.select().from(organizationInvites);
    expect(invite.codeHash).not.toContain(code);
    expect((await findInvite(db, code))?.organizationName).toBe("Bole pitch");
    expect(await log()).toEqual([{ action: "create_partner", targetId: organizationId, label: "Bole pitch", reason: null }]);
  });

  it("refuses an address with a Meda account, whatever its case, and saves nothing", async () => {
    await db.insert(userProfiles).values({ userId: "sara", name: "Sara", email: "Owner@Pitch.et" });
    expect(await createPartner(db, { adminId: ADMIN, input: { ...DEAL, email: OWNER.email }, now: NOW })).toEqual({ ok: false, reason: "email-used" });
    expect(await db.select().from(organizations)).toEqual([]);
    expect(await log()).toEqual([]);
  });

  it("refuses an address another partner's invite holds, until that invite expires", async () => {
    await add();
    const again = { adminId: ADMIN, input: { ...DEAL, name: "Other pitch", email: OWNER.email } };
    expect(await createPartner(db, { ...again, now: NOW })).toEqual({ ok: false, reason: "email-invited" });
    expect(await db.select().from(organizations)).toHaveLength(1);
    expect(await createPartner(db, { ...again, now: new Date("2027-01-05T09:00:00Z") })).toMatchObject({ ok: true });
  });

  it("does nothing while the feature is off", async () => {
    await setFlag(false);
    expect(await createPartner(db, { adminId: ADMIN, input: { ...DEAL, email: OWNER.email }, now: NOW })).toEqual({ ok: false, reason: "feature-disabled" });
  });
});

it("also finds accounts only Neon Auth knows", async () => {
  expect(await emailHasAccount(db, "auth@only.et")).toBe(false);
  await db.execute(sql`create schema neon_auth`);
  try {
    await db.execute(sql`create table neon_auth."user" (id text, email text)`);
    await db.execute(sql`insert into neon_auth."user" values ('u', 'Auth@only.et')`);
    expect(await emailHasAccount(db, "auth@only.et")).toBe(true);
    expect(await emailHasAccount(db, "nobody@only.et")).toBe(false);
  } finally {
    await db.execute(sql`drop schema neon_auth cascade`);
  }
});

describe("accepting an invite", () => {
  it("makes the invited person the owner and uses up the link", async () => {
    const { organizationId, code } = await add();
    expect(await acceptInvite(db, { code, user: OWNER, now: LATER })).toEqual({ ok: true, organizationId });
    expect(await findMembership(db, OWNER.id)).toEqual({ organizationId, organizationName: "Bole pitch", role: "owner", pausedAt: null });
    expect(await db.select().from(organizationInvites)).toEqual([]);
    expect(await acceptInvite(db, { code, user: { ...OWNER, id: "other" }, now: LATER })).toEqual({ ok: false, reason: "invalid" });
    expect(await acceptInvite(db, { code, user: OWNER, now: LATER })).toEqual({ ok: false, reason: "already-partner" });
  });

  it("refuses the wrong person, an older account, an expired link and a feature that is off", async () => {
    const { code } = await add();
    const accept = (user: Partial<typeof OWNER>, now = LATER) => acceptInvite(db, { code, user: { ...OWNER, ...user }, now });
    expect(await accept({ email: "someone@else.et" })).toEqual({ ok: false, reason: "wrong-email" });
    expect(await accept({ emailVerified: false })).toEqual({ ok: false, reason: "unverified" });
    expect(await accept({ createdAt: new Date("2026-12-01T00:00:00Z") })).toEqual({ ok: false, reason: "existing-account" });
    expect(await accept({}, new Date("2027-02-01T00:00:00Z"))).toEqual({ ok: false, reason: "expired" });
    await setFlag(false);
    expect(await accept({})).toEqual({ ok: false, reason: "feature-disabled" });
    expect(await db.select().from(organizationMembers)).toEqual([]);
  });
});

describe("sending the invite again", () => {
  it("replaces the link, and still accepts someone who signed up from the first one", async () => {
    const { organizationId, code } = await add();
    await db.insert(userProfiles).values({ userId: OWNER.id, name: "Owner", email: OWNER.email });
    const now = new Date("2027-01-20T00:00:00Z");
    const again = await replaceOwnerInvite(db, { adminId: ADMIN, organizationId, seen: NOW.toISOString(), email: OWNER.email, now });
    if (!again.ok) throw new Error(again.reason);
    expect(await acceptInvite(db, { code, user: OWNER, now })).toEqual({ ok: false, reason: "invalid" });
    expect(await acceptInvite(db, { code: again.invite.code, user: OWNER, now })).toMatchObject({ ok: true });
    expect((await log()).map((entry) => entry.action)).toEqual(["create_partner", "invite_partner_owner"]);
  });

  it("can move to a new address, but not one in use, and keeps the old invite when refused", async () => {
    const { organizationId, code } = await add();
    await add("second@pitch.et", { name: "Second pitch" });
    await db.insert(userProfiles).values({ userId: "sara", name: "Sara", email: "sara@example.com" });
    const invite = (email: string) => replaceOwnerInvite(db, { adminId: ADMIN, organizationId, seen: NOW.toISOString(), email, now: NOW });
    expect(await invite("sara@example.com")).toEqual({ ok: false, reason: "email-used" });
    expect(await invite("second@pitch.et")).toEqual({ ok: false, reason: "email-invited" });
    expect(await findInvite(db, code)).not.toBeNull();
    expect(await invite("new@pitch.et")).toMatchObject({ ok: true, invite: { email: "new@pitch.et" } });
    expect((await getPartner(db, organizationId))?.invite?.email).toBe("new@pitch.et");
  });

  it("is refused once the partner has an owner", async () => {
    const { organizationId, code } = await add();
    await acceptInvite(db, { code, user: OWNER, now: LATER });
    expect(await replaceOwnerInvite(db, { adminId: ADMIN, organizationId, seen: NOW.toISOString(), email: "x@pitch.et", now: LATER })).toEqual({ ok: false, reason: "has-owner" });
  });

  it("refuses a page that still shows the invite another admin replaced", async () => {
    const { organizationId } = await add();
    const invite = (email: string) => replaceOwnerInvite(db, { adminId: ADMIN, organizationId, seen: NOW.toISOString(), email, now: LATER });
    const first = await invite("new@pitch.et");
    if (!first.ok) throw new Error(first.reason);
    expect(await invite("old@pitch.et")).toEqual({ ok: false, reason: "changed" });
    expect((await findInvite(db, first.invite.code))?.invite.email).toBe("new@pitch.et");
  });
});

describe("the deal", () => {
  const seen = NOW.toISOString();

  it("moves on one period per payment, and a second click on the same page is refused", async () => {
    const { organizationId } = await add();
    const payment = { adminId: ADMIN, organizationId, seen, today: TODAY, now: LATER };
    expect(await recordDealPayment(db, payment)).toEqual({ ok: true });
    expect(await recordDealPayment(db, payment)).toEqual({ ok: false, reason: "changed" });
    expect((await getPartner(db, organizationId))?.paidUntil).toBe("2027-01-22");
    expect((await log()).at(-1)).toMatchObject({ action: "record_partner_payment", reason: "5,000 ETB, paid until 2027-01-22" });
  });

  it("saves an edit with what it was before, and refuses one from an old page", async () => {
    const { organizationId } = await add();
    const input = { ...DEAL, name: "Bole arena", dealAmountSantim: 6_000_000, dealPeriod: "year" as const, paidUntil: "2027-12-22" };
    const edit = { adminId: ADMIN, organizationId, seen, input, now: LATER };
    expect(await editDeal(db, edit)).toEqual({ ok: true });
    expect(await getPartner(db, organizationId)).toMatchObject(input);
    expect((await log()).at(-1)).toMatchObject({ label: "Bole arena", reason: "5,000 ETB a month, paid until not set → 60,000 ETB a year, paid until 2027-12-22" });
    expect(await editDeal(db, edit)).toEqual({ ok: false, reason: "changed" });
    expect(await editDeal(db, { ...edit, organizationId: "6f1c9a52-4d7e-4b8a-9c3f-2a1b0c9d8e7f" })).toEqual({ ok: false, reason: "no-partner" });
  });

  it("pauses and resumes, logging each once", async () => {
    const { organizationId } = await add();
    expect(await setPartnerPaused(db, { adminId: ADMIN, organizationId, seen, paused: true, now: LATER })).toEqual({ ok: true });
    expect((await getPartner(db, organizationId))?.pausedAt).toEqual(LATER);
    const after = LATER.toISOString();
    expect(await setPartnerPaused(db, { adminId: ADMIN, organizationId, seen: after, paused: true, now: LATER })).toEqual({ ok: true });
    expect(await setPartnerPaused(db, { adminId: ADMIN, organizationId, seen: after, paused: false, now: LATER })).toEqual({ ok: true });
    expect((await log()).map((entry) => entry.action)).toEqual(["create_partner", "pause_partner", "resume_partner"]);
  });
});

it("lists partners who owe money first, the longest overdue at the top", async () => {
  await add("a@pitch.et", { name: "Paid up", paidUntil: "2027-06-01" });
  await add("b@pitch.et", { name: "Never paid" });
  await add("c@pitch.et", { name: "Overdue", paidUntil: "2026-12-01" });
  await add("d@pitch.et", { name: "Long overdue", paidUntil: "2026-10-01" });
  const page = await listPartners(db, { page: 1, today: TODAY });
  expect(page.items.map((partner) => partner.name)).toEqual(["Long overdue", "Overdue", "Never paid", "Paid up"]);
  expect(page.hasNextPage).toBe(false);
});
