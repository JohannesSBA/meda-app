import type { LegalDocument } from "@/lib/legal/types";
import { LIMITS, MAX_UNPAID_HOLDS } from "@/lib/limits/rules";

/**
 * Every rule Meda runs on, in one place: what happens when you book, pay, cancel, host, run a
 * group or delete your account, and what admins can do. Sections marked `building` are decided but
 * not live yet; `pending` blocks are open decisions. Update this page in the same PR as the feature.
 */
export const HOW_MEDA_WORKS: LegalDocument = {
  slug: "how-meda-works",
  title: "How Meda works",
  summary:
    "The rules behind booking, paying, refunds, hosting, groups, account deletion and admin tools. Some parts are still being built; they are marked.",
  sections: [
    { id: "feature-availability", heading: "Feature availability", status: "live", blocks: [
      { kind: "p", text: "Meda is opening in steps. Until the public side is turned on, only partners, the people they invite, and Meda's admins can use it fully:" },
      {
        kind: "list",
        items: [
          "Search, the map, event pages and hosts' profiles are hidden, whatever a host chose for their event. Guests who already booked can still open, pay for or cancel what they booked.",
          "You need an invite from a partner or Meda to create an account. If you already have one, you can sign in.",
          "Only partners can add events.",
        ],
      },
      { kind: "p", text: "The rest of this page describes Meda with its public side on." },
      { kind: "p", text: "Meda admins can pause new online payments and payout-account setup. Free bookings continue. Existing payments are still checked and money owed back can still be refunded while new payments are paused." },
    ] },
    {
      id: "accounts",
      heading: "Accounts",
      status: "live",
      blocks: [
        { kind: "p", text: "You can browse and search events without an account. You need one to book, host an event or join a group." },
        {
          kind: "list",
          items: [
            "You sign up with your name, email and a password. We email you a code to confirm the address before the account works.",
            "If you forget your password, we email you a code to set a new one.",
            "You can change your name, picture, password and language in Settings.",
            "Your name is shown to other people on events you host and to hosts of events you book. Your email is not shown to other people.",
          ],
        },
      ],
    },
    {
      id: "events",
      heading: "Hosting events",
      status: "live",
      blocks: [
        { kind: "p", text: "Anyone with an account can create an event: football and other sports, run clubs, wellness sessions, classes and more." },
        {
          kind: "list",
          items: [
            "An event has a type, a start time and length, a venue on the map, a number of spots and a price. A price of 0 makes it free.",
            "Times are shown in East Africa Time (UTC+3).",
            "Public events appear in search and on the map. A group can make an event members-only: it is left out of search and the map, and only the group's members can book it. Anyone who has its link can still open its page. Partners can also hide events (see “The partner workspace”).",
            "When a host changes an event's time or place, everyone booked gets a notification and an email.",
            "Hosts can send a short message (up to 500 characters) to everyone booked. Guests get it by email and as a notification, and it shows on the event page under “From the host” for the host and everyone booked.",
            "When a host cancels an event, everyone booked is told by notification and email, and everyone who paid is owed a full refund.",
            "Hosts check guests in at the door by scanning the QR code on their ticket with any phone's camera, or by typing the code. The camera picture stays on the host's phone; only the code is sent to Meda.",
            "Checking in also works without internet, on a device that opened the check-in screen for the event while it had some. It decides from the guest list it saved and sends the arrivals, with the time each guest came, once it's back online. It can't see what other devices do meanwhile, so a ticket used at two of them is listed for the host afterwards. A ticket that isn't on the saved list can't be confirmed there, and the host decides whether to let the guest in.",
            "A ticket you opened once with internet also opens without, on the same device.",
            "Every event page has a card about its host, so you can judge them before you book or pay: their name and picture, how long they've been on Meda, how many of their events have finished, and how many guests were checked in at them. Guests a partner added by hand aren't in that number. A host with no finished events is marked as new. If the event belongs to a group, the card names it with its verified badge, and the group's members get a link to it.",
            "The card opens the host's public profile: the same record, with their upcoming and past public events. Only people who host an event anyone can find have one. Members-only, private and link-only events never show there, and neither do a partner's.",
            "Hosts can add up to 6 pictures to an event and pick one as the cover. Anyone who can open the event's page can see them, and the cover shows in lists. A picture is made smaller in the host's browser before it uploads. Removing a picture deletes it.",
          ],
        },
        {
          kind: "pending",
          text: "What happens to the events someone hosts when they delete their account. Today the events stay up, so guests keep their bookings.",
        },
      ],
    },
    {
      id: "booking",
      heading: "Booking spots",
      status: "live",
      blocks: [
        {
          kind: "list",
          items: [
            "You can book up to 6 spots at a time, as long as the event has room and hasn't started.",
            "A free booking is confirmed straight away.",
            "A paid booking holds your spots for 15 minutes while you pay, with a countdown on the event page. If you don't finish paying in time, the spots go back on sale and you get a notification; you can book again if spots are left.",
            "Two people can never take the last spot: each booking checks and takes its spots in one step.",
            "Each confirmed booking has a ticket with a QR code. The code is signed by Meda, so an edited or made-up code won't scan. A copy of your code works until the ticket is first checked in, so don't share it.",
            "You can cancel a booking any time before the event starts, unless the host has already checked you in.",
          ],
        },
      ],
    },
    {
      id: "payments",
      heading: "Paying",
      status: "live",
      blocks: [
        {
          kind: "list",
          items: [
            "Payments go through Chapa, in Ethiopian birr. Meda never sees your card, bank or mobile money details.",
            "Your booking counts as paid only after Meda checks the payment with Chapa. Coming back to Meda's page alone doesn't confirm it.",
            "Chapa may add its own processing fee. That fee is Chapa's, not Meda's.",
            "Some partners take payment themselves, in cash, by bank transfer or by mobile money. The event page says so before you book. Your booking is confirmed straight away and you pay the partner. Meda never holds this money, takes no fee from it and can't refund it, and the buyer guarantee doesn't cover it.",
          ],
        },
        {
          kind: "p",
          text: "If Chapa takes your money but Meda can't give you the spots (your hold ran out and the event filled up, the event started, or it was cancelled), you are owed the money back. You are never charged for spots you didn't get.",
        },
      ],
    },
    {
      id: "refunds",
      heading: "Refunds",
      status: "live",
      blocks: [
        { kind: "p", text: "You get a full refund of what you paid Meda when:" },
        {
          kind: "list",
          items: [
            "you cancel a paid booking before the event starts, or delete your account before it starts;",
            "the host cancels the event, or Meda removes it;",
            "your payment arrived but your spots couldn't be confirmed (see Paying);",
            "Meda finds the event didn't happen or wasn't as described, after a report (see the Buyer guarantee).",
          ],
        },
        {
          kind: "p",
          text: "Meda's team is alerted about every refund owed and sends it back through Chapa to the way you paid. Meda admins send Chapa refunds in one step from an admin page, which records who refunded what and when.",
        },
        { kind: "pending", text: "How long a refund takes to reach you. It depends on Chapa and your bank or wallet." },
      ],
    },
    {
      id: "host-payouts",
      heading: "Getting paid as a host",
      status: "live",
      blocks: [
        {
          kind: "list",
          items: [
            "Hosts of paid events add a bank or mobile money account in Settings, with their password. Chapa checks the account. Meda keeps only the bank's name, the account name and the last four digits.",
            "Meda takes a fee from each paid booking. Hosts see what guests paid, Meda's fee, their share and any money owed back to guests, per event.",
            "Hosts Meda has approved are paid their share at checkout, through Chapa. For other hosts, Meda holds the money.",
            "When a host changes their account, Meda emails them and sends nothing to the new one for 72 hours. Until Meda approves the new account, what guests pay stays with Meda.",
            "If a refund is owed on a payment that already went to a host, Meda refunds the guest from its own balance.",
          ],
        },
        { kind: "pending", text: "Meda's fee. It is set to 5% for now and may change before launch." },
      ],
    },
    {
      id: "held-payouts",
      heading: "Getting paid as a host: what's coming",
      status: "building",
      blocks: [
        {
          kind: "list",
          items: [
            "Money Meda holds for a host will be paid out through Chapa after the event. If the event is cancelled, the money goes back to the guests instead.",
            "Tickets scanned at the door are the proof an event happened. When few of its paid tickets were scanned, a guest who booked reported it, or its host has been banned, a Meda admin checks the event before anything is paid out, and can stop the payout so the guests are refunded.",
            "A host's event page (Manage) shows when the money Meda holds for them is due, and whether it's being checked.",
          ],
        },
        {
          kind: "p",
          text: "Held money is due 72 hours after the event ends, if at least 30% of its paid spots were scanned at the door, no guest who booked has an open report on the event, and it isn't waiting for a check (see \u201cChecks before a paid event goes live\u201d). Otherwise an admin checks first.",
        },
      ],
    },
    {
      id: "selling",
      heading: "Selling paid tickets",
      status: "live",
      blocks: [
        {
          kind: "list",
          items: [
            "Free events are open to everyone. To sell paid tickets, a host first accepts the host terms in Settings (see Terms) and adds a payout account whose account name matches their name on Meda.",
            "Hosts Meda hasn't approved yet can have up to 50 paid spots and 25,000 ETB of tickets on sale at once, across all their paid events. The limit doubles after each paid event whose money was paid out.",
            "Meda admins can lift the limit for a host, and approve a host to be paid at checkout. Both are recorded in the admin log.",
          ],
        },
      ],
    },
    {
      id: "reporting",
      heading: "Reporting an event",
      status: "live",
      blocks: [
        {
          kind: "list",
          items: [
            "Anyone signed in, except the host, can report an event from its page: they pick what's wrong and can add a note. Each person can report an event once, and send up to 5 reports a day.",
            "When 3 different guests holding a confirmed booking report an event, Meda pauses it: nobody can book or pay, a payment that finishes after that is owed back, and Meda holds the host's payout for an admin to check. Reports from people who didn't book are still read by admins but don't pause the event.",
            "Any open report from a guest who booked, even one, makes a Meda admin check the event before Meda pays out the money it holds for the host.",
            "The host is told that sales are paused, and when they reopen, but never who reported.",
            "Admins see every open report with the reporter's name, whether they booked, the reason and the note. They can dismiss the reports, which reopens sales, or remove the event, which works like the host cancelling it and owes every paid guest a refund.",
            "Hosts who are paid at checkout get their share straight away, so a pause can't hold money that was already sent to them.",
          ],
        },
      ],
    },
    {
      id: "review",
      heading: "Checks before a paid event goes live",
      status: "live",
      blocks: [
        { kind: "p", text: "Some paid events wait for a Meda admin to check them before anyone can book. Meda holds an event when:" },
        {
          kind: "list",
          items: [
            "the host's account is less than 7 days old and a ticket costs 1,000 ETB or more;",
            "it is the host's third paid event or more created within 24 hours;",
            "the host's payout account has the same bank, last four digits and account name as another account's;",
            "the date, time or place changes after a guest has paid. Everyone holding spots is told about the change, as with any change of time or place.",
          ],
        },
        {
          kind: "list",
          items: [
            "Hosts Meda has approved to be paid at checkout skip the first three checks. A change after guests paid is checked for every host.",
            "While an event waits, it isn't in search, on the map or on the home page, and nobody can book or pay. A payment that finishes after the hold started is owed back. Guests who already paid keep their booking and can cancel it as usual.",
            "The host is told when their event is held and when it goes live. Admins see why it was held and either let it go live or remove it, which works like the host cancelling it and owes every paid guest a refund. Both are recorded in the admin log.",
            "If an event is still waiting when it ends, Meda holds the host's payout for an admin.",
          ],
        },
      ],
    },
    {
      id: "safety",
      heading: "Protection from fake events",
      status: "building",
      blocks: [
        { kind: "p", text: "To keep buyers safe from fake hosts, we are adding:" },
        {
          kind: "list",
          items: [
            "A verified phone number before a host can sell paid tickets.",
          ],
        },
      ],
    },
    {
      id: "limits",
      heading: "Limits on how often",
      status: "live",
      blocks: [
        { kind: "p", text: "To stop spam and people blocking spots they won't buy, Meda limits how often one account can do some things. When you reach a limit, Meda says how long to wait." },
        {
          kind: "list",
          items: [
            `You can hold unpaid spots at up to ${MAX_UNPAID_HOLDS} events at once, and start a hold on the same event up to ${LIMITS.holdSpots.accountEvent} times a day.`,
            `You can book up to ${LIMITS.book.account} times an hour, and open the payment page up to ${LIMITS.startPayment.account} times in ${LIMITS.startPayment.minutes} minutes.`,
            `You can publish up to ${LIMITS.newEvent.account} events and start up to ${LIMITS.newGroup.account} groups a day, and join up to ${LIMITS.joinGroup.account} groups an hour.`,
            `A host can message an event's guests up to ${LIMITS.messageGuests.accountEvent} times a day.`,
            `You can change your bank account up to ${LIMITS.changeBankAccount.account} times a day, and upload up to ${LIMITS.uploadPicture.account} pictures an hour.`,
            `Partners get more room: ${LIMITS.newEvent.partner} events a day, ${LIMITS.messageGuests.partner} messages a day for each event and ${LIMITS.uploadPicture.partner} pictures an hour. Their owner can send up to ${LIMITS.inviteStaff.account} staff invites a day, up to ${LIMITS.inviteStaff.email} to the same address.`,
          ],
        },
      ],
    },
    {
      id: "groups",
      heading: "Groups",
      status: "live",
      blocks: [
        {
          kind: "list",
          items: [
            "A group is people who meet again and again: a team, a run club or a weekly class.",
            "Whoever starts a group is its organizer. Organizers can invite people with a link, replace the link so the old one stops working, and schedule events for the group. Members are notified of each one.",
            "The last organizer can't leave a group while other people are still in it.",
            "Organizers can add up to 6 pictures to a group and pick one as the cover. The group's members see them on its page.",
            "Some groups carry Meda's verified badge: a Meda admin checked who runs them. Only admins can give or remove it; organizers can't. Renaming a group removes its badge until an admin checks it again. The badge shows next to the group's name on its page, in group lists and on its events.",
            "No two groups share a name, ignoring capital letters and spaces at the ends. Groups that already shared one before this rule kept it for the oldest group; the others got a number after their name, such as \u201c(2)\u201d, and their organizers can rename them.",
          ],
        },
      ],
    },
    {
      id: "account-deletion",
      heading: "Deleting your account",
      status: "live",
      blocks: [
        { kind: "p", text: "You can delete your account in Settings by entering your password. It can't be undone. When you do:" },
        {
          kind: "list",
          items: [
            "Your bookings for events that haven't started are cancelled first, as if you cancelled each one, so paid ones are refunded to the way you paid. Bookings for events that have started, or that you checked in to, are not refunded.",
            "Your sign-in, name, picture, bookings, group memberships and notifications are deleted.",
            "Records of payments you made are kept, because they are money records, but your name and email are removed from them.",
            "Reports you sent about events are kept for Meda's admins, without your name.",
            "If you were the only organizer of a group, the member who has been in it longest becomes its organizer. A group with no one else in it is deleted, with its pictures.",
            "Events you host stay up, so other people's bookings aren't lost.",
          ],
        },
      ],
    },
    {
      id: "partners",
      heading: "Partners",
      status: "live",
      blocks: [
        {
          kind: "p",
          text: "Some pitches and organizations have a deal with Meda and get a partner account. They pay Meda a set fee each month or year, outside the app. Only a Meda admin can set one up; regular accounts don't change.",
        },
        {
          kind: "list",
          items: [
            "The admin emails the partner's owner a link that works for 14 days. Only an account with that confirmed address can accept it, and only one created after the invite.",
            "Meda records what the partner pays, the day they've paid until and admins' notes. Admins record payments by hand; Meda never charges a partner automatically.",
          ],
        },
      ],
    },
    {
      id: "partner-workspace",
      heading: "The partner workspace",
      status: "live",
      blocks: [
        {
          kind: "p",
          text: "A partner's owner and staff work on their own screens: a calendar, events, bookings, guests, reports and settings, each those of their role. The pages everyone else uses send them back there. Nobody outside the partner can open its workspace.",
        },
        {
          kind: "list",
          items: [
            "The owner invites staff by email, with the same kind of link as the owner's, and gives each one a role, which the owner can change at any time. A partner can have up to 20 people, waiting invites included.",
            "A manager runs events, takes bookings, looks after guests, and writes down expenses and income. A receptionist takes bookings, looks after guests, records what they pay and checks them in. An accountant works with the reports and the money, without the calendar or the guest list.",
            "The owner and managers can add events, change, cancel and message about them, whoever added the event. They and receptionists see who booked and check guests in.",
            "The partner's team can also add bookings by hand, for guests who call or walk in, until the event ends. These take spots like any other booking and can't overfill the event. Meda can't message these guests, so the partner tells them about changes. Guests' own bookings stay theirs to cancel.",
            "The partner chooses who can see each event: private, link only or public. New ones start private. Only the partner, guests already booked and Meda's admins can open a private event, and nobody can book it on Meda. Anyone with the link can open and book a link-only event, which isn't in search or on the map.",
            "When Meda has recurring events turned on, a partner can set up an event that repeats every week, every few weeks or once a month. Each date is an event of its own, with its own bookings, and Meda adds new ones every day to keep the next 12 weeks filled, unless the partner is paused. Lists and the map show only the next date that fits, and its page links to the others. For tickets sold on Meda, the limits for new hosts count all those dates together, and later ones wait until they fit. The partner can change or cancel one date, or that date and all later ones. If you booked several of them, Meda tells you once, with every date that moved or was cancelled.",
            "For each event with a price, the partner chooses whether guests pay online on Meda or pay the partner directly. This can't change once people have booked, paid or gone to pay. Other accounts can only sell online.",
            "When guests pay directly, and for guests the partner added by hand, its team records who paid, how much and how, in one payment or several, and can undo each. Meda keeps undone records too. If a paid booking or event is cancelled, giving the money back is up to the partner.",
            "Guests who booked before an event turned private keep their spots and can still open it, pay for spots they hold, or cancel.",
            "Only the owner sees the deal with Meda, sets up the bank account and is paid for tickets. The accountant, and the managers the owner lets see the reports, also see what events and bookings earned.",
            "The team can search its events and narrow them by date, type, recurring event, pitch and status, see how many guests booked and came, copy an event to a new date, and download the list as a spreadsheet, also while the partner is paused. The list and download say how much each event took only to those who see the reports. The download holds no guest's name.",
            "The owner can list the partner's pitches and rooms, and the team can put each event on one. Meda refuses two events on the same one at overlapping times. A new date of a recurring event is left out while something else is on its pitch, and added once it's free. Cancelling an event frees its time. Guests don't see which pitch was picked unless the partner writes it in the event.",
            "The owner can also set where the venue is, and each pitch's price for an hour, opening hours and closures, such as for maintenance. Nothing can be put on a pitch while it's closed, and a closure can't cover something already on it.",
            "The team can book a whole pitch for one guest who calls or walks in, at a price it sets, also to write down one from the last 90 days. Only the team sees these bookings. It can move them, change the price, record payment and cancel them, and has to tell the guest itself.",
            "For bookings the team made itself, its members see who booked, changed or cancelled each one, what it was before, and who recorded or undid a payment.",
            "The owner, managers and the accountant can write down what the venue spent and what it earned outside its bookings, and see each other's entries. Meda adds these up by month with what guests paid, for those who see the reports. It's a record the partner keeps, which Meda doesn't check.",
            "The owner, the accountant and the managers the owner lets see them get reports for the days and pitch they pick: what was booked, paid and spent, how full the pitches are, the busiest hours, cancellations, and new and returning guests. They're worked out from what the team recorded. They can download them as spreadsheets, with guests' names and phone numbers.",
            "The team can keep notes on each event. Only the owner, managers and receptionists see them.",
            "The guest list can be searched by name or phone number. Opening a guest shows every event they booked with the partner, whether they came and what they paid. A no-show is a guest who wasn't checked in, at an event where the team checked in someone else.",
            "The team can correct what it saved about guests it added by hand, and erase it for good when a guest asks. The bookings and payments still count, under no name. It can't change the details of guests with their own account.",
            "Event pages name the partner as the host, not the person who added the event.",
            "The owner can remove staff at any time. They lose access right away and their account becomes a regular one. The events they added stay with the partner.",
            "If the owner deletes their account, the partner can't add events until Meda invites a new owner, who takes over its events.",
            "While an admin has paused a partner, it can't add events or bookings and nobody new can book its events. Its people still see everything, can change or cancel events, and check in guests who already booked.",
          ],
        },
      ],
    },
    {
      id: "admins",
      heading: "Meda admins",
      status: "live",
      blocks: [
        { kind: "p", text: "A small list of Meda staff are admins. They can:" },
        {
          kind: "list",
          items: [
            "see every refund owed and send it through Chapa, or record one done by hand;",
            "find accounts, events and groups;",
            "ban an account: the person is signed out everywhere, can't sign in, and their upcoming events are hidden and can't be booked. A guest holding spots there can cancel them but not pay, and a guest who was paying at that moment is owed the money back instead of getting the booking. Admins can lift a ban, and the events show again. If a banned person deletes their account, their events stay hidden;",
            "delete an account, as if the person deleted it themselves;",
            "delete an event. It works like the host cancelling it: guests are told and paid guests are owed a refund. Events that have started can't be deleted;",
            "verify groups;",
            "review reported events: dismiss the reports, or remove the event;",
            "check paid events held before they go live: let them go live, or remove them;",
            "set up partners, invite their owners, and record what they pay Meda (see \u201cPartners\u201d);",
            "view Meda as a person sees it, to help with a support request. A banner on every screen shows this is happening and has a button to stop. It ends by itself within an hour and can't be used on other admins. While it lasts, the admin can look but can't change anything, such as paying, booking, checking guests in, editing an event or group, or changing the account.",
          ],
        },
        {
          kind: "p",
          text: "Admins can't ban or delete their own account or another admin's. Every admin action is recorded with who did it, to whom, when and why, and Meda's owner is emailed about each ban, deletion and start of viewing as someone.",
        },
      ],
    },
    {
      id: "admins-coming",
      heading: "More admin tools",
      status: "building",
      blocks: [
        { kind: "p", text: "Admins will also be able to verify hosts." },
      ],
    },
    {
      id: "notifications",
      heading: "Notifications and emails",
      status: "live",
      blocks: [
        {
          kind: "list",
          items: [
            "The bell in the header tells you when your booking is confirmed, someone pays for your event, an event you booked changes or is cancelled, or your group schedules an event.",
            "We email you sign-up and password codes, receipts, and changes or cancellations of events you booked. Emails are in English for now.",
          ],
        },
      ],
    },
    {
      id: "language",
      heading: "Language",
      status: "live",
      blocks: [
        {
          kind: "p",
          text: "Meda works in English and Amharic. Switch in the header or in Settings. The Amharic text is a draft until a native speaker reviews it. These policy pages are in English only for now.",
        },
      ],
    },
  ],
};
