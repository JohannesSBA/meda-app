// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { accountBans, events, groups, organizations, type NewEventRow } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import { EVENTS_BATCH } from "@/lib/events/cursor";
import { listHostedEvents, type HostedView } from "@/lib/events/queries";

const NOW = new Date("2026-12-18T09:00:00Z");
const days = (count: number) => new Date(NOW.getTime() + count * 86_400_000);

let db: Database;
let close: () => Promise<void>;

const run = (values: Partial<NewEventRow>): NewEventRow => ({
  title: "Entoto run",
  kind: "Group run",
  venue: "Entoto Park gate",
  area: "Gullele",
  latitude: 9.08,
  longitude: 38.76,
  startsAt: days(1),
  durationMinutes: 60,
  priceSantim: 0,
  capacity: 20,
  organizerId: "host",
  ...values,
});
const titles = async (view: HostedView) => (await listHostedEvents(db, { hostId: "host", view, now: NOW })).items.map((event) => event.title);

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  await addPeople(db, "host");
});
beforeEach(async () => {
  await db.delete(events);
  await db.delete(accountBans);
});
afterAll(() => close());

describe("listHostedEvents", () => {
  it("lists what's coming up soonest first, and what's over most recent first", async () => {
    await db.insert(events).values([
      run({ title: "Next week", startsAt: days(7) }),
      run({ title: "Tomorrow", startsAt: days(1) }),
      run({ title: "Yesterday", startsAt: days(-1) }),
      run({ title: "Last month", startsAt: days(-30) }),
      run({ title: "Someone else's", organizerId: "other" }),
    ]);
    expect(await titles("upcoming")).toEqual(["Tomorrow", "Next week"]);
    expect(await titles("past")).toEqual(["Yesterday", "Last month"]);
  });

  it("never shows members-only, cancelled, held, private, link-only or a partner's public events", async () => {
    const [group] = await db.insert(groups).values({ name: "Runners", kind: "club", createdBy: "host" }).returning();
    const [partner] = await db.insert(organizations).values({ name: "Bole pitch", dealAmountSantim: 100_000, dealPeriod: "month" }).returning();
    const hidden: Partial<NewEventRow>[] = [
      { groupId: group.id, membersOnly: true },
      { cancelledAt: NOW },
      { reviewHeldAt: NOW },
      { organizationId: partner.id, visibility: "private" },
      { organizationId: partner.id, visibility: "link" },
      { organizationId: partner.id, visibility: "public" },
    ];
    await db.insert(events).values(hidden.flatMap((values) => [run(values), run({ ...values, startsAt: days(-2) })]));
    expect(await titles("upcoming")).toEqual([]);
    expect(await titles("past")).toEqual([]);
  });

  it("shows nothing of a banned host", async () => {
    await db.insert(events).values(run({}));
    await db.insert(accountBans).values({ userId: "host", reason: "Fake events", bannedBy: "admin", bannedAt: NOW });
    expect(await titles("upcoming")).toEqual([]);
  });

  it.each(["upcoming", "past"] as const)("scrolls through %s events without skipping or repeating, even when many start together", async (view) => {
    const total = EVENTS_BATCH * 2 + 3;
    await db.insert(events).values(Array.from({ length: total }, (_, index) => run({ title: `Run ${index}`, startsAt: days((view === "past" ? -1 : 1) * (2 + (index % 2))) })));

    const seen: string[] = [];
    let after = null;
    for (let batch = 0; batch < 3; batch += 1) {
      const result = await listHostedEvents(db, { hostId: "host", view, after, now: NOW });
      seen.push(...result.items.map((event) => event.id));
      after = result.next;
    }
    expect(after).toBeNull();
    expect(seen).toHaveLength(total);
    expect(new Set(seen).size).toBe(total);
  });
});
