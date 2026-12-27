import { describe, expect, it } from "vitest";
import { chapaAmountToSantim, isTxRef, judgeTransaction, newTxRef, santimToChapaAmount, isSettled, parseRefundNotice, refundOutcome, settledOutcome, settlePaidBooking } from "@/lib/payments/rules";

describe("tx_ref", () => {
  it("makes a meda- prefixed 32-hex reference that isTxRef accepts", () => {
    const ref = newTxRef(() => "3f2b8c1e-9d4a-4b6e-8f00-1234567890ab");
    expect(ref).toBe("meda-3f2b8c1e9d4a4b6e8f001234567890ab");
    expect(isTxRef(ref)).toBe(true);
    expect(isTxRef(newTxRef())).toBe(true);
  });
  it("refuses anything else", () => {
    for (const value of ["", "meda-", "meda-XYZ", "other-3f2b8c1e9d4a4b6e8f001234567890ab", null, 42]) {
      expect(isTxRef(value)).toBe(false);
    }
  });
});

describe("amounts", () => {
  it("formats santim for Chapa and reads Chapa's amounts back", () => {
    expect(santimToChapaAmount(15000)).toBe("150.00");
    expect(santimToChapaAmount(12345)).toBe("123.45");
    expect(santimToChapaAmount(5)).toBe("0.05");
    expect(chapaAmountToSantim(150)).toBe(15000);
    expect(chapaAmountToSantim("123.45")).toBe(12345);
    expect(chapaAmountToSantim("abc")).toBeNull();
    expect(chapaAmountToSantim(undefined)).toBeNull();
  });
  it("refuses to charge nothing", () => {
    expect(() => santimToChapaAmount(0)).toThrow(RangeError);
    expect(() => santimToChapaAmount(1.5)).toThrow(RangeError);
  });
});

describe("judgeTransaction", () => {
  const expected = { txRef: "meda-a", amountSantim: 15000 };
  const ok = { status: "success", txRef: "meda-a", amountSantim: 15000, currency: "ETB", reference: "AP1" } as const;

  it("is paid only when Chapa verified the full amount in ETB for this tx_ref", () => {
    expect(judgeTransaction(expected, ok)).toBe("paid");
    expect(judgeTransaction(expected, { ...ok, amountSantim: 16000 })).toBe("paid");
  });
  it("is failed for a different tx_ref, less money, another currency or a failure", () => {
    expect(judgeTransaction(expected, { ...ok, txRef: "meda-b" })).toBe("failed");
    expect(judgeTransaction(expected, { ...ok, amountSantim: 14999 })).toBe("failed");
    expect(judgeTransaction(expected, { ...ok, amountSantim: null })).toBe("failed");
    expect(judgeTransaction(expected, { ...ok, currency: "USD" })).toBe("failed");
    expect(judgeTransaction(expected, { ...ok, status: "failed" })).toBe("failed");
  });
  it("waits while Chapa still says pending", () => {
    expect(judgeTransaction(expected, { ...ok, status: "pending" })).toBe("pending");
  });
});

describe("settlePaidBooking", () => {
  const now = new Date("2026-12-18T10:00:00Z");
  const event = { capacity: 10, startsAt: new Date("2026-12-19T10:00:00Z"), cancelledAt: null, priceSantim: 15000 };
  const held = { status: "pending", holdExpiresAt: new Date(now.getTime() + 60_000), spots: 2 } as const;
  const expired = { ...held, holdExpiresAt: new Date(now.getTime() - 60_000) };
  const paid = { chargedSpots: 2, chargedSantim: 30000, alreadyPaid: false };

  it("confirms a booking still held", () => {
    expect(settlePaidBooking({ booking: held, event, ...paid, takenByOthers: 8, now })).toBe("confirm");
  });
  it("confirms a lapsed hold when its spots are still free", () => {
    expect(settlePaidBooking({ booking: expired, event, ...paid, takenByOthers: 8, now })).toBe("confirm");
    expect(settlePaidBooking({ booking: { ...expired, status: "cancelled" }, event, ...paid, takenByOthers: 0, now })).toBe("confirm");
  });
  it("owes the money back when an admin banned the host while the guest was paying", () => {
    expect(settlePaidBooking({ booking: held, event: { ...event, hostBanned: true }, ...paid, takenByOthers: 0, now })).toBe("refund_due");
    expect(settlePaidBooking({ booking: held, event: { ...event, hostBanned: false }, ...paid, takenByOthers: 0, now })).toBe("confirm");
  });
  it("owes the money back when guests reported the event while the guest was paying (issue #85)", () => {
    expect(settlePaidBooking({ booking: held, event: { ...event, salesPausedAt: now }, ...paid, takenByOthers: 0, now })).toBe("refund_due");
    expect(settlePaidBooking({ booking: held, event: { ...event, salesPausedAt: null }, ...paid, takenByOthers: 0, now })).toBe("confirm");
  });

  it("owes the money back when the event went to review while the guest was paying (issue #86)", () => {
    expect(settlePaidBooking({ booking: held, event: { ...event, reviewHeldAt: now }, ...paid, takenByOthers: 0, now })).toBe("refund_due");
    expect(settlePaidBooking({ booking: held, event: { ...event, reviewHeldAt: null }, ...paid, takenByOthers: 0, now })).toBe("confirm");
  });
  it("owes the money back when the spots went to someone else or the event started", () => {
    expect(settlePaidBooking({ booking: expired, event, ...paid, takenByOthers: 9, now })).toBe("refund_due");
    expect(settlePaidBooking({ booking: expired, event: { ...event, startsAt: now }, ...paid, takenByOthers: 0, now })).toBe("refund_due");
  });
  it("owes the money back when a hold that still looks live no longer fits", () => {
    // The hold lapsed while Chapa was verifying and another guest took the spots.
    expect(settlePaidBooking({ booking: held, event, ...paid, takenByOthers: 9, now })).toBe("refund_due");
  });
  it("owes the money back when the price went up after this checkout started", () => {
    expect(settlePaidBooking({ booking: held, event: { ...event, priceSantim: 20000 }, ...paid, takenByOthers: 0, now })).toBe("refund_due");
    expect(settlePaidBooking({ booking: held, event: { ...event, priceSantim: 10000 }, ...paid, takenByOthers: 0, now })).toBe("confirm");
  });
  it("owes the money back when the host cancelled the event", () => {
    expect(settlePaidBooking({ booking: held, event: { ...event, cancelledAt: now }, ...paid, takenByOthers: 0, now })).toBe("refund_due");
  });
  it("owes the money back when the booking changed size since this checkout", () => {
    expect(settlePaidBooking({ booking: { ...held, spots: 6 }, event, ...paid, takenByOthers: 0, now })).toBe("refund_due");
  });
  it("owes the money back when another payment already paid for the booking", () => {
    const confirmed = { status: "confirmed", holdExpiresAt: null, spots: 2 } as const;
    expect(settlePaidBooking({ booking: confirmed, event, ...paid, alreadyPaid: true, takenByOthers: 0, now })).toBe(
      "refund_due",
    );
  });
});

describe("refundOutcome", () => {
  it("is done only when Chapa says refunded, owed again when reversed, and waits otherwise", () => {
    expect(refundOutcome("refunded")).toBe("refunded");
    expect(refundOutcome("reversed")).toBe("reversed");
    expect(refundOutcome("initiated")).toBe("pending");
    expect(refundOutcome("processing")).toBe("pending");
    expect(refundOutcome(null)).toBe("pending");
  });
});

describe("parseRefundNotice", () => {
  it("accepts only known notices", () => {
    expect(parseRefundNotice("sent")).toBe("sent");
    expect(parseRefundNotice("owed-again")).toBe("owed-again");
    expect(parseRefundNotice("<script>")).toBeNull();
    expect(parseRefundNotice(["sent"])).toBeNull();
    expect(parseRefundNotice(undefined)).toBeNull();
  });
});

describe("settled payments", () => {
  it("treats every status but initialized and failed as settled, and reads refunds as money back", () => {
    expect(["initialized", "failed"].map((status) => isSettled(status as never))).toEqual([false, false]);
    expect(["paid", "refund_due", "refund_pending", "refunded"].map((status) => isSettled(status as never))).toEqual([true, true, true, true]);
    expect(settledOutcome("paid")).toBe("paid");
    expect(settledOutcome("refunded")).toBe("refund_due");
    expect(() => settledOutcome("failed")).toThrow("isn't settled");
  });
});
