import { describe, expect, it } from "vitest";
import { decidePaidEvent, hostCaps, namesMatch, readHostCapPolicy, type SellingFacts } from "@/lib/hosts/selling";

const policy = { ticketCap: 50, salesCapEtb: 25_000, growth: 2 };

describe("readHostCapPolicy", () => {
  it("defaults to 50 tickets, 25,000 ETB and doubling, and reads overrides", () => {
    expect(readHostCapPolicy({})).toEqual(policy);
    expect(readHostCapPolicy({ MEDA_NEW_HOST_TICKET_CAP: "80", MEDA_NEW_HOST_SALES_CAP_ETB: "40000", MEDA_HOST_CAP_GROWTH: "3" })).toEqual({ ticketCap: 80, salesCapEtb: 40_000, growth: 3 });
  });
  it("throws on a typo instead of lifting every cap", () => {
    expect(() => readHostCapPolicy({ MEDA_NEW_HOST_TICKET_CAP: "fifty" })).toThrow(/MEDA_NEW_HOST_TICKET_CAP/);
    expect(() => readHostCapPolicy({ MEDA_HOST_CAP_GROWTH: "0" })).toThrow(/MEDA_HOST_CAP_GROWTH/);
  });
});

describe("hostCaps", () => {
  it("starts at the new-host cap and grows with each paid-out event", () => {
    expect(hostCaps({ paidOutEvents: 0, uncapped: false, policy })).toEqual({ tickets: 50, salesSantim: 2_500_000 });
    expect(hostCaps({ paidOutEvents: 2, uncapped: false, policy })).toEqual({ tickets: 200, salesSantim: 10_000_000 });
    expect(hostCaps({ paidOutEvents: 99, uncapped: false, policy })).toEqual({ tickets: 50 * 1024, salesSantim: 2_500_000 * 1024 });
  });
  it("has no cap for a host an admin lifted or approved for split payouts", () => {
    expect(hostCaps({ paidOutEvents: 0, uncapped: true, policy })).toBeNull();
  });
});

describe("namesMatch", () => {
  it("matches the host's words inside the bank's name, ignoring case, order and the grandfather's name", () => {
    expect(namesMatch("Abebe Kebede", "ABEBE KEBEDE TESFAYE")).toBe(true);
    expect(namesMatch("kebede  abebe", "Abebe Kebede")).toBe(true);
    expect(namesMatch("አበበ ከበደ", "አበበ ከበደ ተስፋዬ")).toBe(true);
  });
  it("refuses a different person, or a single word", () => {
    expect(namesMatch("Abebe Kebede", "Almaz Kebede")).toBe(false);
    expect(namesMatch("Abebe", "Abebe Kebede")).toBe(false);
  });
});

describe("decidePaidEvent", () => {
  const facts: SellingFacts = { hostName: "Abebe Kebede", acceptedHostTerms: true, payoutAccountName: "ABEBE KEBEDE TESFAYE", caps: { tickets: 50, salesSantim: 2_500_000 }, openSpots: 20, openSalesSantim: 1_000_000 };
  it("lets anyone publish a free event", () => {
    expect(decidePaidEvent({ capacity: 500, priceSantim: 0 }, { ...facts, payoutAccountName: null })).toEqual({ ok: true });
  });
  it("needs a payout account in the host's name before a paid event", () => {
    expect(decidePaidEvent({ capacity: 10, priceSantim: 10000 }, { ...facts, acceptedHostTerms: false })).toMatchObject({ ok: false, reason: "needs-host-terms" });
    expect(decidePaidEvent({ capacity: 10, priceSantim: 0 }, { ...facts, acceptedHostTerms: false })).toEqual({ ok: true });
    expect(decidePaidEvent({ capacity: 10, priceSantim: 10000 }, { ...facts, payoutAccountName: null })).toMatchObject({ ok: false, reason: "needs-payout-account" });
    expect(decidePaidEvent({ capacity: 10, priceSantim: 10000 }, { ...facts, payoutAccountName: "Almaz Bekele" })).toMatchObject({ ok: false, reason: "payout-name-mismatch" });
    expect(decidePaidEvent({ capacity: 10, priceSantim: 10000 }, { ...facts, hostName: null })).toMatchObject({ ok: false, reason: "payout-name-mismatch" });
  });
  it("counts the host's other open paid events against the cap", () => {
    expect(decidePaidEvent({ capacity: 30, priceSantim: 50000 }, facts)).toEqual({ ok: true });
    expect(decidePaidEvent({ capacity: 31, priceSantim: 100 }, facts)).toMatchObject({ ok: false, reason: "over-ticket-cap", openSpots: 20 });
    expect(decidePaidEvent({ capacity: 30, priceSantim: 50001 }, facts)).toMatchObject({ ok: false, reason: "over-sales-cap" });
  });
  it("lets an uncapped host sell any amount", () => {
    expect(decidePaidEvent({ capacity: 500, priceSantim: 10_000_000 }, { ...facts, caps: null })).toEqual({ ok: true });
  });
});
