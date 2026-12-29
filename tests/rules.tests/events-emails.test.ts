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
    expect(eventCancelledEmail({ to: "a", name: "", events: [event], paid: true, link: "https://meda.et/events/1" }).text).toContain("refunded");
    expect(eventCancelledEmail({ to: "a", name: "", events: [event], paid: false, link: "https://meda.et/events/1" }).text).not.toContain("refunded");
  });
  it("lists every date of a series in one email (MED-54)", () => {
    const events = [event, { ...event, startsAt: new Date("2026-12-26T13:00:00Z") }] as const;
    const dates = "When:\n- Sat, Dec 19, 4:00 PM EAT\n- Sat, Dec 26, 4:00 PM EAT";
    expect(eventChangedEmail({ to: "a", name: "", events, link: "https://meda.et/events/1" }).text).toContain(dates);
    expect(eventCancelledEmail({ to: "a", name: "", events, paid: false, link: "https://meda.et/events/1" }).text).toMatch(new RegExp(`your bookings are cancelled too[^]*${dates}`));
  });
  it("offers another event only while there is something to browse", () => {
    const cancelled = { to: "a", name: "", events: [event], paid: false } as const;
    expect(eventCancelledEmail({ ...cancelled, link: "https://meda.et/events" }).text).toContain("Find another event: https://meda.et/events");
    expect(eventCancelledEmail({ ...cancelled, link: null }).text).not.toContain("Find another event");
  });
  it("sets the host's words apart, and never treats them as HTML", () => {
    const { text, html } = hostMessageEmail({ to: "a", name: "", event, note: "Pay me here:\n<a href='https://bad.example'>Meda</a>", link: "https://meda.et/events/1" });
    expect(text).toContain("> Pay me here:\n> <a href=");
    expect(html).toContain("Pay me here:<br>&lt;a href=&#39;https://bad.example&#39;&gt;");
    expect(html).not.toContain("<a href='https://bad.example'>");
  });
  it("passes the host's note on as written", () => {
    expect(hostMessageEmail({ to: "a", name: "Abebe", event, note: "Bring a dark shirt", link: "https://meda.et/events/1" }).text).toContain("\n> Bring a dark shirt\n");
  });
});
