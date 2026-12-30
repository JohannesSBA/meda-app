# QA test plan: try to break Meda

A checklist for testing Meda by hand, written to be attacked. Each area lists the normal path first, then
the ways it should refuse to break. Mark each line pass or fail, and file every failure as a GitHub issue
(title says what broke, body has the steps, what you expected and what happened).

Set up first with [local-setup.md](local-setup.md). Use at least **three accounts** (a host, a guest and a
stranger), two browsers (or one normal and one private window) so two people can act at once, and a phone
(or Chrome's device toolbar at 390px).

`tests/browser.tests/sign-up.spec.ts`, `tests/browser.tests/partners.spec.ts` and `tests/browser.tests/partner-invites.spec.ts` run sign-up, password reset and the
partner invites on every pull request, emails included. By hand, look at what they can't: how the emails and screens read.

Legend: **Expect** is what should happen. Anything else is a bug.

## 0. Before you start

- [ ] `npm run db:migrate` reports nothing left to apply.
- [ ] Mailpit is open at http://localhost:8025.
- [ ] Chapa test key is set (`CHAPA_SECRET_KEY=CHASECK_TEST-…`) for the payment sections.

## 1. Accounts and sign-in

| # | Try | Expect |
|---|---|---|
| 1.1 | Sign up with a new email | A 6-digit code arrives in Mailpit (a real inbox in production). Entering it lands on the dashboard. |
| 1.2 | Wrong code 3 times, then the right one; then a code older than 5 minutes | A clear error each time, no crash, no sign-in. "Send a new code" brings one that works. |
| 1.3 | Sign up with an email that already has an account | "There's already an account with that email", no second account and no email. |
| 1.4 | Sign in with a wrong password | Generic error. The password never appears in the page, URL or Mailpit alerts. |
| 1.5 | Forgot password → code → new password | Old sessions are signed out; the new password works; the old one doesn't. |
| 1.6 | Signed out, open `/my-events?page=2` | Sign-in page with `?next=`. After signing in you land on `/my-events?page=2`, not the dashboard. |
| 1.7 | Same, but go to "Create an account" first and sign up with a code | You still land on `/my-events?page=2`. |
| 1.8 | Edit the URL to `/auth/sign-in?next=https://evil.example` and sign in | You land on the dashboard. Also try `next=//evil.example`, `next=/\evil.example`, `next=javascript:alert(1)`. Never leave the site. |
| 1.9 | Signed in, open `/auth/sign-in` | Straight to the dashboard. |
| 1.10 | Log out, press Back | No signed-in page shows real data. Signing in again lands on the dashboard. |
| 1.11 | Press the eye in a password field, on sign-in and in Settings | The password shows, and hides again. |
| 1.12 | Delete your account in Settings | Asks for the password. Afterwards you can't sign in, your bookings and memberships are gone, and payments stay but without your name or email. |

## 2. Profile and settings

| # | Try | Expect |
|---|---|---|
| 2.1 | Change your name | Header, menu and profile update without a reload. |
| 2.2 | Press the pencil on your picture in `/profile`, or Settings → Profile picture. Upload: a JPEG, a PNG, a 10 MB file, a `.txt` renamed to `.png` | Real images work; too big and fake images are refused with a message. |
| 2.3 | Name of only spaces, or 500 characters | Refused with a clear message. |
| 2.4 | `/profile`, as a new person and as a host | Events joined and groups in one row; hosting figures only for someone who has hosted. Then what's coming up and your groups. Email and password are only in Settings. |
| 2.5 | Open Settings | Each part is a line with how it stands now, and opens when pressed. A link such as `/settings#settings-payouts-title` opens that part. |

## 3. Browsing events (signed out and signed in)

| # | Try | Expect |
|---|---|---|
| 3.1 | `/events` signed out | A grid of cards; more load as you scroll, "Sign in" in the header. Pressing anywhere on a card opens the event, and going back keeps your place. |
| 3.2 | On a phone, `/events` | The first events show without scrolling. Category chips slide sideways; one press filters. |
| 3.3 | Filters: a day, a price, only with spots left | They open from the bottom on a phone, as a dialog on a computer. The button says how many are on. "Clear filters" keeps the words and the city. |
| 3.4 | Pick another city, leave and come back | Still that city. With nothing there, "See all of Ethiopia" is offered. The map centres on it. |
| 3.5 | Search `bole`, `BOLE`, `5-a-side bole`, `%`, `_`, `'`, a 300-character string | Sensible results or "no matches", never an error page. `%` and `_` match literally. |
| 3.6 | `?after=abc`, `?after=`, an `after` past the last event | The first events, or a friendly note that there are no more. Never an error page. |
| 3.7 | Map view, pan and zoom | Pins load for the visible area only. Zoomed far out: "Zoom in to see events". |
| 3.8 | Open a pin's card, then zoom in | The card stays open. |
| 3.9 | Cancelled events, finished events, members-only group games | Never shown in search, the map or "Happening soon". |
| 3.10 | `/events/not-a-uuid`, a random UUID | Not-found page. |
| 3.11 | Press the host card on an event page | The host's public profile opens with their upcoming and past public events. No email, bookings or groups. A partner's host card is not a link. |
| 3.12 | `/people/not-an-id`, someone who only hosts members-only or link-only events | Not-found page. |

## 4. Hosting an event

| # | Try | Expect |
|---|---|---|
| 4.1 | Host an event with every field | Its page opens; it appears in search and on the map. |
| 4.2 | Submit empty, past date, 0 spots, negative price, price `12.345`, 100-character venue | Each field shows its own error; nothing is saved. |
| 4.3 | Drop a pin by tapping, by "Use my location", and by typing coordinates (try `91, 200`) | Valid ones save; out-of-range ones are refused. |
| 4.4 | Check the time on the event page vs what you typed | Same time, shown as EAT, even if your computer is in another time zone. |

## 5. Booking (free events)

| # | Try | Expect |
|---|---|---|
| 5.1 | Guest books 2 spots | Confirmed at once, spots left drop by 2, a notification and a confirmation email (Mailpit) with a ticket link. |
| 5.2 | Book again on the same event | Refused: already booked. |
| 5.3 | Host tries to book their own event | Refused. |
| 5.4 | Book more spots than are left | Refused with how many are left. |
| 5.5 | **Race**: 2 browsers, last spot, press Book at the same moment | Exactly one gets it. Spots never go negative. |
| 5.6 | Cancel, then book again | Works; spots go back then down again. |
| 5.7 | Book after the event has started | Booking and cancelling are closed. |
| 5.8 | Guest gets checked in, then tries to cancel | Refused: "You've been checked in, so this booking can't be cancelled." |

## 6. Paying with Chapa (paid events)

Use Chapa's test numbers (`0900123456`, OTP `12345`). Any other number fails.

| # | Try | Expect |
|---|---|---|
| 6.1 | Book a paid event | Spots are held 15 minutes and you go to Chapa's checkout. |
| 6.2 | Pay with a test number | Back on Meda: "Paid". Booking confirmed, receipt email, guest and host notified. |
| 6.3 | Pay with a failing number | Not confirmed. You can try again from the event page (Pay button). |
| 6.4 | Close Chapa's tab without paying, wait 15 minutes | The hold lapses; others can take the spots. |
| 6.5 | Pay after the hold lapsed but spots are still free | Confirmed. |
| 6.6 | Pay after the hold lapsed and someone else took the spots | Not confirmed; payment marked `refund_due`; owner gets an alert email. |
| 6.7 | Open the return page twice, or refresh it | Settles once: one receipt, one notification. |
| 6.8 | Edit the return URL's `tx_ref` to another value, or garbage | "We couldn't find that payment", nothing confirmed. |
| 6.9 | Open checkout in two tabs and pay in both | One confirms; the second is `refund_due`. |
| 6.10 | Book 1 spot, start checkout, cancel, book 3 spots, then pay the old checkout | Old payment is `refund_due`; the 3-spot booking stays unpaid. |
| 6.11 | Cancel a paid booking | Cancelled; payment `refund_due`; owner alerted (refund by hand in Chapa's dashboard). |
| 6.12 | POST to `/api/payments/chapa/webhook` with no or a wrong signature | 401, nothing changes. |
| 6.13 | Remove `CHAPA_SECRET_KEY` and book a paid event | Spots held, a clear "payments are off" message, no crash. |
| 6.14 | Start checkout, have the host cancel the event, then pay | Booking stays cancelled; payment `refund_due`; owner alerted. |

## 7. Tickets and check-in

| # | Try | Expect |
|---|---|---|
| 7.1 | Guest opens "Show ticket" | QR code, ticket code, event and spots. Works on a phone screen. |
| 7.2 | Another account opens that ticket URL | Not found. |
| 7.3 | Host opens "Check people in", types the guest's code | Checked in; counts update. |
| 7.4 | Type the same code again | "Already checked in at …", not a second check-in. |
| 7.5 | Change one character of the code; use a code from another event | Refused. |
| 7.6 | Scan the QR with the camera (Android Chrome, iPhone) | Checks in. |
| 7.7 | Find a guest by name and check them in | Works; a cancelled booking can't be checked in. |
| 7.8 | A guest (not the host) opens `/events/<id>/check-in` | Not found. |
| 7.9 | Two devices scan the same ticket at the same moment | One says checked in; the other says "Already checked in". |
| 7.10 | Open check-in, wait for "Works without internet", switch on flight mode, then scan and check in by name | Guests are let in, "No internet" and the number of unsent arrivals show. |
| 7.11 | Still in flight mode, reload the page, scan one of those tickets again | The saved list opens, and the ticket was "already checked in". |
| 7.12 | In flight mode, scan a ticket booked after the list was saved | "Can't confirm this ticket. Booked late?" with "Let them in" and "Don't let them in". |
| 7.13 | Switch flight mode off | Within seconds "Every arrival is sent", with the times the guests came. A late booking is checked in. |
| 7.14 | Let the same guest in on two phones in flight mode, then bring both back online | Counted once, and listed under "Check these entries". |
| 7.15 | Open a ticket, switch on flight mode, reload | The ticket and its QR code still show. |
| 7.16 | Do 7.10 and 7.11 with Meda added to an iPhone's home screen and in Safari | The same. |

## 8. Managing your event (host)

| # | Try | Expect |
|---|---|---|
| 8.1 | Change the time or venue | Guests get an email and a notification. Changing only the name doesn't email them. |
| 8.2 | Lower spots below what's booked | Refused. |
| 8.3 | Change the price after someone booked | Refused: price is locked. |
| 8.4 | Message everyone booked (try empty, and 501 characters) | Sent count shown; empty or too long refused. Emails in Mailpit. |
| 8.5 | Cancel the event without ticking the box; then with it | Refused, then cancelled: bookings cancelled, guests told, paid ones `refund_due` and owner alerted. The event leaves search and the map. |
| 8.6 | After cancelling, try to book it (also by posting the form from an old tab) | Refused: "This event was cancelled." |
| 8.7 | Another account opens `/events/<id>/manage` | Not found. |

## 9. Dashboard

| # | Try | Expect |
|---|---|---|
| 9.1 | Brand-new account | "Nothing booked yet", ways to host or find, "Start a group". |
| 9.2 | With bookings and hosted events | The soonest one leads the page with its main button; "Also coming up" has the next ones. Hosted rows open Manage, confirmed bookings the ticket, held ones the event. |
| 9.3 | "Happening soon" | Only events you could book: not yours, not booked, not full, not started. |

## 10. Groups

| # | Try | Expect |
|---|---|---|
| 10.1 | Start a group | You're its organizer; it's in "Your groups". |
| 10.2 | Copy the invite link and open it in a signed-out browser | Sign-in, then back to the invite. "Join" adds you. |
| 10.3 | Open the invite again after joining | "You're already in this group." No duplicate. |
| 10.4 | Organizer makes a new link; open the old one | "This invite link doesn't work". |
| 10.5 | Change one character of an invite code | Same "doesn't work" page. |
| 10.6 | Organizer makes a member organizer, removes another member | Both work. An organizer can't remove another organizer. |
| 10.7 | The only organizer tries to leave a group with others in it | Told to make someone else an organizer first. |
| 10.8 | The last member leaves | The group is deleted. |
| 10.9 | A non-member opens `/my-groups/<id>` | Not found. |
| 10.10 | Organizer schedules a members-only game | Members get a "Your group scheduled a game" notification. A member can book; a non-member opening the link is refused. The game isn't in search or on the map. |
| 10.11 | Delete the group | Members lose it; its members-only games can't take new bookings. |

## 11. Notifications

| # | Try | Expect |
|---|---|---|
| 11.1 | Trigger a booking, payment, change, cancellation and group game | Each shows in the bell with an unread count. |
| 11.2 | Mark one read, then all read | Count updates. |

## 12. Partners

Turn on "Partner accounts" at `/admin/feature-flags` first.

- [ ] `/admin/partners` is a "not found" page for anyone who isn't an admin, signed out too.
- [ ] Add a partner with a fee and an owner's email. The email arrives with a link, and the partner shows "Not paid yet".
- [ ] Adding a partner with an email that already has a Meda account is refused.
- [ ] Open the link signed out: it names the pitch and the invited address. Create the account (your address is already filled in), enter the code, and you come back to accept. The same three steps show on each of these screens (MED-85). Until you pick a language, the invite asks for one.
- [ ] Create the account but don't enter the code, then open the link again: it still asks you to create an account or sign in, and signing in asks for the code.
- [ ] Open the link while signed in as someone else: it says the invite is for another address.
- [ ] A link older than 14 days says the invite has expired and who to ask: the owner by the partner's name for staff, Meda for an owner, also if it ran out while the page was open.
- [ ] An account made before the invite can't accept it.
- [ ] After accepting, the admin page shows the owner, and the link no longer works for anyone else.
- [ ] "Mark paid" moves the date one month or year. A date in the past shows "Overdue" and puts the partner at the top of the list.
- [ ] Pause and resume show on the list, and every change is in the log at `/admin`.
- [ ] With the flag off, partners can't be added and invites say partner accounts aren't open yet.

Setting up, with "Partner setup wizard" turned on too (MED-76). Turn it off again to test the rest of this section, or press "Finish later":

- [ ] Accept an owner's invite: you land on "Welcome" with the partner's name and "Step 1 of 5", without the workspace menu. "Continue" without an answer asks for one.
- [ ] Pick "Run events": the pitches step is gone and it says "Step 2 of 4". "Back" shows your answer, and picking "Both" brings the pitches step back.
- [ ] Sign in on another device: you go on at the same step. Add a pitch in Settings, then open the calendar: the wizard goes on after the pitches step, which says it's done.
- [ ] MED-77: on the pitches step, add a pitch with a price and the same hours every day, then two more by name only: all three show the same price and hours. A wrong price or an empty name is marked and keeps the rest as typed. "Change" on one, then "Set different hours for some days", changes only that one. Each pitch's free hours show on the calendar's day.
- [ ] MED-78: on the place step, press "Use my location" on a phone, allow it, type the area and save: it goes on, and Settings shows the same place. Refuse the location: it says so, and tapping the map works. It says that pitches can't be booked without a place, but not to a partner that only runs events.
- [ ] MED-79: the team step asks whether anyone else works here. "Just me" goes on. "Yes, invite someone" shows what each role does and can't see; invite a receptionist and an accountant one after the other. Both are listed, get their email and show in Settings with their role. An address that already has a Meda account is refused beside the field.
- [ ] MED-80: the last step has the booking form with the next free hour filled in, or the event form at the venue's place; a partner that does both picks one. Without a pitch or a place it leads back to that step. After saving, the calendar opens on that day and a toast says it's ready, once: reloading doesn't repeat it. "I don't have one yet" ends setup too.
- [ ] MED-81: skip the place and finish: the calendar shows one line, such as "3 setup steps left". Open it: it links to the place, with the second sign-in step as the last line. Set the place in Settings: it's ticked. "Hide" takes the list away, and Settings brings it back. It's gone once everything is done, and staff never see it.
- [ ] MED-82: accept a staff invite for each role: you land on "Welcome to" the partner with your role and up to three things to do, and each opens. The button at the end opens the calendar, or the reports for an accountant. Without a pitch or a place it says so, and that only the owner can add it. Settings has "Your role", which leads back there.
- [ ] "Skip for now" goes to the next step, and after the last one to the calendar. "Finish later" goes there at once. Neither sends you back to the wizard later.
- [ ] Staff, and the owner of a partner that already has a pitch or an event, land on the calendar as before. Staff get "not found" at `/partner/setup`.
- [ ] As an admin viewing as a new owner, `/partner` shows the calendar.

As the partner's owner and staff:

- [ ] After accepting, you land on the calendar. `/dashboard`, `/events`, `/my-events`, `/settings` and the home page all lead back to `/partner`.
- [ ] The calendar opens on today: what is on now or next with its button, then the rest of the day. Another day, a week or a month is one tap away; on a phone those choices are behind the button that says "Day".
- [ ] The calendar switches between day, week and month. On a computer the week is a grid of hours with events that overlap side by side; on a phone it lists each day, free ones too. Every day also shows its Ethiopian date.
- [ ] A regular account gets a "not found" page at `/partner` and everything under it.
- [ ] Add a public event as a manager. It shows on the calendar for the owner too, and its public page names the partner as the host.
- [ ] A new event starts as "Private". Open its public address (`/events/<id>`) signed out and as another account: "not found". It isn't in search or on the map.
- [ ] Change it to "Link only" under "Time, place and price": "Share link" appears beside how many spots are booked. It opens the share sheet on a phone and copies the link on a computer. The link opens and books for anyone, and the event still isn't in search or on the map.
- [ ] Change it to "Public": it shows in search and on the map.
- [ ] Change it back to "Private" with a guest booked: that guest can still open and cancel, and nobody else can.
- [ ] As the owner, invite staff in Settings: without a role it's refused, and the box "Can see the reports and totals" shows only for a manager. The email and the link name the role, and it's theirs after they join. Withdraw an invite: its link stops working.
- [ ] A manager can change, cancel, message about and check in for an event the owner added. No staff see the deal, "Getting paid", the pitches or the staff list.
- [ ] MED-64: a receptionist books a pitch and an event's spots, records payments, checks people in and opens Guests. A guest there shows what each booking was paid, but no total. "Add event", the event's details, messages, pictures and cancelling are gone, and `/partner/events/new`, `/partner/money` and `/partner/reports` aren't found.
- [ ] An accountant sees "Reports" and "Settings" only, and lands on the reports. They add an expense and download each table; "Still to pay" names don't open anything. `/partner/events`, `/partner/bookings` and `/partner/guests` aren't found.
- [ ] A manager without the reports has "Money" in the menu: every expense and income, no totals. Open their row in Settings, "Staff", and turn the reports on for them: on their next click it's "Reports", with totals there, in Events and on an event's page.
- [ ] Change someone's role while they have a screen open that the new role doesn't include: saving there is refused, and nothing changes.
- [ ] Remove a staff member while they have the workspace open: their next click gives "not found".
- [ ] More than three events on a day show "more", which opens that day's list.
- [ ] On Events, search by part of a name and by a venue, then add filters: dates, type, recurring event, status. Pages, "Past" and the download keep them, and "Clear search and filters" drops them. With a date, past and upcoming events show together.
- [ ] Past events say how many guests arrived, and to those who see the reports how much was collected: online payments plus what the team recorded, without refunded or undone ones. Others don't see amounts, in the list or the download.
- [ ] "Download as a spreadsheet" opens in Excel or Google Sheets with Amharic readable and every matching event, not only the page. An event named `=1+1` shows as that text, not 2. It still works while the partner is paused.
- [ ] Write notes on an event. The other person in the partner sees them with your name, and they show in the event list. Open the event in two tabs and save in both: the second is refused, shows the first one's words and keeps yours. Guests never see notes.
- [ ] "Duplicate", under "More" on an event, opens the form filled in without a date. The new event has no bookings, pictures or notes, and the old one is unchanged. While paused the button is gone.
- [ ] Pause the partner as an admin: a banner shows, "Add event" is gone, a guest can't book, and guests already booked can still be checked in.
- [ ] On an event, press "Add a booking" (always at the bottom on a phone) and book a guest with a name, a phone number like 0911 23 45 67 and 2 spots. The form empties for the next guest. They show under "Who's coming" on the event, on Bookings, Guests and the check-in list, and the calendar count goes up.
- [ ] Asking for more spots than are left is refused and keeps what you typed. Open a guest's row on the event: "Change" sets the spots or cancels; a guest who is checked in can't be cancelled.
- [ ] While paused, "Add a booking" is gone and existing ones can still be cancelled.
- [ ] With "Chapa payments" off, add an event with a price of 150. "They pay you directly" is picked and "Online on Meda" can't be. It publishes without a bank account.
- [ ] As a guest, book it from its link. The booking is confirmed at once and the page says "Pay the organizer 150 ETB" and that the buyer guarantee doesn't cover it. The email says the same.
- [ ] As staff, "Mark as paid" with an amount and a method. The row says so, and the guest's page says "You've paid". More than the price is refused; less shows what is still to pay. "Undo payment" brings it back to unpaid.
- [ ] Once someone has booked, changing how guests pay is refused. It stays refused after they cancel, until their recorded payment is undone.
- [ ] Only those who see the reports get "Paid to you directly" with the totals. Cancelling an event with money recorded tells the team to give it back.
- [ ] A guest who paid directly deletes their account: the money still counts in "Received", and "Undo payment" is offered for it under the guests.
- [ ] A regular account's form never asks how guests pay.
- [ ] On Guests, search by part of a name and by part of a phone number (0911, +251 911). Each guest shows bookings, check-ins, no-shows and what they paid.
- [ ] Open a guest: every event they booked is there, cancelled ones too, with what they paid. Nobody is a no-show at an event where the team checked nobody in.
- [ ] Change a hand-added guest's details. Another guest's phone number is refused. A guest with a Meda account has no "Change details".
- [ ] "Erase their details" asks first. After it the guest reads "Details erased" on Guests and "Guest without a name" on the event, their bookings and payments still count, and booking the same phone number again makes a new guest.
- [ ] MED-86: `/admin/partners` says since when each partner is invited, joined, setting up (with the next step) or set up, and what is still missing. A partner's own page lists every step as done, skipped or not yet. Neither shows guests, bookings or money.
- [ ] MED-83: for a partner with nothing yet, open Calendar, Events, Bookings, Guests, Money and Reports. Each says what will show there, with one button to the right form. Without a pitch or a place the owner is led to add it, and staff read to ask the owner. A quiet month of a partner with bookings only says that the month is empty.
- [ ] MED-84: Settings is a menu, "Your venue" and "Your account", with what's there now under each line. Every setting opens on its own page in two presses from the menu, and "All settings" leads back. Staff see only their account, and "not found" at `/partner/settings/team`. A regular account's `/settings` is one page as before.
- [ ] In Settings, the owner adds two pitches, renames one, and can't use a name twice. Staff don't see the list. A pitch with an upcoming event can't be retired; once it's free it can, and "Use again" brings it back.
- [ ] Put an event on a pitch, then try a second one there at an overlapping time: by adding, by changing the time or pitch of another event, and with a recurring event. Each is refused and says what is in the way. Straight after, on another pitch, or once the first is cancelled, it works.
- [ ] Put an event in the way of a recurring event's next new date and run the daily job: the date isn't added, and the series' list says why. Cancel what's in the way and run it again: the date appears.
- [ ] The calendar and Events narrow to one pitch, and moving between weeks and pages keeps it.
- [ ] In Settings, the owner saves where the venue is, and opens a pitch's "Hours, rate and closures". A rate, hours for each day, and "Use Monday's hours every day" stay after a reload; half a day or closing before opening is refused. Staff get a "not found" page there.
- [ ] Close a pitch for two days: no event can be added or moved there until the closure ends or is removed. A closure over an event is refused and names the event.
- [ ] In the calendar, "Day" shows every pitch side by side (one under the other on a phone): bookings with what is still to pay, closures with their reason, and the free hours. A phone lists the day first, then each pitch's free hours. Hours that are over aren't offered. Tapping a date in the month or week opens that day.
- [ ] Tap a free hour: the form has the pitch, date, time and price filled in, and the price follows the pitch and length until you type one. Book it for a name and number with a deposit. The booking opens and says what is still to pay, and that hour is no longer free.
- [ ] Try to book the same hour again, and an hour in a closure: both are refused and say why. Move a booking to another pitch and time, change its price, record and undo a payment, then cancel it: the hour is free again.
- [ ] A pitch booking is in Bookings and in the guest's history, not in Events. Staff can do all of this; a paused partner can't add one.

Recurring events, with "Recurring events" turned on at `/admin/feature-flags`:

- [ ] Add an event with "Repeats" set to "On days of the week", Tuesday and Thursday. It opens the first date, which says "Every Tuesday and Thursday", and the calendar shows both days for 12 weeks.
- [ ] "See all its dates" lists only that series. Each date can be booked, changed and cancelled without touching the others.
- [ ] "Once a month", last Saturday, ending on a day: no date falls after that day. "After a number of dates" makes exactly that many, or as many as fit in 12 weeks.
- [ ] No day picked, or a last day before the first date, is refused and keeps every choice.
- [ ] Sold online by a partner Meda hasn't approved for split payouts, a long series is refused because its dates count together. Paid directly, it goes through.
- [ ] On a date's screen, "This and later dates" with a new time moves that date and the ones after it, not the ones before or one you changed by itself. Someone booked on three of them gets one notification and one email with all three.
- [ ] A price change refused because of a booking on a later date names that date, and nothing changes.
- [ ] Changing the days from a date on: unbooked dates that don't fit are gone, new ones appear, and booked ones are listed under "Dates to move or cancel" with a link to each. Those can only be changed or cancelled one at a time.
- [ ] Cancelling "This and later dates" ends the series. Earlier dates stay, and each guest hears about it once.
- [ ] Delete the last date of a series in the database and call `/api/cron/extend-series` twice (docs/local-setup.md): the date is back after the first call, and the second adds nothing. A cancelled date stays cancelled, and a paused partner gets no new dates.
- [ ] A public series shows once on `/events`, on the map and under what's happening soon. With "This weekend" it shows its weekend date. Its page lists up to six other dates, each with its own page.
- [ ] With the flag off, "Repeats" is gone and dates already made still work. A regular account never sees it.
- [ ] MED-62: open a pitch booking with a deposit and pick "Add a payment". The amount left is filled in, more than that is refused, and the page then lists both payments with the total. Undo one: the rest is due again.
- [ ] The same booking's "History" says who booked, changed, cancelled and took money, and what the booking was before. A booking added by hand on an event has it under its row.
- [ ] As the owner, "Money" under "Reports" opens with what is left over this month, then what came in and what was spent as two bars, and says what came from guests and what from elsewhere. The button at the right opens another month. Add an expense and an income, for a pitch and for the whole venue, today and last month. Each lands in its own month, under its day. Open one: it says who added it, and "Remove" takes it out of the totals.
- [ ] As a receptionist there is no "Reports" in the menu, and `/partner/reports`, `/partner/reports/export?what=guests` and `/partner/money` aren't found.
- [ ] MED-96: Events and Bookings are lists under each day, and the main button stays at the bottom on a phone. An event's row says how many spots are taken, a booking's row how it stands or "Paid", and each opens the event. A guest's page starts with their number, the team's notes and how often they came; "Change details" and "Erase their details" are at the end. On a staff member's row the owner changes the role, signs them out or removes them.
- [ ] MED-63: as the owner, "Reports" shows this month. "Booked" matches the prices of the games on those days, "Paid by guests" and other income add up to "Came in" in "Money" for the same month, "Expenses" and "Left over" match it, and "Still to pay" lists the same guests as the calendar.
- [ ] Pick "Today", "This week", "Last month", then other days and one pitch: every number, chart and download follows. A long stretch shows weeks or months instead of days.
- [ ] "How full your pitches are" goes down when a closure is removed, and asks for opening hours when no pitch has any. The darkest cell of "Busiest hours" is when most is played.
- [ ] Each download opens in a spreadsheet with the same days, and phone numbers keep their first 0.

## 12b. The public side turned off

Turn off "Public marketplace" at `/admin/feature-flags`. Every other section needs it on.

- [ ] Signed out: `/` opens sign-in. `/events`, `/events?view=map`, a public event's page and a host's `/people/…` page are "not found", with no search box in the header.
- [ ] Sign up with an address nobody invited: refused, and no email arrives. With a partner's invite, the same form works.
- [ ] As a regular account: no "Host an event" or "Find an event" anywhere, and `/events/new` is "not found". An event you booked before still opens from Your events, and you can cancel it.
- [ ] As a partner: adding and editing an event doesn't ask who can see it, and its page has no link to share.
- [ ] As an admin: browsing, the map and event pages all work.
- [ ] Turn it on again: public and link-only events are back, as their hosts left them.

## 12c. Admin

- [ ] `/admin` opens with refunds, payouts, reported events and events to check, those that wait for you on top with how many. With nothing waiting it says so.
- [ ] Search for a person or an event: one result is already open; with more, opening one closes the other.
- [ ] Banning, deleting and removing each sit behind one more press, and ask for a reason. Deleting also asks for the name.
- [ ] On a phone, Admin is in the profile.

## 13. Everywhere

| # | Try | Expect |
|---|---|---|
| 12.1 | Every screen at 390px wide | No sideways scrolling, nothing cut off, buttons at least thumb-sized. |
| 12.2 | Keyboard only (Tab, Enter, Esc) | Everything reachable, focus visible, menus and sheets close with Esc. |
| 12.2b | On a phone, move between Explore, My events, Groups and Profile | The bar at the bottom marks where you are and never covers a button. |
| 12.3 | Chrome DevTools → Network → "Slow 3G" | Pages show placeholders, then content. No blank screens. |
| 12.4 | Stop the database (`npm run db:down`) and click around | Friendly error pages with "Try again". An alert email for each error (throttled). |
| 12.5 | Double-click every submit button | One action, not two. |
| 12.6 | Two tabs, act in one, then the other (cancel then book, leave then edit) | The second tab gets a clear refusal, not a crash or stale success. |
| 12.7 | View page source | No secret keys (`CHASECK`, `BETTER_AUTH_SECRET`) anywhere. |

## Not tested for real yet

These were only tested against fakes overnight, so they need the most attention:

- Chapa end to end (test keys, real checkout page, real webhook once deployed).
- Sign-up and reset codes through Resend to a real inbox (Mailpit stands in locally).
- Camera scanning on a real phone.
- Map tiles (blocked in the cloud sandbox, so screenshots show blank maps).
