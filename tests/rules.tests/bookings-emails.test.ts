// @vitest-environment node
import { describe, expect, it } from "vitest";
import { bookingConfirmedEmail } from "@/lib/bookings/emails";

const event = { title: "Saturday 5-a-side", startsAt: new Date("2026-12-19T13:00:00Z"), venue: "Bole pitch", area: "Bole" };

describe("bookingConfirmedEmail", () => {
  it("names the event, the spots, the time in Addis Ababa and the link", () => {
    const email = bookingConfirmedEmail({ to: "t@example.com", name: "Tirunesh", event, spots: 2, totalSantim: 0, payment: "online", link: "https://meda.et/events/1" });

    expect(email.subject).toBe("You're booked: Saturday 5-a-side");
    expect(email.text).toContain("You have 2 spots.");
    expect(email.text).toContain("4:00 PM EAT");
    expect(email.text).toContain("Bole pitch, Bole");
    expect(email.text).toContain("https://meda.et/events/1");
    expect(email.text).not.toContain("Paid");
  });

  it("shows what was paid for a paid booking and copes with a blank name", () => {
    const email = bookingConfirmedEmail({ to: "t@example.com", name: " ", event, spots: 1, totalSantim: 15000, payment: "online", link: "https://meda.et/tickets/1" });

    expect(email.text).toContain("Hi there,");
    expect(email.text).toContain("You have 1 spot.");
    expect(email.text).toContain("Paid: ");
  });

  it("says what to pay the organizer when the money doesn't go through Meda (MED-35)", () => {
    const { text } = bookingConfirmedEmail({ to: "t@example.com", name: "Tirunesh", event, spots: 1, totalSantim: 15000, payment: "direct", link: "https://meda.et/tickets/1" });
    expect(text).toContain("To pay: 150 ETB");
    expect(text).toContain("You pay the organizer directly. Meda doesn't collect or refund it.");
    expect(text).not.toContain("Paid:");
  });
});
