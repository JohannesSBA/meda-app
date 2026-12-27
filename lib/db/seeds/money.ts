import { inArray } from "drizzle-orm";
import { moneyEntries, organizations } from "@/lib/db/schema";
import { partnerId, spaceId, type SpaceKey } from "@/lib/db/seeds/partners";
import { PEOPLE } from "@/lib/db/seeds/people";
import { daysFrom, isSeeded, seedId, type SeedArea } from "@/lib/db/seeds/shared";
import type { MoneyEntryInput } from "@/lib/money/rules";
import { addisAbabaDate } from "@/lib/time";

type SeedMoney = Omit<MoneyEntryInput, "day" | "spaceId" | "note"> & { daysAgo: number; space?: SpaceKey; note?: string; removed?: true };

/** What Bole Sports Arena spent and earned outside its bookings (MED-62): each category, this month and before. */
const ENTRIES: readonly SeedMoney[] = [
  { kind: "expense", category: "cleaning", amountSantim: 60_000, method: "cash", daysAgo: 0 },
  { kind: "expense", category: "maintenance", amountSantim: 350_000, method: "bank_transfer", daysAgo: 0, space: "near", note: "New goal nets" },
  { kind: "income", category: "equipment_rental", amountSantim: 45_000, method: "cash", daysAgo: 0, note: "Bibs and balls" },
  { kind: "expense", category: "water", amountSantim: 80_000, method: "mobile_money", daysAgo: 3 },
  { kind: "expense", category: "electricity", amountSantim: 420_000, method: "mobile_money", daysAgo: 8 },
  { kind: "income", category: "tournaments", amountSantim: 900_000, method: "bank_transfer", daysAgo: 12, space: "far", note: "Office cup entry fees" },
  { kind: "expense", category: "equipment", amountSantim: 150_000, method: "cash", daysAgo: 15 },
  { kind: "expense", category: "marketing", amountSantim: 100_000, method: "other", daysAgo: 20 },
  { kind: "income", category: "football_events", amountSantim: 250_000, method: "cash", daysAgo: 24 },
  { kind: "expense", category: "salaries", amountSantim: 1_800_000, method: "bank_transfer", daysAgo: 28 },
  { kind: "income", category: "other", amountSantim: 70_000, method: "cash", daysAgo: 33, note: "Drinks fridge" },
  // A slip: ten times too much, taken back.
  { kind: "expense", category: "other", amountSantim: 5_000_000, method: "cash", daysAgo: 1, removed: true },
];

export const money: SeedArea = {
  name: "money",
  async clear(db) {
    // All of a seeded partner's, with those someone added while testing.
    await db.delete(moneyEntries).where(inArray(moneyEntries.organizationId, db.select({ id: organizations.id }).from(organizations).where(isSeeded(organizations.id))));
  },
  async fill(db, now) {
    await db.insert(moneyEntries).values(
      ENTRIES.map(({ daysAgo, space, note, removed, ...entry }, index) => ({
        ...entry,
        id: seedId(`money:${index}`),
        organizationId: partnerId("arena"),
        spaceId: space ? spaceId(space) : null,
        note: note ?? null,
        day: addisAbabaDate(daysFrom(now, -daysAgo)),
        recordedBy: PEOPLE.tigist.id,
        createdAt: daysFrom(now, -daysAgo),
        ...(removed ? { removedAt: now, removedBy: PEOPLE.tigist.id } : {}),
      })),
    );
  },
};
