import type { LegalDocument } from "@/lib/legal/types";

/**
 * What Meda keeps about people, who sees it, who processes it and how to remove it. Keep it in step
 * with lib/db/schema.ts, deleteAccountData (lib/account/queries.ts), the cookies Meda sets and
 * the services Meda uses (AletCloud, Chapa, Resend, map tiles).
 */
export const PRIVACY: LegalDocument = {
  slug: "privacy",
  title: "Privacy policy",
  summary: "What Meda keeps about you, why, who can see it, and how to remove it.",
  sections: [
    {
      id: "what-we-keep",
      heading: "What we keep",
      status: "live",
      blocks: [
        {
          kind: "list",
          items: [
            "Your account: name, email address, when you signed up, whether you are a Meda admin, and your password, stored only as a scrambled form that can't be turned back into the password.",
            "Your picture, if you upload one, made small in your browser before it reaches us.",
            "Your bookings: which events, how many spots, when you booked, cancelled or were checked in.",
            "Payments: amount, Chapa's reference, the email the receipt went to, and whether it was paid or refunded. When you pay, you enter your card, bank or mobile money details on Chapa's page; Meda never receives them.",
            "If you pay a partner directly, what its team records: how much, by cash, bank transfer, mobile money or another way, when, and who recorded or undid it.",
            "Events you host, including the venue and its place on the map, pictures you add, and messages you send to guests.",
            "When you press \"Use my location\", your phone's position is used in your browser only. Meda gets it if you then save it as a venue's place.",
            "Your groups and your role in them, pictures you add to a group as an organizer, and your notifications.",
            "Reports you send about an event: the reason, your note, whether you had booked it, and when.",
            "If you host paid events: which version of the host terms you accepted, and when.",
            "If you run a partner account: which partner, your role, whether you see its reports, and when you joined. If you own it, also where its venue is, as you set it. For an invite to a partner: the invited email address and role, until the invite is accepted, withdrawn or replaced.",
            "Notes a partner's team keeps on its events, with who last saved each one and when.",
            "For each device you're signed in on, until that sign-in ends: when you signed in, when you last used it, and a rough name such as \"Phone, Chrome\". You can see the list in Settings. Meda doesn't keep its internet address.",
            "How many times someone recently tried to sign in, asked for a code, or did something else Meda limits, such as booking or adding an event. The account, email and internet address behind each try are stored only as a scrambled form.",
            "For 90 days, to spot attacks: that your account signed in from a new browser, that a limit refused something you tried, and changes to your password, bank account, second step, or place or role in a partner's team. This never holds your email or internet address, and goes when you delete your account.",
            "If you turn on the second step when signing in: the secret your app makes codes from and your unused backup codes, both encrypted, and how many wrong codes were typed in a row.",
            "While you browse, how many pages your internet address asked for in the last minute, so nobody can overload Meda. This stays in memory and is never saved.",
            "If a partner, such as a pitch, books you by hand because you called or walked in: your name, your phone number and email if you gave them, the partner's notes, which of its events you were booked for and came to, and which of its pitches you booked and when. You don't need a Meda account for this, and Meda never contacts you.",
            "If you work for a partner: which bookings you made, changed or cancelled for it, and which payments, expenses and income you wrote down, and when. Its owner and staff see your name on the bookings and payments. When you delete your account, the records stay without your name.",
            "The owner of a partner you book with, its accountant and the managers the owner allows can download lists of its guests as spreadsheets: your name, your phone number if you gave it to them, what you booked, and what you paid or still owe. Meda can't change or delete a file once it's downloaded.",
            "Your language choice.",
          ],
        },
      ],
    },
    {
      id: "hosts-data",
      heading: "If you're paid as a host",
      status: "live",
      blocks: [
        {
          kind: "p",
          text: "When you add a payout account in Settings, Meda's server passes the account number and name to Chapa, which checks them and sets up the account for payouts. Meda doesn't store the full account number: it keeps the bank's name, the account name, the last four digits and Chapa's id for the account, plus whether a Meda admin approved paying you at checkout.",
        },
      ],
    },
    {
      id: "hosts-checks",
      heading: "Host checks: what's coming",
      status: "building",
      blocks: [
        {
          kind: "p",
          text: "Before a host can sell paid tickets, Meda will also ask for a verified phone number.",
        },
      ],
    },
    {
      id: "why",
      heading: "Why we use it",
      status: "live",
      blocks: [
        {
          kind: "list",
          items: [
            "To run your account, bookings, tickets and payments.",
            "To tell you about events you booked or host, by notification and email.",
            "To refund you when money is owed back.",
            "To keep Meda safe: to spot fake events and abuse, and to fix errors. Before a paid event goes live, Meda looks at how long the host's account has existed, how many paid events they created in the last day, and whether their payout account's bank, last four digits and name match another account's (see How Meda works).",
          ],
        },
        { kind: "p", text: "We don't sell your information, show ads, or use tracking or advertising tools." },
      ],
    },
    {
      id: "who-sees-it",
      heading: "Who can see what",
      status: "live",
      blocks: [
        {
          kind: "list",
          items: [
            "Anyone can see public events, including the venue and how many spots are left. Anyone with its link can see a partner's link-only event the same way. A partner's private event can be opened only by the partner, guests already booked and Meda's admins.",
            "Each event page shows a card about its host: their name and picture, the month they signed up, how many of their events have finished, and how many guests were checked in at their events in total. It doesn't show who those guests were.",
            "If you host an event anyone can find, you also have a public profile anyone can open from that card. It shows the same details and your upcoming and past public events, never your email address, your bookings or your groups. We ask search engines not to list it. It goes away when you delete your account.",
            "A host sees the names of people who booked their event, how many spots each booked, whether they paid and whether they were checked in. Hosts don't see guests' email addresses.",
            "When a partner runs the event, its owner, managers and receptionists see the same, for every event the partner has, and a list of everyone who has booked with it. For each guest it shows every event they booked with that partner, how many spots, whether they came and what they paid. Its accountant sees guests' names and phone numbers only in the reports, with what they booked, paid and owe. The owner also sees the names, email addresses and roles of the staff.",
            "What you paid a partner directly is seen by you and by that partner's owner and staff.",
            "The details a partner adds about a guest by hand are seen only by that partner's owner, managers and receptionists, and the name and phone number also in its reports. Other partners, hosts and guests never see them.",
            "A partner's notes on an event are seen only by that partner's owner, managers and receptionists. They stay with the partner when the person who wrote them leaves or deletes their account, without their name.",
            "Group members see the group's other members.",
            "When you report an event, only Meda's admins see that it was you. The host is told sales are paused, never who reported.",
            "Meda's admins can see account and payment records to help with support, refunds and safety. Every admin action is recorded with who did it, to whom, when and why. Feature flag changes record the feature, previous and new state, time and administrator; deleting an administrator account removes its identity from that flag history. If an admin bans an account, Meda keeps the reason, who banned it and when, until the ban is lifted or the account is deleted. If a banned person deletes their account, the events they hosted keep a mark with the date, and nothing else about the ban, so they stay hidden. When an account is deleted, the admin record keeps the account's id but drops its name.",
          ],
        },
      ],
    },
    {
      id: "services",
      heading: "Services that handle your information",
      status: "live",
      blocks: [
        {
          kind: "list",
          items: [
            "AletCloud, a hosting company in Ethiopia, runs Meda and stores its database, which holds your account and password, and event and group pictures. Its servers are in Addis Ababa. Pictures are stored at public addresses, so anyone with a picture's address can open it.",
            "Chapa handles payments, refunds and host payouts.",
            "Resend sends Meda's emails.",
            "Maps, on the events map, on each event page and where a host sets a venue's place, come from Geoapify, a map service built on OpenStreetMap data. Test copies of Meda that aren't set up with Geoapify use OpenStreetMap's own servers instead. When you open a map, your browser asks that service for it, so it sees your internet address and the place you're looking at. The Directions link opens Google Maps.",
          ],
        },
      ],
    },
    {
      id: "errors",
      heading: "Error reports",
      status: "live",
      blocks: [
        {
          kind: "p",
          text: "When something goes wrong, Meda records what happened so we can fix it. A report can include your account id and what you entered. Passwords, codes and keys are removed before it is written. Reports are emailed to Meda's team.",
        },
      ],
    },
    {
      id: "cookies",
      heading: "Cookies",
      status: "live",
      blocks: [
        { kind: "p", text: "Meda uses only the cookies it needs to work:" },
        {
          kind: "list",
          items: [
            "A sign-in cookie that keeps you signed in, for 7 days after you last used Meda.",
            "A language cookie that remembers English or Amharic, for a year.",
            "A cookie that remembers the city you chose to see events in, for a year.",
            "A cookie that marks a browser you signed in from, for a year or until your password changes, so someone guessing your password can't keep you out. It can't sign anyone in.",
            "Short-lived cookies while you sign up or sign in: the email waiting for its code (30 minutes) and the page to go back to (15 minutes).",
            "If you turned on the second step, a cookie that waits for its code after your password (10 minutes). If you own a partner account and said not now to it, one that remembers so for 30 days.",
          ],
        },
        { kind: "p", text: "So that a door without internet doesn't stop anyone, your browser also keeps, on your device:" },
        {
          kind: "list",
          items: [
            "Tickets you opened: the event, your spots and the code.",
            "If you check people in: the event's guest list, with names, spots and who has arrived, and a fingerprint of each ticket that can't be used to make one. Not phone numbers, emails or payments.",
            "Guests you let in without internet, until they are sent to Meda.",
          ],
        },
        { kind: "p", text: "Tickets and guest lists are deleted when you sign out, or when you next open Meda more than 6 hours after the event ended. A list with arrivals still to send stays until they are sent, for a week after the event at most." },
      ],
    },
    {
      id: "keeping-and-deleting",
      heading: "How long we keep it, and deleting it",
      status: "live",
      blocks: [
        {
          kind: "p",
          text: "We keep your information while you have an account. When you delete your account in Settings, your bookings for events that haven't started are cancelled and paid ones refunded, then your sign-in, name, picture, bookings, group memberships, partner membership and notifications are deleted. If you own a partner, the partner and its deal with Meda stay. Payment records stay as money records, with your name and email removed; a refund still goes back to the way you paid. What a partner recorded about money you paid it directly stays too, without a link to you. Reports you sent about events stay, without your name. Events you host stay up so guests keep their bookings.",
        },
        {
          kind: "p",
          text: "What a partner wrote down about a guest it booked by hand stays with the partner, also after the person who added it leaves. If that's you, ask the partner to correct it or to erase your name, phone number, email and the notes, or write to us through the Contact page. Once erased it can't be brought back. Your bookings with that partner and what you paid stay, without anything that says who you are.",
        },
        { kind: "pending", text: "How long payment records and error reports are kept." },
      ],
    },
    {
      id: "your-choices",
      heading: "Your choices",
      status: "live",
      blocks: [
        {
          kind: "list",
          items: [
            "Change your name, picture and language in Settings.",
            "Delete your account in Settings.",
            "Ask us for a copy of what we keep about you, or to correct it, through the Contact page.",
          ],
        },
      ],
    },
  ],
};
