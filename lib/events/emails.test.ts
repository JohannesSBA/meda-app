// @vitest-environment node
import { describe, expect, it } from "vitest";
import { eventCancelledEmail, eventChangedEmail, hostMessageEmail } from "@/lib/events/emails";

const event = { title: "Saturday 5-a-side", startsAt: new Date("2026-12-19T13:00:00Z"), venue: "Bole pitch", area: "Bole" };

describe("event emails", () => {
  it("tells guests the new time and place", () => {
    const email = eventChangedEmail({ to: "a@example.com", name: "Abebe", events: [event], link: "https://meda.et/events/1" });
    expect(email.subject).toBe("Changed: Saturday 5-a-side");
    expect(email.text).toContain("When: Sat, Dec 19, 4:00 PM EAT");
    expect(email.text).toContain("Where: Bole pitch, Bole");
  });
  it("tells guests about a cancellation, and a refund when they paid", () => {
    expect(eventCancelledEmail({ to: "a", name: "", events: [event], paid: true, link: "x" }).text).toContain("refunded");
    expect(eventCancelledEmail({ to: "a", name: "", events: [event], paid: false, link: "x" }).text).not.toContain("refunded");
  });
  it("lists every date of a series in one email (MED-54)", () => {
    const events = [event, { ...event, startsAt: new Date("2026-12-26T13:00:00Z") }] as const;
    expect(eventChangedEmail({ to: "a", name: "", events, link: "x" }).text).toContain("When: Sat, Dec 19, 4:00 PM EAT; Sat, Dec 26, 4:00 PM EAT");
    expect(eventCancelledEmail({ to: "a", name: "", events, paid: false, link: "x" }).text).toContain("(Sat, Dec 19, 4:00 PM EAT; Sat, Dec 26, 4:00 PM EAT). Your bookings are cancelled.");
  });
  it("passes the host's note on as written", () => {
    expect(hostMessageEmail({ to: "a", name: "Abebe", event, note: "Bring a dark shirt", link: "x" }).text).toContain("\nBring a dark shirt\n");
  });
});
