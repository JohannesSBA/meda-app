import { appUrl } from "@/lib/app-url";
import { accountChangeEmail, buildCodeEmail } from "@/lib/auth/emails";
import { bookingConfirmedEmail } from "@/lib/bookings/emails";
import type { EmailMessage } from "@/lib/email/send-email";
import { eventCancelledEmail, eventChangedEmail, hostMessageEmail } from "@/lib/events/emails";
import { inviteEmail } from "@/lib/organizations/emails";
import { paymentReceiptEmail } from "@/lib/payments/emails";

const to = "sample@example.com";
const name = "Tirunesh";

const FOOTBALL = { title: "Saturday 5-a-side", startsAt: new Date("2027-01-16T13:00:00Z"), venue: "Bole pitch", area: "Bole" };
/** Names people can really type: Amharic, long, and with characters HTML treats as its own. */
const AMHARIC = { title: "የቅዳሜ እግር ኳስ", startsAt: new Date("2027-01-16T13:00:00Z"), venue: "ቦሌ ሜዳ", area: "ቦሌ" };
const LONG = { ...FOOTBALL, title: "Women's & girls' <open> evening run around Entoto Park with coffee, stretching and a talk about training at altitude" };

const EVERY_WEEK = [FOOTBALL, ...[23, 30].map((day) => ({ ...FOOTBALL, startsAt: new Date(`2027-01-${day}T13:00:00Z`) }))] as const;

/**
 * Every email the app sends, with made-up data, for `npm run emails:preview`. Keyed by the function
 * that builds it, one entry per version; `samples.test.ts` fails when a builder has no sample.
 */
export function emailSamples(): Record<string, Record<string, EmailMessage>> {
  const ticket = appUrl("/tickets/sample");
  const event = appUrl("/events/sample");
  const booking = { to, name, event: FOOTBALL, spots: 2, totalSantim: 30_000, payment: "online", link: ticket } as const;
  const receipt = { to, name, event: FOOTBALL, amountSantim: 30_000, txRef: "meda-sample-1", link: ticket };
  const change = { to, resetLink: appUrl("/auth/forgot-password"), contactLink: appUrl("/contact") };
  const invite = { to, organizationName: "Bole Arena", link: appUrl("/partner-invite/sample") };

  return {
    buildCodeEmail: {
      "sign-up": buildCodeEmail({ email: to, code: "482913", purpose: "email-verification" }),
      "password-reset": buildCodeEmail({ email: to, code: "105736", purpose: "forget-password" }),
    },
    accountChangeEmail: {
      password: accountChangeEmail({ ...change, change: "password" }),
      "second-step-on": accountChangeEmail({ ...change, change: "second-step-on" }),
      "second-step-off": accountChangeEmail({ ...change, change: "second-step-off" }),
      "bank-added": accountChangeEmail({ ...change, change: "bank-added" }),
      "bank-replaced": accountChangeEmail({ ...change, change: "bank-replaced" }),
    },
    bookingConfirmedEmail: {
      free: bookingConfirmedEmail({ ...booking, spots: 1, totalSantim: 0 }),
      paid: bookingConfirmedEmail(booking),
      "pay-the-organizer": bookingConfirmedEmail({ ...booking, payment: "direct" }),
      "amharic-title-no-name": bookingConfirmedEmail({ ...booking, name: "", event: AMHARIC }),
      "long-title": bookingConfirmedEmail({ ...booking, event: LONG }),
    },
    paymentReceiptEmail: {
      paid: paymentReceiptEmail(receipt),
      "event-deleted": paymentReceiptEmail({ ...receipt, event: null, link: appUrl("/") }),
    },
    eventChangedEmail: {
      "one-date": eventChangedEmail({ to, name, events: [FOOTBALL], link: event }),
      "several-dates": eventChangedEmail({ to, name, events: EVERY_WEEK, link: event }),
    },
    eventCancelledEmail: {
      paid: eventCancelledEmail({ to, name, events: [FOOTBALL], paid: true, link: appUrl("/events") }),
      "several-dates-nothing-to-browse": eventCancelledEmail({ to, name, events: EVERY_WEEK, paid: false, link: null }),
    },
    hostMessageEmail: {
      note: hostMessageEmail({ to, name, event: FOOTBALL, note: "We moved to the far pitch.\nBring water & a dark shirt. <3", link: event }),
    },
    inviteEmail: {
      owner: inviteEmail({ ...invite, role: "owner" }),
      staff: inviteEmail({ ...invite, role: "receptionist" }),
    },
  };
}
