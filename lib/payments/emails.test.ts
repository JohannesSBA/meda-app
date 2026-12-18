// @vitest-environment node
import { describe, expect, it } from "vitest";
import { paymentReceiptEmail } from "@/lib/payments/emails";

describe("paymentReceiptEmail", () => {
  it("shows the amount, the event, the reference and the link", () => {
    const email = paymentReceiptEmail({ to: "t@example.com", name: "Tirunesh", eventTitle: "Saturday 5-a-side", amountSantim: 30000, txRef: "meda-abc", link: "https://meda.et/events/1" });
    expect(email.subject).toBe("Payment received: Saturday 5-a-side");
    expect(email.text).toContain("We received 300 ETB for Saturday 5-a-side.");
    expect(email.text).toContain("Reference: meda-abc");
    expect(email.text).toContain("https://meda.et/events/1");
  });
});
