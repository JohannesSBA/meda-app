// @vitest-environment node
import { describe, expect, it } from "vitest";
import { AddressCounts } from "@/lib/limits/public";
import { PUBLIC_LIMITS } from "@/lib/limits/rules";

const NOW = Date.parse("2027-01-15T09:00:00Z");

describe("AddressCounts", () => {
  it("starts afresh after a minute", () => {
    const counts = new AddressCounts();
    for (let index = 0; index < PUBLIC_LIMITS.mapArea; index += 1) counts.count("mapArea", "10.0.0.1", NOW);
    expect(counts.count("mapArea", "10.0.0.1", NOW + 59_000)).toEqual({ ok: false, newRefusals: 1, waitMinutes: 1 });
    expect(counts.count("mapArea", "10.0.0.1", NOW + 60_000)).toEqual({ ok: true });
  });

  it("has a burst of refusals recorded in a few goes, at least half of it", () => {
    const counts = new AddressCounts();
    const recorded: number[] = [];
    for (let index = 0; index < PUBLIC_LIMITS.browse + 10_000; index += 1) {
      const answer = counts.count("browse", "10.0.0.1", NOW);
      if (!answer.ok && answer.newRefusals > 0) recorded.push(answer.newRefusals);
    }
    expect(recorded.slice(0, 5)).toEqual([1, 1, 2, 4, 8]);
    expect(recorded).toHaveLength(14);
    expect(recorded.reduce((sum, times) => sum + times)).toBe(8192);
  });

  it("keeps a set number of addresses, dropping the ended and then the oldest", () => {
    const counts = new AddressCounts(100);
    for (let index = 0; index < 5000; index += 1) counts.count("browse", `10.0.${index >> 8}.${index & 255}`, NOW + index);
    expect(counts.size).toBe(100);
    counts.count("browse", "later", NOW + 10 * 60_000);
    expect(counts.size).toBe(1);
  });

  it("counts one IPv6 network together, however its addresses are written", () => {
    const counts = new AddressCounts();
    for (const address of ["2001:db8::1", "2001:0db8:0:0:9::2", "2001:db8:0:0:ffff:1:2:3"]) counts.count("browse", address, NOW);
    expect(counts.size).toBe(1);
    counts.count("browse", "2001:db8:0:1::1", NOW);
    counts.count("browse", "::ffff:10.0.0.1", NOW);
    expect(counts.size).toBe(3);
  });
});
