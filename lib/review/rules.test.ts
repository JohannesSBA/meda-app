import { describe, expect, it } from "vitest";
import { DEFAULT_REVIEW_POLICY, editFlags, listingFlags, movedEvent, normalizeAccountName, readReviewPolicy, type ListingFacts } from "@/lib/review/rules";

const now = new Date("2026-12-19T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const policy = DEFAULT_REVIEW_POLICY;
const facts = (overrides: Partial<ListingFacts> = {}): ListingFacts => ({
  hostSince: new Date(now.getTime() - 30 * DAY),
  verified: false,
  recentPaidEvents: 1,
  sharedPayoutAccount: false,
  ...overrides,
});
const placed = {
  startsAt: new Date("2026-12-24T13:00:00Z"),
  durationMinutes: 90,
  venue: "Bole community pitch",
  area: "Bole",
  latitude: 8.99,
  longitude: 38.78,
  priceSantim: 20000,
};

describe("readReviewPolicy", () => {
  it("uses the defaults, reads the settings, and throws on a typo instead of switching a check off", () => {
    expect(readReviewPolicy({})).toEqual({ newAccountDays: 7, highPriceEtb: 1000, burstEvents: 3, burstHours: 24 });
    expect(readReviewPolicy({ MEDA_REVIEW_NEW_ACCOUNT_DAYS: "14", MEDA_REVIEW_HIGH_PRICE_ETB: "500", MEDA_REVIEW_BURST_EVENTS: "5", MEDA_REVIEW_BURST_HOURS: "6" })).toEqual({
      newAccountDays: 14,
      highPriceEtb: 500,
      burstEvents: 5,
      burstHours: 6,
    });
    expect(() => readReviewPolicy({ MEDA_REVIEW_HIGH_PRICE_ETB: "1,000" })).toThrow(/MEDA_REVIEW_HIGH_PRICE_ETB/);
    expect(() => readReviewPolicy({ MEDA_REVIEW_BURST_EVENTS: "1" })).toThrow(/MEDA_REVIEW_BURST_EVENTS/);
  });
});

describe("listingFlags", () => {
  it("never holds a free event", () => {
    expect(listingFlags({ priceSantim: 0, facts: facts({ hostSince: now, recentPaidEvents: 9, sharedPayoutAccount: true }), now, policy })).toEqual([]);
  });

  it("flags a high price from an account younger than a week, and only then", () => {
    const young = facts({ hostSince: new Date(now.getTime() - 6 * DAY) });
    expect(listingFlags({ priceSantim: 100_000, facts: young, now, policy })).toEqual(["new-account-high-price"]);
    expect(listingFlags({ priceSantim: 99_999, facts: young, now, policy })).toEqual([]);
    expect(listingFlags({ priceSantim: 100_000, facts: facts({ hostSince: new Date(now.getTime() - 7 * DAY) }), now, policy })).toEqual([]);
    // Meda has never seen the host: as new as it gets.
    expect(listingFlags({ priceSantim: 100_000, facts: facts({ hostSince: null }), now, policy })).toEqual(["new-account-high-price"]);
  });

  it("flags the third paid event in a day and a payout account that matches another's", () => {
    expect(listingFlags({ priceSantim: 100, facts: facts({ recentPaidEvents: 2 }), now, policy })).toEqual([]);
    expect(listingFlags({ priceSantim: 100, facts: facts({ recentPaidEvents: 3, sharedPayoutAccount: true }), now, policy })).toEqual(["many-paid-events", "shared-payout-account"]);
  });

  it("lets verified hosts skip every listing check", () => {
    expect(listingFlags({ priceSantim: 500_000, facts: facts({ verified: true, hostSince: now, recentPaidEvents: 9, sharedPayoutAccount: true }), now, policy })).toEqual([]);
  });
});

describe("editFlags", () => {
  it("flags a move in time or place once a guest has paid, for every host", () => {
    for (const change of [{ startsAt: new Date("2026-12-25T13:00:00Z") }, { durationMinutes: 120 }, { venue: "Meskel Square" }, { area: "Kazanchis" }, { latitude: 9.01 }, { longitude: 38.8 }]) {
      expect(movedEvent(placed, { ...placed, ...change })).toBe(true);
      expect(editFlags({ current: placed, next: { ...placed, ...change }, paidGuests: 1, listing: [] })).toEqual(["changed-after-sales"]);
      expect(editFlags({ current: placed, next: { ...placed, ...change }, paidGuests: 0, listing: [] })).toEqual([]);
    }
    expect(editFlags({ current: placed, next: placed, paidGuests: 5, listing: [] })).toEqual([]);
  });

  it("uses the listing flags only when the price went up", () => {
    expect(editFlags({ current: placed, next: { ...placed, priceSantim: 150_000 }, paidGuests: 0, listing: ["new-account-high-price"] })).toEqual(["new-account-high-price"]);
    expect(editFlags({ current: placed, next: { ...placed, priceSantim: 10_000 }, paidGuests: 0, listing: ["new-account-high-price"] })).toEqual([]);
  });
});

describe("normalizeAccountName", () => {
  it("ignores case, spacing and punctuation", () => {
    expect(normalizeAccountName("  ABEBE  Kebede-Tesfaye ")).toBe(normalizeAccountName("abebe kebede tesfaye"));
    expect(normalizeAccountName("Abebe Kebede")).not.toBe(normalizeAccountName("Abebe Kebede Tesfaye"));
  });
});
