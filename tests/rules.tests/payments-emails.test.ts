// @vitest-environment node
import { describe, expect, it } from "vitest";
import { paymentReceiptEmail } from "@/lib/payments/emails";

const event = { title: "Saturday 5-a-side", startsAt: new Date("2026-12-19T13:00:00Z"), venue: "Bole pitch", area: "Bole" };
const receipt = { to: "t@example.com", name: "Tirunesh", event, amountSantim: 30000, txRef: "meda-abc", link: "https://meda.et/tickets/1" };

describe("paymentReceiptEmail", () => {
  it("shows the guest, the event, the amount, the reference and the ticket", () => {
    const email = paymentReceiptEmail(receipt);
    expect(email.subject).toBe("Payment received: Saturday 5-a-side");
    for (const fact of ["Hi Tirunesh,", "When: Sat, Dec 19, 4:00 PM EAT", "Where: Bole pitch, Bole", "Paid: 300 ETB", "Reference: meda-abc", "Open your ticket: https://meda.et/tickets/1"]) {
      expect(email.text).toContain(fact);
    }
  });

  it("is still a receipt when the event is gone", () => {
    const email = paymentReceiptEmail({ ...receipt, event: null });
    expect(email.subject).toBe("Payment received: your event");
    expect(email.text).toContain("Paid: 300 ETB\nReference: meda-abc");
    expect(email.text).not.toContain("When:");
  });
});
