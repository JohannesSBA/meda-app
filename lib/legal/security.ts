import { DEVICE_LIMITS } from "@/lib/limits/rules";
import type { LegalDocument } from "@/lib/legal/types";

/** How Meda protects accounts, payments and tickets, and how to report a security problem. */
export const SECURITY: LegalDocument = {
  slug: "security",
  title: "Security",
  summary: "How Meda protects your account, your payments and your tickets, and how to tell us about a security problem.",
  sections: [
    {
      id: "accounts",
      heading: "Your account",
      status: "live",
      blocks: [
        {
          kind: "list",
          items: [
            "Passwords are stored only in a scrambled form that can't be turned back into the password.",
            "Meda refuses passwords that are easy to guess: common ones, and your own name or email. Admins and partner accounts need at least 12 characters. The check runs on Meda's own server.",
            "New accounts confirm their email with a code before they work. Password resets also need a code sent to your email.",
            "Too many wrong passwords or codes, and Meda makes you wait before trying again. A code works for 5 minutes and stops after three wrong tries.",
            "Someone guessing your password can't keep you out: a browser you signed in from before gets its own tries.",
            `Settings lists where you're signed in, and you can sign out any device there. An account works on up to ${DEVICE_LIMITS.regular} devices at once, or ${DEVICE_LIMITS.partner} for a partner's team. One more sign-in signs out the device used longest ago.`,
            "The owner of a partner account gives each person on the staff a role, which decides what they see and change, and can sign them out everywhere.",
            "Meda's admins need a second step to use the admin pages: a code from an app on their phone after the password. Owners of partner accounts can turn it on too, in Settings.",
            "Turning on the second step signs out your other devices, and a password reset doesn't turn it off. If you lose your phone, a backup code signs you in once. If you lose those too, write to us, and we check who you are before we turn it off.",
            "Changing your password signs you out of your other sessions. Deleting your account needs your password.",
            "Adding or changing the bank account you're paid into needs your password every time. Meda emails you when your bank account or password changes.",
            "After you change your bank account, Meda sends no money to the new one for 72 hours, so you have time to tell us if it wasn't you.",
            "Meda limits how fast one internet address can load events, searches and the map, so nobody can overload it for everyone else.",
            "Meda's pages can't be shown inside another website, which blocks a common trick for stealing clicks.",
          ],
        },
      ],
    },
    {
      id: "payments",
      heading: "Payments",
      status: "live",
      blocks: [
        {
          kind: "list",
          items: [
            "You pay on Chapa's page. Meda never sees your card, bank or mobile money details.",
            "Meda's keys for Chapa stay on Meda's servers and never reach your browser.",
            "A booking counts as paid only after Meda's server checks the payment with Chapa, so a faked \"payment done\" page can't confirm a booking.",
            "Each payment has its own unguessable reference, and the same payment can't be counted twice.",
          ],
        },
      ],
    },
    {
      id: "tickets",
      heading: "Tickets",
      status: "live",
      blocks: [
        {
          kind: "p",
          text: "Ticket QR codes are signed by Meda. A code that was edited or made up won't scan, and a ticket for a different event is refused. Signing doesn't stop copying: a copy of a valid code works until the ticket is first checked in, and after that every scan shows when it was checked in. Don't share your ticket.",
        },
      ],
    },
    {
      id: "access",
      heading: "Who can do what",
      status: "live",
      blocks: [
        {
          kind: "list",
          items: [
            "Only an event's host can edit it, cancel it, message its guests or check people in.",
            "Only a group's organizers can invite people, replace the invite link or schedule group events. Invite links are long random codes.",
            "Every action is checked on Meda's server, not only in your browser.",
          ],
        },
      ],
    },
    {
      id: "admin-safeguards",
      heading: "Admin safeguards",
      status: "live",
      blocks: [
        {
          kind: "p",
          text: "Admin tools are open only to a short list of Meda staff; everyone else gets a page that says it doesn't exist. Only database-authorized admins can change feature flags; users cannot grant themselves administrator access through their profile. Every admin action is recorded, admins can't ban or delete other admins, and deleting an account or an event needs its name typed first. Before refunds, payouts, paying a host at checkout, deleting an account or viewing Meda as someone, an admin types their password again unless they did in the last 15 minutes.",
        },
      ],
    },
    {
      id: "admin-viewing",
      heading: "Admins viewing Meda as you",
      status: "live",
      blocks: [
        {
          kind: "p",
          text: "To help with a support request, an admin can view Meda as you see it. A banner shows it on every screen, it ends by itself within an hour, and it is recorded. While it lasts, the admin can look but can't change anything: they can't pay, book, check guests in, change your events, groups or account, or delete anything. Meda's server refuses those.",
        },
      ],
    },
    {
      id: "monitoring",
      heading: "Watching for problems",
      status: "live",
      blocks: [
        {
          kind: "p",
          text: "Errors on Meda's servers are recorded and emailed to Meda's team straight away, with passwords, codes and keys removed. Work on fraud protection (host checks, payout holds and event reports) is described on the How Meda works page.",
        },
      ],
    },
    {
      id: "report",
      heading: "Report a security problem",
      status: "live",
      blocks: [
        {
          kind: "p",
          text: "If you find a security problem in Meda, please tell us through the Contact page before telling anyone else, and give us time to fix it. Don't access other people's accounts or data, and don't disrupt the service while testing.",
        },
      ],
    },
  ],
};
