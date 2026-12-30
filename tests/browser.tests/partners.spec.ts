import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { eq, inArray } from "drizzle-orm";
import { addPeople, person } from "@/tests/support/test-people";
import { E2E_ADMIN_ID, openTestDatabase } from "@/tests/support/browser/database";
import { readEmail } from "@/tests/support/browser/fake-mailbox";
import { withFlagToItself } from "@/tests/support/browser/feature-flags";
import { openRow, openSection } from "@/tests/support/browser/menu-sections";
import { signInAs } from "@/tests/support/browser/session";
import { confirmEmail, signUp } from "@/tests/support/browser/sign-up";
import { latestToast, toast } from "@/tests/support/browser/toasts";

/** An admin sets up a partner, its owner accepts the invite, and the deal shows on the admin page (MED-17). */
test.describe("partners", () => {
  const database = openTestDatabase();
  test.afterAll(() => database.close());

  test("from a new deal to an owner who accepted", async ({ browser }) => {
    test.slow();
    const { db, schema } = database;
    const tag = randomUUID().slice(0, 8);
    const name = `Pitch ${tag}`;
    const email = `owner-${tag}@example.com`;
    const adminContext = await browser.newContext();
    await signInAs(adminContext, { id: E2E_ADMIN_ID, name: "Admin" });
    const admin = await adminContext.newPage();

    await withFlagToItself(database, "partner_workspace", async () => {
      await admin.goto("/admin/partners");
      await expect(admin.getByText(/Partner accounts are turned off/)).toBeVisible();
      await expect(admin.getByRole("link", { name: "Add a partner" })).toHaveCount(0);

      await db.update(schema.featureFlags).set({ enabled: true }).where(eq(schema.featureFlags.key, "partner_workspace"));
      await admin.reload();
      await admin.getByRole("link", { name: "Add a partner" }).click();
      await admin.getByLabel("Pitch or organization").fill(name);
      await admin.getByLabel("Owner's email").fill(email);
      await admin.getByLabel("Fee in ETB").fill("lots");
      await admin.getByRole("button", { name: "Add and send invite" }).click();
      await expect(admin.getByText(/Enter an amount from/)).toBeVisible();
      await admin.getByLabel("Fee in ETB").fill("5000");
      await admin.getByRole("button", { name: "Add and send invite" }).click();
      await expect(latestToast(admin)).toHaveText("Partner added and the invite sent.");
      await expect(admin.getByRole("heading", { level: 1, name })).toBeVisible();
      await expect(admin.getByRole("region", { name: "Deal", exact: true }).getByText("Not paid yet")).toBeVisible();

      const link = (await readEmail(email, new RegExp(`^Set up ${name} on Meda$`))).match(/https?:\/\/\S+/)?.[0] ?? "";
      const ownerContext = await browser.newContext();
      const owner = await ownerContext.newPage();
      await owner.goto(link);
      await expect(owner.getByRole("heading", { name: `Run ${name} on Meda` })).toBeVisible();
      await owner.getByRole("link", { name: "Create account" }).click();
      await expect(owner.getByText(`This is the account you'll run ${name} with.`)).toBeVisible();
      await expect(owner.getByLabel("Email")).toHaveValue(email);
      await signUp(owner, { name: "Sara Owner", email, password: "owner-password" });
      await confirmEmail(owner, email);
      await expect(owner).toHaveURL(link);
      await owner.getByRole("button", { name: "Accept invite" }).click();
      await expect(owner).toHaveURL(/\/partner$/);
      await expect(owner.getByRole("heading", { level: 1, name: "Calendar" })).toBeVisible();
      await owner.goto("/admin/partners");
      await expect(owner.getByText("This page could not be found.")).toBeVisible();
      await ownerContext.close();

      await admin.reload();
      await expect(admin.getByRole("region", { name: "Owner" })).toContainText("Sara Owner");
      const setup = await openSection(admin, "Setup");
      await expect(setup.getByText(/^Joined .*, nothing set up yet$/)).toBeVisible();
      await expect(setup.getByRole("listitem")).toHaveText([/What they do/, /Pitches/, /Venue's place/, /Team/, /First booking or event/]);
      await admin.getByRole("button", { name: /^Mark paid until/ }).click();
      await expect(latestToast(admin)).toHaveText("Payment recorded.");
      await openSection(admin, "Pause");
      await admin.getByRole("button", { name: "Pause partner" }).click();
      await expect(latestToast(admin)).toHaveText("Partner paused.");
      await expect(admin.getByRole("button", { name: "Resume partner" })).toBeVisible();
      await expect(admin.getByText(/^Paid until/).first()).toBeVisible();
    });
    await db.delete(schema.organizations).where(eq(schema.organizations.name, name));
    await db.delete(schema.users).where(eq(schema.users.email, email));
    await adminContext.close();
  });

  test("a partner sees only the workspace, and its people share its events (MED-18)", async ({ browser }) => {
    test.slow();
    const { db, schema } = database;
    const tag = randomUUID().slice(0, 8);
    const people = { owner: `owner-${tag}`, staff: `staff-${tag}`, regular: `regular-${tag}`, guest: `guest-${tag}` };
    const [{ id: organizationId }] = await db
      .insert(schema.organizations)
      .values({ name: `Pitch ${tag}`, dealAmountSantim: 500_000, dealPeriod: "month" })
      .returning({ id: schema.organizations.id });
    await addPeople(db, person(people.owner, "Sara Owner"), person(people.staff, "Dawit Staff"), person(people.guest, "Derartu Tulu"));
    await db.insert(schema.organizationMembers).values([
      { userId: people.owner, organizationId, role: "owner" },
      { userId: people.staff, organizationId, role: "manager" },
    ]);
    const startsAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const title = `League ${tag}`;
    const [{ id: eventId }] = await db
      .insert(schema.events)
      .values({ title, kind: "5-a-side", venue: "Bole pitch", area: "Bole", latitude: 8.9935, longitude: 38.7861, startsAt, durationMinutes: 90, priceSantim: 0, capacity: 10, organizerId: people.owner, organizationId })
      .returning({ id: schema.events.id });
    await db.insert(schema.bookings).values({ eventId, userId: people.guest, spots: 2, status: "confirmed" });

    const as = async (id: string) => {
      const context = await browser.newContext();
      await context.route(/tile\.openstreetmap\.org/, (route) => route.fulfill({ status: 204 }));
      await signInAs(context, { id, name: `Name ${id}` });
      return { context, page: await context.newPage() };
    };

    // Staff: every regular page leads back to the workspace, and the event opens there.
    const staff = await as(people.staff);
    for (const path of ["/", "/dashboard", "/my-events", "/my-groups", "/events", "/settings", "/profile"]) {
      await staff.page.goto(path);
      await expect(staff.page, path).toHaveURL(/\/partner$/);
    }
    await staff.page.goto("/events/new");
    await expect(staff.page).toHaveURL(/\/partner\/events\/new$/);
    await staff.page.goto(`/events/${eventId}`);
    await expect(staff.page).toHaveURL(new RegExp(`/partner/events/${eventId}$`));
    await expect(staff.page.getByRole("main").getByText("Derartu Tulu")).toBeVisible();
    await staff.page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: "Guests" }).click();
    await expect(staff.page.getByRole("listitem").filter({ hasText: "Derartu Tulu" })).toBeVisible();
    await staff.page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: "Bookings" }).click();
    await expect(staff.page.getByRole("listitem").filter({ hasText: title }).first()).toBeVisible();
    await staff.page.goto("/partner/settings");
    await expect(staff.page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
    await expect(staff.page.getByRole("link", { name: /^Name/ })).toBeVisible();
    await expect(staff.page.getByRole("region", { name: "Your venue" })).toHaveCount(0);
    for (const setting of ["pitches", "place", "team", "deal", "payouts"]) {
      await staff.page.goto(`/partner/settings/${setting}`);
      await expect(staff.page.getByText("This page could not be found."), setting).toBeVisible();
    }

    // Staff change an event the owner added.
    await staff.page.goto(`/partner/events/${eventId}`);
    await openSection(staff.page, "Time, place and price");
    await staff.page.getByLabel("Name", { exact: true }).fill(`${title} moved`);
    await staff.page.getByRole("button", { name: "Save changes" }).click();
    await expect.poll(async () => (await db.select().from(schema.events).where(eq(schema.events.id, eventId)))[0].title).toBe(`${title} moved`);
    // The page has the answer: until then it would undo the next choice in the form.
    await expect(staff.page.getByRole("heading", { level: 1, name: `${title} moved` })).toBeVisible();

    // Hidden, shared by link, then listed (MED-19). It was seeded public.
    const visitorContext = await browser.newContext();
    const visitor = await visitorContext.newPage();
    const inSearch = visitor.getByRole("link", { name: `${title} moved` });
    const mapHasIt = async () => (await (await visitor.request.get("/api/events/in-area?bbox=8,38,10,39")).text()).includes(eventId);
    const showTo = async (choice: string, stored: string) => {
      await staff.page.getByRole("radio", { name: choice }).check();
      await staff.page.getByRole("button", { name: "Save changes" }).click();
      await expect.poll(async () => (await db.select().from(schema.events).where(eq(schema.events.id, eventId)))[0].visibility).toBe(stored);
    };
    await showTo("Private", "private");
    await expect(staff.page.getByText(/ · Private$/)).toBeVisible();
    await expect(staff.page.getByRole("button", { name: "Share link" })).toHaveCount(0);
    await visitor.goto(`/events/${eventId}`);
    await expect(visitor.getByRole("heading", { name: "We couldn't find that event" })).toBeVisible();
    await expect(visitor).not.toHaveTitle(new RegExp(tag));
    await visitor.goto(`/events?q=${tag}`);
    await expect(visitor.getByRole("main")).toBeVisible();
    await expect(inSearch).toHaveCount(0);
    expect(await mapHasIt()).toBe(false);

    await showTo("Link only", "link");
    await expect(staff.page.getByRole("button", { name: "Share link" })).toBeVisible();
    await visitor.goto(`/events/${eventId}`);
    await expect(visitor.getByRole("link", { name: "Sign in to book" })).toBeVisible();
    await visitor.goto(`/events?q=${tag}`);
    await expect(inSearch).toHaveCount(0);
    expect(await mapHasIt()).toBe(false);

    await showTo("Public", "public");
    await visitor.reload();
    await expect(inSearch).toBeVisible();
    expect(await mapHasIt()).toBe(true);
    await visitorContext.close();

    // The form for a new one starts private.
    await staff.page.goto("/partner/events/new");
    await expect(staff.page.getByRole("radio", { name: "Private" })).toBeChecked();

    // Paused by an admin: nothing new, but guests already booked can still come in.
    await db.update(schema.organizations).set({ pausedAt: new Date() }).where(eq(schema.organizations.id, organizationId));
    await staff.page.goto("/partner/events");
    await expect(staff.page.getByText(/Meda has paused this account/)).toBeVisible();
    await expect(staff.page.getByRole("link", { name: "Add event" })).toHaveCount(0);
    await staff.page.goto(`/partner/events/${eventId}/check-in`);
    await staff.page.getByRole("button", { name: "Check in Derartu Tulu" }).click();
    await expect.poll(async () => (await db.select().from(schema.bookings).where(eq(schema.bookings.eventId, eventId)))[0].checkedInAt).not.toBeNull();

    // The owner sees the deal, and removing staff takes effect at once.
    const owner = await as(people.owner);
    // Any setting is two presses away: Settings, then its line (MED-84).
    await owner.page.goto("/partner");
    const openSetting = async (name: RegExp) => {
      await owner.page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: "Settings" }).click();
      await owner.page.getByRole("main").getByRole("link", { name }).click();
    };
    await openSetting(/^Your deal/);
    await expect(owner.page.getByRole("heading", { level: 1, name: "Your deal" })).toBeVisible();
    await openSetting(/^Staff/);
    await expect(owner.page.getByRole("heading", { level: 1, name: "Staff" })).toBeVisible();
    // Signing in saved the name below over the seeded one.
    const removeStaff = `Remove Name ${people.staff}`;
    await openRow(owner.page.getByRole("listitem").filter({ hasText: `Name ${people.staff}` }));
    await owner.page.getByText("Remove", { exact: true }).click();
    await owner.page.getByRole("button", { name: removeStaff }).click();
    await expect(owner.page.getByRole("button", { name: removeStaff })).toHaveCount(0);
    await staff.page.goto("/partner/events");
    await expect(staff.page.getByText("This page could not be found.")).toBeVisible();

    // A regular account can't open any of it.
    const regular = await as(people.regular);
    for (const path of ["/partner", "/partner/bookings", "/partner/settings", `/partner/events/${eventId}`]) {
      await regular.page.goto(path);
      await expect(regular.page.getByText("This page could not be found."), path).toBeVisible();
    }

    for (const { context } of [staff, owner, regular]) await context.close();
    await db.delete(schema.events).where(eq(schema.events.id, eventId));
    await db.delete(schema.organizations).where(eq(schema.organizations.id, organizationId));
    await db.delete(schema.users).where(inArray(schema.users.id, Object.values(people)));
  });

  test("a partner books a guest without an account, checks them in, and never overfills (MED-34)", async ({ browser }) => {
    test.slow();
    const { db, schema } = database;
    const tag = randomUUID().slice(0, 8);
    const staffId = `staff-${tag}`;
    const [{ id: organizationId }] = await db
      .insert(schema.organizations)
      .values({ name: `Pitch ${tag}`, dealAmountSantim: 500_000, dealPeriod: "month" })
      .returning({ id: schema.organizations.id });
    await addPeople(db, staffId);
    await db.insert(schema.organizationMembers).values({ userId: staffId, organizationId, role: "manager" });
    // Already under way: guests can still walk in.
    const startsAt = new Date(Date.now() - 10 * 60 * 1000);
    const [{ id: eventId }] = await db
      .insert(schema.events)
      .values({ title: `Evening game ${tag}`, kind: "5-a-side", venue: "Bole pitch", area: "Bole", latitude: 8.9935, longitude: 38.7861, startsAt, durationMinutes: 90, priceSantim: 0, capacity: 4, organizerId: `owner-${tag}`, organizationId, visibility: "private" })
      .returning({ id: schema.events.id });
    const context = await browser.newContext();
    await signInAs(context, { id: staffId, name: "Dawit Staff", email: `${staffId}@example.com` });
    const page = await context.newPage();

    await page.goto(`/partner/events/${eventId}`);
    await page.getByRole("link", { name: "Add a booking" }).click();
    await page.getByLabel("Guest's name").fill("Kebede Worku");
    await page.getByLabel("Spots", { exact: true }).fill("5");
    await page.getByLabel("Phone (optional)").fill("0911 23 45 67");
    await page.getByRole("button", { name: "Add booking" }).click();
    await expect(latestToast(page)).toHaveText("Only 4 spots are left.");
    await expect(page.getByLabel("Guest's name")).toHaveValue("Kebede Worku");
    await page.getByLabel("Spots", { exact: true }).fill("2");
    await page.getByRole("button", { name: "Add booking" }).click();
    await expect(toast(page, "Kebede Worku is booked for 2 spots.")).toBeVisible();
    // The form stays for the next caller, and the way back leads to the event.
    await expect(page.getByText("2 of 4 booked")).toBeVisible();
    await expect(page.getByLabel("Guest's name")).toHaveValue("");
    await page.getByRole("link", { name: `Evening game ${tag}` }).click();
    await expect(page.getByRole("heading", { name: "2 of 4 spots booked" })).toBeVisible();

    const row = page.getByRole("main").getByRole("listitem").filter({ hasText: "Kebede Worku" });
    await openRow(row);
    await expect(row.getByRole("link", { name: "0911 234 567" })).toBeVisible();
    await row.getByText("Change", { exact: true }).click();
    await row.getByLabel("Spots").fill("4");
    await row.getByRole("button", { name: "Save spots" }).click();
    await expect(page.getByRole("heading", { name: "4 of 4 spots booked" })).toBeVisible();

    await page.goto(`/partner/events/${eventId}/check-in`);
    await page.getByRole("button", { name: "Check in Kebede Worku" }).click();
    await expect(toast(page, "Kebede Worku is in · 4 spots")).toBeVisible();
    await page.goto(`/partner/events/${eventId}`);
    await openRow(row);
    await row.getByText("Change", { exact: true }).click();
    await expect(row.getByRole("button", { name: "Save spots" })).toBeVisible();
    await expect(row.getByRole("button", { name: /^Cancel/ })).toHaveCount(0);
    await page.goto("/partner/guests");
    await expect(page.getByRole("main").getByRole("listitem").filter({ hasText: "Kebede Worku" })).toContainText("1 booking");

    // Found by phone, corrected, then erased when he asks (MED-36).
    await page.getByRole("searchbox", { name: "Find a guest by name or phone" }).fill("0999");
    await page.getByRole("button", { name: "Search" }).click();
    await expect(page.getByRole("heading", { name: /No guest matches/ })).toBeVisible();
    await page.getByRole("searchbox", { name: "Find a guest by name or phone" }).fill("0911 23");
    await page.getByRole("button", { name: "Search" }).click();
    await page.getByRole("link", { name: "Kebede Worku" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Kebede Worku");
    await expect(page.getByRole("listitem").filter({ hasText: `Evening game ${tag}` })).toContainText("Checked in");
    const guestUrl = page.url();
    await page.getByText("Change details").click();
    await page.getByLabel("Notes (optional)").fill("Prefers the far pitch");
    await page.getByRole("button", { name: "Save details" }).click();
    await expect(toast(page, "Saved.")).toBeVisible();
    await expect(page.getByRole("paragraph").filter({ hasText: "Prefers the far pitch" })).toBeVisible();

    // Paused: the booking that's there can go, but nothing new can come in.
    await db.update(schema.bookings).set({ checkedInAt: null }).where(eq(schema.bookings.eventId, eventId));
    await db.update(schema.organizations).set({ pausedAt: new Date() }).where(eq(schema.organizations.id, organizationId));
    await page.goto(`/partner/events/${eventId}`);
    await expect(page.getByText("Add a booking")).toHaveCount(0);
    await openRow(row);
    await row.getByText("Change", { exact: true }).click();
    await row.getByRole("button", { name: "Cancel Kebede Worku's booking" }).click();
    await expect(page.getByRole("heading", { name: "0 of 4 spots booked" })).toBeVisible();
    await expect(row.getByText("Cancelled", { exact: true })).toBeVisible();

    await page.goto(guestUrl);
    await page.getByText("Erase their details").click();
    await page.getByRole("button", { name: "Erase Kebede Worku's details" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Details erased");
    await expect(page.getByRole("listitem").filter({ hasText: `Evening game ${tag}` })).toContainText("Cancelled");
    await expect(page.getByText("Prefers the far pitch")).toHaveCount(0);

    await context.close();
    await db.delete(schema.events).where(eq(schema.events.id, eventId));
    await db.delete(schema.organizations).where(eq(schema.organizations.id, organizationId));
    await db.delete(schema.users).where(eq(schema.users.id, staffId));
  });

  test("a partner sets up a recurring event once and gets every date (MED-53)", async ({ browser }) => {
    test.slow();
    const { db, schema } = database;
    const tag = randomUUID().slice(0, 8);
    const ownerId = `owner-${tag}`;
    const [{ id: organizationId }] = await db
      .insert(schema.organizations)
      .values({ name: `Pitch ${tag}`, dealAmountSantim: 500_000, dealPeriod: "month" })
      .returning({ id: schema.organizations.id });
    await addPeople(db, ownerId);
    await db.insert(schema.organizationMembers).values({ userId: ownerId, organizationId, role: "owner" });
    const context = await browser.newContext();
    await context.route(/tile\.openstreetmap\.org/, (route) => route.fulfill({ status: 204 }));
    await signInAs(context, { id: ownerId, name: "Sara Owner", email: `${ownerId}@example.com` });
    const page = await context.newPage();

    await withFlagToItself(database, "recurring_events", async () => {
      await page.goto("/partner/events/new");
      await expect(page.getByLabel("Start time (EAT)")).toBeVisible();
      await expect(page.getByLabel("Repeats")).toHaveCount(0);

      await db.update(schema.featureFlags).set({ enabled: true }).where(eq(schema.featureFlags.key, "recurring_events"));
      await page.reload();
      await page.getByLabel("Name", { exact: true }).fill(`Weeknight ${tag}`);
      await page.getByLabel("Type").selectOption("5-a-side");
      await page.getByLabel("Venue", { exact: true }).fill("Bole pitch");
      await page.getByLabel("Area").fill("Bole");
      await page.getByText("Enter coordinates instead").click();
      await page.getByLabel("Latitude").fill("8.9935");
      await page.getByLabel("Longitude").fill("38.7861");
      // December 19, 2099 is a Saturday, so the first date is the Tuesday after it.
      await page.getByLabel("Date", { exact: true }).fill("2099-12-19");
      await page.getByLabel("Start time (EAT)").fill("18:00");
      await page.getByLabel("Repeats").selectOption("weekly");
      await page.getByLabel("Ends").selectOption("on");
      await page.getByLabel("Last day").fill("2099-12-31");
      await page.getByRole("button", { name: "Add event" }).click();
      await expect(page.getByText("Pick at least one day.")).toBeVisible();
      await expect(page.getByLabel("Repeats")).toHaveValue("weekly");
      await expect(page.getByLabel("Last day")).toHaveValue("2099-12-31");
      await page.getByRole("checkbox", { name: "Tuesday" }).check();
      await page.getByRole("checkbox", { name: "Thursday" }).check();
      await page.getByRole("button", { name: "Add event" }).click();
      await expect(page).toHaveURL(/\/partner\/events\/[0-9a-f-]{36}$/);
      await expect(page.getByText(/Every Tuesday and Thursday, until Dec 31, 2099/)).toBeVisible();
      // Starting far ahead, only its first date exists so far.
      const dates = await db.select({ startsAt: schema.events.startsAt }).from(schema.events).where(eq(schema.events.organizationId, organizationId));
      expect(dates.map(({ startsAt }) => startsAt.toISOString())).toEqual(["2099-12-22T15:00:00.000Z"]);

      await openSection(page, "More");
      await page.getByRole("link", { name: "See all its dates" }).click();
      await expect(page.getByRole("heading", { name: `Weeknight ${tag}` })).toBeVisible();
      await expect(page.getByRole("link", { name: `Weeknight ${tag}` })).toHaveCount(1);
      await page.getByRole("link", { name: "Past", exact: true }).click();
      await expect(page).toHaveURL(/view=past&series=/);
      await expect(page.getByRole("heading", { name: "No past events yet" })).toBeVisible();
    });

    await context.close();
    await db.delete(schema.events).where(eq(schema.events.organizationId, organizationId));
    await db.delete(schema.eventSeries).where(eq(schema.eventSeries.organizationId, organizationId));
    await db.delete(schema.organizations).where(eq(schema.organizations.id, organizationId));
    await db.delete(schema.users).where(eq(schema.users.id, ownerId));
  });

  test("a partner reads a week hour by hour, or day by day on a phone (MED-56)", async ({ browser, isMobile }) => {
    const { db, schema } = database;
    const tag = randomUUID().slice(0, 8);
    const ownerId = `owner-${tag}`;
    const [{ id: organizationId }] = await db
      .insert(schema.organizations)
      .values({ name: `Pitch ${tag}`, dealAmountSantim: 500_000, dealPeriod: "month" })
      .returning({ id: schema.organizations.id });
    await addPeople(db, ownerId);
    await db.insert(schema.organizationMembers).values({ userId: ownerId, organizationId, role: "owner" });
    const game = { kind: "5-a-side", venue: "Bole pitch", area: "Bole", latitude: 8.99, longitude: 38.78, durationMinutes: 60, priceSantim: 0, capacity: 10, organizerId: ownerId, organizationId } as const;
    // Wednesday, December 23, 2099, from 6 and 7 PM in Addis Ababa.
    await db.insert(schema.events).values([
      { ...game, title: "Near pitch", startsAt: new Date("2099-12-23T15:00:00Z") },
      { ...game, title: "Far pitch", startsAt: new Date("2099-12-23T15:00:00Z") },
      { ...game, title: "Late game", startsAt: new Date("2099-12-23T16:00:00Z") },
    ]);
    const context = await browser.newContext();
    await signInAs(context, { id: ownerId, name: "Sara Owner", email: `${ownerId}@example.com` });
    const page = await context.newPage();

    await page.goto("/partner?month=2099-12");
    // Phones keep the choices behind one button.
    if (isMobile) await page.getByLabel(/^What to show: Month/).click();
    await page.getByRole("navigation", { name: "What to show" }).getByRole("link", { name: "Week" }).click();
    await expect(page.getByRole("heading", { name: /Nov 30/ })).toBeVisible();
    await page.goto("/partner?week=2099-12-23");
    await expect(page.getByRole("heading", { name: /Dec 21/ })).toBeVisible();
    const boxes = await Promise.all(["Near pitch", "Far pitch", "Late game"].map((name) => page.getByRole("link", { name }).boundingBox()));
    const [near, far, late] = boxes.map((box) => box ?? { x: 0, y: 0, width: 0, height: 0 }).toSorted((a, b) => a.y - b.y || a.x - b.x);
    if (isMobile) {
      await expect(page.getByText("Nothing scheduled").first()).toBeVisible();
      expect(far.y).toBeGreaterThanOrEqual(near.y + near.height);
    } else {
      // Two at once stand side by side, and the next hour starts below both.
      expect(far.y).toBeCloseTo(near.y, 0);
      expect(far.x).toBeGreaterThanOrEqual(near.x + near.width);
      expect(late.y).toBeGreaterThanOrEqual(near.y + near.height);
      // A tablet lists the days, so each one is written out.
      await page.setViewportSize({ width: 800, height: 900 });
      expect((await page.getByText("Wed, Dec 23", { exact: true }).boundingBox())?.width).toBeGreaterThan(50);
    }
    await page.getByRole("link", { name: "Late game" }).click();
    await openSection(page, "Time, place and price");
    await expect(page.getByRole("textbox", { name: "Name", exact: true })).toHaveValue("Late game");

    await context.close();
    await db.delete(schema.events).where(eq(schema.events.organizationId, organizationId));
    await db.delete(schema.organizations).where(eq(schema.organizations.id, organizationId));
    await db.delete(schema.users).where(eq(schema.users.id, ownerId));
  });

  test("a partner changes the later dates of a series, then cancels them (MED-54)", async ({ browser }) => {
    test.slow();
    const { db, schema } = database;
    const tag = randomUUID().slice(0, 8);
    const [ownerId, guestId] = [`owner-${tag}`, `guest-${tag}`];
    const [{ id: organizationId }] = await db
      .insert(schema.organizations)
      .values({ name: `Pitch ${tag}`, dealAmountSantim: 500_000, dealPeriod: "month" })
      .returning({ id: schema.organizations.id });
    await addPeople(db, ownerId, guestId);
    await db.insert(schema.organizationMembers).values({ userId: ownerId, organizationId, role: "owner" });
    const details = { organizationId, title: `Weeknight ${tag}`, kind: "5-a-side", venue: "Bole pitch", area: "Bole", latitude: 8.9935, longitude: 38.7861, durationMinutes: 90, priceSantim: 0, capacity: 10, visibility: "private", payment: "online" } as const;
    // Four Tuesdays from December 1, 2099, with a guest on the third.
    const [{ id: seriesId }] = await db
      .insert(schema.eventSeries)
      .values({ ...details, repeats: "weekly", intervalWeeks: 1, weekdays: [2], startsOn: "2099-12-01", maxDates: 4, startTime: "18:00" })
      .returning({ id: schema.eventSeries.id });
    const days = ["2099-12-01", "2099-12-08", "2099-12-15", "2099-12-22"];
    const rows = await db
      .insert(schema.events)
      .values(days.map((day) => ({ ...details, organizerId: ownerId, seriesId, seriesDate: day, startsAt: new Date(`${day}T15:00:00Z`) })))
      .returning({ id: schema.events.id });
    await db.insert(schema.bookings).values({ eventId: rows[2].id, userId: guestId, spots: 1, status: "confirmed" });

    const context = await browser.newContext();
    await context.route(/tile\.openstreetmap\.org/, (route) => route.fulfill({ status: 204 }));
    await signInAs(context, { id: ownerId, name: "Sara Owner", email: `${ownerId}@example.com` });
    const page = await context.newPage();
    const dates = async () => {
      const all = await db.select({ startsAt: schema.events.startsAt, cancelledAt: schema.events.cancelledAt }).from(schema.events).where(eq(schema.events.organizationId, organizationId));
      return all.filter((row) => !row.cancelledAt).map((row) => row.startsAt.toISOString().slice(0, 16)).sort();
    };

    await withFlagToItself(database, "recurring_events", async () => {
      await db.update(schema.featureFlags).set({ enabled: true }).where(eq(schema.featureFlags.key, "recurring_events"));
      await page.goto(`/partner/events/${rows[1].id}`);
      const details = await openSection(page, "Time, place and price");
      await details.getByRole("radio", { name: "This and later dates" }).check();
      await page.getByLabel("Start time (EAT)").fill("19:00");
      await page.getByRole("button", { name: "Save changes" }).click();
      await expect(page).toHaveURL(new RegExp(`/partner/events\\?series=${seriesId}$`));
      expect(await dates()).toEqual(["2099-12-01T15:00", "2099-12-08T16:00", "2099-12-15T16:00", "2099-12-22T16:00"]);

      // Thursdays instead: the booked Tuesday stays, to move or cancel by itself.
      await page.goto(`/partner/events/${rows[1].id}`);
      await openSection(page, "Time, place and price");
      await details.getByRole("radio", { name: "This and later dates" }).check();
      await page.getByRole("checkbox", { name: "Tuesday" }).uncheck();
      await page.getByRole("checkbox", { name: "Thursday" }).check();
      await page.getByRole("button", { name: "Save changes" }).click();
      const leftOver = page.getByRole("region", { name: "Dates to move or cancel" });
      await expect(leftOver.getByRole("link")).toHaveCount(1);
      // Starting far ahead, only the first of the new dates exists so far.
      expect(await dates()).toEqual(["2099-12-01T15:00", "2099-12-10T16:00", "2099-12-15T16:00"]);
      await leftOver.getByRole("link").click();
      await expect(page.getByText(/This date no longer follows its series/)).toBeVisible();
      await expect(page.getByRole("radio", { name: "This and later dates" })).toHaveCount(0);

      await page.goto(`/partner/events/${rows[0].id}`);
      await openSection(page, "More");
      const cancel = page.getByRole("region", { name: "Cancel this event" });
      await cancel.getByRole("radio", { name: "This and later dates" }).check();
      await cancel.getByRole("checkbox", { name: "I understand: cancel this and every later date for everyone" }).check();
      await cancel.getByRole("button", { name: "Cancel event" }).click();
      await expect(page.getByText("This event is cancelled. Guests have been told.")).toBeVisible();
      expect(await dates()).toEqual(["2099-12-10T16:00", "2099-12-15T16:00"]);
    });

    await context.close();
    await db.delete(schema.events).where(eq(schema.events.organizationId, organizationId));
    await db.delete(schema.eventSeries).where(eq(schema.eventSeries.organizationId, organizationId));
    await db.delete(schema.organizations).where(eq(schema.organizations.id, organizationId));
    await db.delete(schema.users).where(inArray(schema.users.id, [ownerId, guestId]));
  });

  test("a public series shows once in search, and its page links to the other dates (MED-55)", async ({ browser }) => {
    const { db, schema } = database;
    const tag = randomUUID().slice(0, 8);
    const ownerId = `owner-${tag}`;
    const [{ id: organizationId }] = await db
      .insert(schema.organizations)
      .values({ name: `Pitch ${tag}`, dealAmountSantim: 500_000, dealPeriod: "month" })
      .returning({ id: schema.organizations.id });
    await addPeople(db, ownerId);
    await db.insert(schema.organizationMembers).values({ userId: ownerId, organizationId, role: "owner" });
    const details = { organizationId, title: `Weeknight ${tag}`, kind: "5-a-side", venue: "Bole pitch", area: "Bole", latitude: 8.9935, longitude: 38.7861, durationMinutes: 90, priceSantim: 0, capacity: 10, visibility: "public", payment: "online" } as const;
    const [{ id: seriesId }] = await db
      .insert(schema.eventSeries)
      .values({ ...details, repeats: "weekly", intervalWeeks: 1, weekdays: [2], startsOn: "2099-12-01", maxDates: 3, startTime: "18:00" })
      .returning({ id: schema.eventSeries.id });
    const days = ["2099-12-01", "2099-12-08", "2099-12-15"];
    const rows = await db
      .insert(schema.events)
      .values(days.map((day) => ({ ...details, organizerId: ownerId, seriesId, seriesDate: day, startsAt: new Date(`${day}T15:00:00Z`) })))
      .returning({ id: schema.events.id });

    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(`/events?q=${encodeURIComponent(`Weeknight ${tag}`)}`);
    const cards = page.getByRole("link", { name: new RegExp(`Weeknight ${tag}`) });
    await expect(cards).toHaveCount(1);
    await cards.click();
    await expect(page).toHaveURL(new RegExp(`/events/${rows[0].id}$`));
    const others = page.getByRole("region", { name: "Other dates" });
    await expect(others.getByRole("link")).toHaveCount(2);
    await others.getByRole("link").first().click();
    await expect(page).toHaveURL(new RegExp(`/events/${rows[1].id}$`));

    await context.close();
    await db.delete(schema.events).where(eq(schema.events.organizationId, organizationId));
    await db.delete(schema.eventSeries).where(eq(schema.eventSeries.organizationId, organizationId));
    await db.delete(schema.organizations).where(eq(schema.organizations.id, organizationId));
    await db.delete(schema.users).where(eq(schema.users.id, ownerId));
  });

  test("a partner finds, notes, downloads and copies its events (MED-57)", async ({ browser }) => {
    const { db, schema } = database;
    const tag = randomUUID().slice(0, 8);
    const ownerId = `owner-${tag}`;
    const [{ id: organizationId }] = await db
      .insert(schema.organizations)
      .values({ name: `Pitch ${tag}`, dealAmountSantim: 500_000, dealPeriod: "month" })
      .returning({ id: schema.organizations.id });
    await addPeople(db, person(ownerId, "Sara Owner"));
    await db.insert(schema.organizationMembers).values({ userId: ownerId, organizationId, role: "owner" });
    const game = { kind: "5-a-side", area: "Bole", latitude: 8.99, longitude: 38.78, durationMinutes: 60, priceSantim: 0, capacity: 10, organizerId: ownerId, organizationId, visibility: "link" } as const;
    await db.insert(schema.events).values([
      { ...game, title: "=1+1 cup", venue: "Near pitch", startsAt: new Date("2099-12-23T15:00:00Z") },
      { ...game, title: "Training", venue: "Far pitch", startsAt: new Date("2099-12-24T15:00:00Z") },
    ]);
    const context = await browser.newContext();
    await context.route(/tile\.openstreetmap\.org/, (route) => route.fulfill({ status: 204 }));
    await signInAs(context, { id: ownerId, name: "Sara Owner" });
    const page = await context.newPage();

    await page.goto("/partner/events");
    await expect(page.getByRole("link", { name: "Training" })).toBeVisible();
    await page.getByRole("searchbox", { name: "Search by name or place" }).fill("near");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(page.getByRole("link", { name: "=1+1 cup" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Training" })).toHaveCount(0);

    await page.getByRole("link", { name: "=1+1 cup" }).click();
    await openSection(page, "Notes for your team");
    await page.getByRole("textbox", { name: "Notes about this event" }).fill("Bring bibs, and cones");
    await page.getByRole("button", { name: "Save notes" }).click();
    await expect(toast(page, "Notes saved.")).toBeVisible();
    await expect(page.getByText(/Last saved by Sara Owner/)).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Notes about this event" })).toHaveValue("Bring bibs, and cones");

    await openSection(page, "More");
    await page.getByRole("link", { name: "Duplicate" }).click();
    await expect(page.getByText(/^Copied from =1\+1 cup\./)).toBeVisible();
    await expect(page.getByLabel("Venue", { exact: true })).toHaveValue("Near pitch");
    await page.getByLabel("Date", { exact: true }).fill("2099-12-30");
    await page.getByRole("button", { name: "Add event" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "=1+1 cup" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Notes for your team" })).toContainText("None yet");

    await page.goto("/partner/events?q=near&from=2099-12-23&to=2099-12-30");
    await expect(page.getByRole("link", { name: "=1+1 cup" })).toHaveCount(2);
    const downloading = page.waitForEvent("download");
    await page.getByRole("link", { name: "Download as a spreadsheet" }).click();
    const file = await downloading;
    expect(file.suggestedFilename()).toMatch(/^events-.*\.csv$/);
    const rows = (await readFile(await file.path(), "utf8")).trimEnd().split("\r\n");
    expect(rows).toHaveLength(3);
    expect(rows[1]).toMatch(/^'=1\+1 cup,5-a-side,2099-12-23,18:00,60,Near pitch,.*"Bring bibs, and cones"$/);

    await context.close();
    await db.delete(schema.events).where(eq(schema.events.organizationId, organizationId));
    await db.delete(schema.organizations).where(eq(schema.organizations.id, organizationId));
    await db.delete(schema.users).where(eq(schema.users.id, ownerId));
  });

  test("a partner lists its pitches, and one never takes two events at once (MED-58)", async ({ browser, isMobile }) => {
    test.slow();
    const { db, schema } = database;
    const tag = randomUUID().slice(0, 8);
    const ownerId = `owner-${tag}`;
    const [{ id: organizationId }] = await db
      .insert(schema.organizations)
      .values({ name: `Pitch ${tag}`, dealAmountSantim: 500_000, dealPeriod: "month" })
      .returning({ id: schema.organizations.id });
    await addPeople(db, person(ownerId, "Sara Owner"));
    await db.insert(schema.organizationMembers).values({ userId: ownerId, organizationId, role: "owner" });
    const context = await browser.newContext();
    await context.route(/tile\.openstreetmap\.org/, (route) => route.fulfill({ status: 204 }));
    await signInAs(context, { id: ownerId, name: "Sara Owner" });
    const page = await context.newPage();

    await page.goto("/partner/settings/pitches");
    const pitches = page.getByRole("region", { name: "Pitches and rooms" });
    for (const name of ["Near pitch", "Far pitch"]) {
      await pitches.getByLabel("Name of a pitch or room").fill(name);
      await pitches.getByRole("button", { name: "Add", exact: true }).click();
      await expect(toast(page, `${name} added.`)).toBeVisible();
    }
    await pitches.getByLabel("Name of a pitch or room").fill("near PITCH");
    await pitches.getByRole("button", { name: "Add", exact: true }).click();
    await expect(toast(page, "already have one with that name")).toBeVisible();

    const spaces = await db.select().from(schema.organizationSpaces).where(eq(schema.organizationSpaces.organizationId, organizationId));
    const near = spaces.find((space) => space.name === "Near pitch")!.id;
    const [{ id: rentalId }] = await db
      .insert(schema.events)
      .values({ title: "Whole pitch rental", kind: "5-a-side", venue: "Bole pitch", area: "Bole", latitude: 8.99, longitude: 38.78, startsAt: new Date("2099-12-23T15:00:00Z"), durationMinutes: 90, priceSantim: 0, capacity: 14, organizerId: ownerId, organizationId, visibility: "private", spaceId: near })
      .returning({ id: schema.events.id });

    // Two people copy it to the same evening and save at the same moment.
    const other = await context.newPage();
    for (const screen of [page, other]) {
      await screen.goto(`/partner/events/new?copy=${rentalId}`);
      await expect(screen.getByLabel("Pitch or room")).toHaveValue(near);
      await screen.getByLabel("Date", { exact: true }).fill("2099-12-30");
    }
    await Promise.all([page, other].map((screen) => screen.getByRole("button", { name: "Add event" }).click()));
    const added = (screen: typeof page) => screen.getByRole("heading", { level: 1, name: "Whole pitch rental" });
    const refused = (screen: typeof page) => screen.getByText(/^Near pitch is taken by Whole pitch rental: /);
    for (const screen of [page, other]) await expect(added(screen).or(refused(screen))).toBeVisible();
    expect((await added(page).count()) + (await added(other).count())).toBe(1);

    const loser = (await refused(page).count()) > 0 ? page : other;
    await loser.getByLabel("Pitch or room").selectOption("Far pitch");
    await loser.getByRole("button", { name: "Add event" }).click();
    await expect(added(loser)).toBeVisible();
    await expect(loser.getByText(/^Far pitch · /)).toBeVisible();

    await page.goto("/partner?week=2099-12-30");
    await expect(page.getByRole("link", { name: /Whole pitch rental/ })).toHaveCount(2);
    if (isMobile) await page.getByLabel(/^What to show: Week/).click();
    await page.getByRole("navigation", { name: "Pitch or room" }).getByRole("link", { name: "Far pitch" }).click();
    await expect(page.getByRole("link", { name: /Whole pitch rental/ })).toHaveCount(1);

    await page.goto("/partner/settings/pitches");
    await pitches.getByText("Rename or retire").last().click();
    await pitches.getByRole("button", { name: "Retire Near pitch" }).click();
    await expect(toast(page, "2 events are still coming up there")).toBeVisible();

    await context.close();
    await db.delete(schema.events).where(eq(schema.events.organizationId, organizationId));
    await db.delete(schema.organizations).where(eq(schema.organizations.id, organizationId));
    await db.delete(schema.users).where(eq(schema.users.id, ownerId));
  });

  test("the owner sets a pitch's rate, hours and closures, and nothing goes on a closed one (MED-60)", async ({ browser }) => {
    const { db, schema } = database;
    const tag = randomUUID().slice(0, 8);
    const ownerId = `owner-${tag}`;
    const [{ id: organizationId }] = await db
      .insert(schema.organizations)
      .values({ name: `Hours ${tag}`, dealAmountSantim: 500_000, dealPeriod: "month" })
      .returning({ id: schema.organizations.id });
    await addPeople(db, person(ownerId, "Sara Owner"));
    await db.insert(schema.organizationMembers).values({ userId: ownerId, organizationId, role: "owner" });
    const [{ id: near }] = await db.insert(schema.organizationSpaces).values({ organizationId, name: "Near pitch" }).returning({ id: schema.organizationSpaces.id });
    const context = await browser.newContext();
    await context.route(/tile\.openstreetmap\.org/, (route) => route.fulfill({ status: 204 }));
    await signInAs(context, { id: ownerId, name: "Sara Owner" });
    const page = await context.newPage();

    await page.goto("/partner/settings/place");
    const place = page.getByRole("region", { name: "Where you are" });
    await place.getByLabel("Area").fill("Bole");
    await place.getByRole("button", { name: "Save" }).click();
    await expect(place.getByText("Drop a pin on the map.")).toBeVisible();
    await expect(place.getByLabel("Area")).toHaveValue("Bole");
    await place.locator("summary").click();
    await place.getByLabel("Latitude").fill("8.99");
    await place.getByLabel("Longitude").fill("38.78");
    await place.getByRole("button", { name: "Save" }).click();
    await expect(toast(page, "Saved.")).toBeVisible();
    // Closed, so the next "Saved." is a new one.
    await latestToast(page).getByRole("button").click();
    await expect(toast(page, "Saved.")).toHaveCount(0);

    await page.goto("/partner/settings/pitches");
    await page.getByRole("link", { name: "Hours, rate and closures of Near pitch" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Near pitch" })).toBeVisible();
    await page.getByLabel("Price for an hour (ETB)").fill("1500");
    await page.getByLabel("Monday: opens").fill("06:00");
    await page.getByRole("button", { name: "Save rate and hours" }).click();
    await expect(page.getByText("Fill in both times, or leave both empty.")).toBeVisible();
    await page.getByLabel("Monday: closes").fill("00:00");
    await page.getByRole("button", { name: "Use Monday's hours every day" }).click();
    await page.getByRole("button", { name: "Save rate and hours" }).click();
    await expect(toast(page, "Saved.")).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Sunday: closes")).toHaveValue("00:00");

    const closures = page.getByRole("region", { name: "Closures" });
    await closures.getByLabel("What for").fill("New turf");
    const [from, until] = [closures.getByRole("group", { name: "From" }), closures.getByRole("group", { name: "Until" })];
    await from.getByLabel("Date").fill("2099-12-23");
    await from.getByLabel("Time").fill("08:00");
    await until.getByLabel("Date").fill("2099-12-24");
    await until.getByLabel("Time").fill("20:00");
    await closures.getByRole("button", { name: "Close the pitch" }).click();
    await expect(closures.getByText(/Wed, Dec 23, 8:00\sAM to Thu, Dec 24, 8:00\sPM/)).toBeVisible();

    const [{ id: eventId }] = await db
      .insert(schema.events)
      .values({ title: "Office league", kind: "5-a-side", venue: "Bole pitch", area: "Bole", latitude: 8.99, longitude: 38.78, startsAt: new Date("2099-12-30T15:00:00Z"), durationMinutes: 90, priceSantim: 0, capacity: 14, organizerId: ownerId, organizationId, visibility: "private", spaceId: near })
      .returning({ id: schema.events.id });
    await page.goto(`/partner/events/new?copy=${eventId}`);
    await page.getByLabel("Date", { exact: true }).fill("2099-12-24");
    await page.getByRole("button", { name: "Add event" }).click();
    await expect(page.getByText(/^Near pitch is closed until Thu, Dec 24, 8:00\sPM: New turf/)).toBeVisible();

    await page.goto(`/partner/settings/pitches/${near}`);
    await closures.getByRole("button", { name: /^Remove the closure for New turf/ }).click();
    await expect(closures.getByText("No closures planned.")).toBeVisible();

    await context.close();
    await db.delete(schema.events).where(eq(schema.events.organizationId, organizationId));
    await db.delete(schema.organizations).where(eq(schema.organizations.id, organizationId));
    await db.delete(schema.users).where(eq(schema.users.id, ownerId));
  });

  test("the owner writes down an expense and other income, and a receptionist can't see them (MED-62)", async ({ browser }) => {
    const { db, schema } = database;
    const tag = randomUUID().slice(0, 8);
    const [ownerId, staffId] = [`owner-${tag}`, `staff-${tag}`];
    const [{ id: organizationId }] = await db.insert(schema.organizations).values({ name: `Ledger ${tag}`, dealAmountSantim: 500_000, dealPeriod: "month" }).returning({ id: schema.organizations.id });
    await addPeople(db, person(ownerId, "Sara Owner"), person(staffId, "Dawit Staff"));
    await db.insert(schema.organizationMembers).values([
      { userId: ownerId, organizationId, role: "owner" },
      { userId: staffId, organizationId, role: "receptionist" },
    ]);
    await db.insert(schema.organizationSpaces).values({ organizationId, name: "Near pitch" });
    const context = await browser.newContext();
    await signInAs(context, { id: ownerId, name: "Sara Owner" });
    const page = await context.newPage();

    await page.goto("/partner");
    await page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: "Reports" }).click();
    await page.getByRole("navigation", { name: "Reports" }).getByRole("link", { name: "Money" }).click();
    await page.getByRole("link", { name: "Write down an expense" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Add an expense" })).toBeVisible();
    await page.getByLabel("What for").selectOption("Electricity");
    await page.getByLabel("Pitch (optional)").selectOption("Near pitch");
    await page.getByRole("button", { name: "Save" }).click();
    // What was picked stays after a refused try.
    await expect(page.getByText("Enter an amount in ETB, like 150 or 150.50.")).toBeVisible();
    await expect(page.getByLabel("What for")).toHaveValue("electricity");
    await page.getByLabel("Amount (ETB)").fill("4200");
    await page.getByRole("button", { name: "Save" }).click();
    const list = page.getByRole("region", { name: "Expenses and other income" });
    await expect(list.getByRole("listitem")).toHaveText([/^Electricity, Near pitch.*4,200 ETB/]);

    await page.getByRole("link", { name: "Add income" }).click();
    await page.getByLabel("What for").selectOption("Tournaments");
    await page.getByLabel("Amount (ETB)").fill("5000");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(list.getByRole("listitem")).toHaveCount(2);
    const left = page.getByRole("heading", { level: 1, name: /^Left over/ });
    await expect(left).toContainText(" 800 ETB");
    await openRow(list.getByRole("listitem").filter({ hasText: "Electricity" }));
    await list.getByRole("button", { name: "Remove Electricity, 4,200 ETB" }).click();
    await expect(list.getByRole("listitem")).toHaveCount(1);
    await expect(left).toContainText(" 5,000 ETB");
    await context.close();

    const staffContext = await browser.newContext();
    await signInAs(staffContext, { id: staffId, name: "Dawit Staff" });
    const staff = await staffContext.newPage();
    await staff.goto("/partner");
    await expect(staff.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: "Guests" })).toBeVisible();
    await expect(staff.getByRole("link", { name: "Reports" })).toHaveCount(0);
    for (const [path, heading] of [["/partner/money", "Expenses and other income"], ["/partner/reports", "Bookings and guests"]]) {
      await staff.goto(path);
      await expect(staff.getByRole("heading", { name: heading })).toHaveCount(0);
    }
    await staffContext.close();
  });

  test("the owner reads a report of some days, narrows it to a pitch and downloads it (MED-63)", async ({ browser }) => {
    const { db, schema } = database;
    const tag = randomUUID().slice(0, 8);
    const ownerId = `owner-${tag}`;
    const [{ id: organizationId }] = await db.insert(schema.organizations).values({ name: `Figures ${tag}`, dealAmountSantim: 500_000, dealPeriod: "month" }).returning({ id: schema.organizations.id });
    await addPeople(db, person(ownerId, "Sara Owner"));
    await db.insert(schema.organizationMembers).values({ userId: ownerId, organizationId, role: "owner" });
    const createdAt = new Date("2026-01-01T00:00:00Z");
    const [near, far] = await db
      .insert(schema.organizationSpaces)
      .values(["Near pitch", "Far pitch"].map((name) => ({ organizationId, name, createdAt })))
      .returning({ id: schema.organizationSpaces.id });
    await db.insert(schema.spaceHours).values([near, far].map(({ id: spaceId }) => ({ spaceId, weekday: 4, opensMinute: 960, closesMinute: 1200 })));
    const [{ id: contactId }] = await db.insert(schema.organizationContacts).values({ organizationId, name: "Kebede Worku", phone: "+251911234567" }).returning({ id: schema.organizationContacts.id });
    // Thursday, February 5, 2026 from 6 PM, one hour on each pitch.
    const rental = { title: "Pitch booking", kind: "Pitch booking", isRental: true, venue: "Bole", area: "Bole", latitude: 8.99, longitude: 38.78, startsAt: new Date("2026-02-05T15:00:00Z"), durationMinutes: 60, capacity: 1, organizerId: ownerId, organizationId, visibility: "private" as const, payment: "direct" as const };
    const rentals = await db
      .insert(schema.events)
      .values([{ ...rental, spaceId: near.id, priceSantim: 150_000 }, { ...rental, spaceId: far.id, priceSantim: 120_000 }])
      .returning({ id: schema.events.id });
    const [{ id: bookingId }] = await db.insert(schema.bookings).values(rentals.map(({ id: eventId }) => ({ eventId, contactId, spots: 1, status: "confirmed" as const }))).returning({ id: schema.bookings.id });
    await db.insert(schema.directPayments).values({ eventId: rentals[0].id, bookingId, amountSantim: 50_000, method: "cash", createdAt: new Date("2026-02-05T16:00:00Z") });
    const context = await browser.newContext();
    await signInAs(context, { id: ownerId, name: "Sara Owner" });
    const page = await context.newPage();

    await page.goto("/partner/reports?from=2026-02-02&to=2026-02-08");
    const money = page.getByRole("region", { name: "Money" });
    const figure = (label: string) => money.getByText(label, { exact: true }).locator("xpath=following-sibling::dd");
    await expect(figure("Booked")).toHaveText("2,700 ETB");
    await expect(figure("Paid by guests")).toHaveText("500 ETB");
    await expect(figure("Still to pay")).toHaveText("2,200 ETB");
    await expect(page.getByRole("region", { name: "How full your pitches are" }).getByRole("listitem").first()).toHaveText(/25% · 2 of 8 hours/);
    await expect(page.getByText(/^Thursday is the busiest day, and most is played from 6\sPM\.$/)).toBeVisible();

    await page.getByLabel("Pitch or room").selectOption("Far pitch");
    await page.getByRole("button", { name: "Show", exact: true }).click();
    await expect(page.getByText("Only Far pitch")).toBeVisible();
    await expect(figure("Booked")).toHaveText("1,200 ETB");
    await expect(figure("Paid by guests")).toHaveText("0 ETB");
    const downloading = page.waitForEvent("download");
    await page.getByRole("region", { name: "Download" }).getByRole("link", { name: "Still to pay" }).click();
    const file = await downloading;
    expect(file.suggestedFilename()).toBe("unpaid-2026-02-02-2026-02-08.csv");
    const text = await readFile(await file.path(), "utf8");
    expect(text).toContain("2026-02-05,18:00,60,Pitch booking,Far pitch,Kebede Worku,0911 234 567,1,Confirmed,1200,0,1200");
    expect(text).not.toContain("Near pitch");
    await context.close();
  });

  test("the owner gives each person a role, and it decides what they see and change (MED-64)", async ({ browser }) => {
    test.slow();
    const { db, schema } = database;
    const tag = randomUUID().slice(0, 8);
    const [ownerId, staffId] = [`owner-${tag}`, `staff-${tag}`];
    const [{ id: organizationId }] = await db.insert(schema.organizations).values({ name: `Roles ${tag}`, dealAmountSantim: 500_000, dealPeriod: "month" }).returning({ id: schema.organizations.id });
    await addPeople(db, person(ownerId, "Sara Owner"), person(staffId, "Dawit Staff"));
    await db.insert(schema.organizationMembers).values([
      { userId: ownerId, organizationId, role: "owner" },
      { userId: staffId, organizationId, role: "manager" },
    ]);
    const game = { title: `Futsal ${tag}`, kind: "5-a-side", venue: "Bole pitch", area: "Bole", latitude: 8.99, longitude: 38.78, startsAt: new Date(Date.now() + 86_400_000), durationMinutes: 60, priceSantim: 0, capacity: 10, visibility: "private" as const, organizerId: ownerId, organizationId };
    const [{ id: eventId }] = await db.insert(schema.events).values(game).returning({ id: schema.events.id });
    await db.insert(schema.moneyEntries).values({ organizationId, kind: "expense", category: "water", amountSantim: 80_000, method: "cash", day: new Date().toISOString().slice(0, 10), recordedBy: ownerId });
    const as = async (id: string, name: string) => {
      const context = await browser.newContext();
      await signInAs(context, { id, name });
      return { context, page: await context.newPage() };
    };
    const owner = await as(ownerId, "Sara Owner");
    const { context, page: staff } = await as(staffId, "Dawit Staff");
    const menu = staff.getByRole("navigation", { name: "Workspace" }).getByRole("link");
    const missing = async (path: string) => {
      await staff.goto(path);
      await expect(staff.getByText("This page could not be found."), path).toBeVisible();
    };

    await staff.goto("/partner/money");
    await expect(menu).toHaveText(["Calendar", "Events", "Bookings", "Guests", "Money", "Settings"]);
    await expect(staff.getByRole("listitem").filter({ hasText: "Water" })).toBeVisible();
    await expect(staff.getByText(/^Left over/)).toHaveCount(0);
    await missing("/partner/reports");

    await owner.page.goto("/partner/settings/team");
    const row = owner.page.getByRole("region", { name: "Staff" }).getByRole("listitem").filter({ hasText: "Dawit Staff" });
    const seesReports = row.getByLabel("Can see the reports and totals");
    const change = async (role: string, pick?: () => Promise<void>) => {
      if (!(await row.getByRole("button", { name: "Save role" }).isVisible())) await openRow(row);
      await row.getByRole("radio", { name: role }).check();
      await pick?.();
      await row.getByRole("button", { name: "Save role" }).click();
    };
    await change("Manager", () => seesReports.check());
    await expect(row.getByText(/^Manager, sees the reports · /)).toBeVisible();
    await staff.goto("/partner/money");
    await expect(menu).toHaveText(["Calendar", "Events", "Bookings", "Guests", "Reports", "Settings"]);
    await expect(staff.getByRole("heading", { level: 1, name: /^Left over/ })).toBeVisible();

    // The event's screen was open while the role changed: saving there is refused.
    await staff.goto(`/partner/events/${eventId}`);
    await expect(staff.getByRole("heading", { name: "Pictures" })).toBeVisible();
    await change("Receptionist");
    await expect(seesReports).toBeHidden();
    await expect(row.getByText(/^Receptionist · /)).toBeVisible();
    await openSection(staff, "Time, place and price");
    await staff.getByLabel("Name", { exact: true }).fill("Changed");
    await staff.getByRole("button", { name: "Save changes" }).click();
    await expect(latestToast(staff)).toHaveAttribute("data-kind", "error");
    await staff.reload();
    await expect(menu).toHaveText(["Calendar", "Events", "Bookings", "Guests", "Settings"]);
    await expect(staff.getByRole("link", { name: "Check people in" })).toBeVisible();
    await expect(staff.getByRole("button", { name: "Save changes" })).toHaveCount(0);
    await expect(staff.getByRole("heading", { name: "Pictures" })).toHaveCount(0);
    for (const path of ["/partner/events/new", "/partner/money", "/partner/reports"]) await missing(path);

    await change("Accountant");
    await expect(row.getByText(/^Accountant · /)).toBeVisible();
    await staff.goto("/partner");
    await expect(staff).toHaveURL(/\/partner\/reports$/);
    await expect(menu).toHaveText(["Reports", "Settings"]);
    for (const path of ["/partner/events", "/partner/bookings", "/partner/guests"]) await missing(path);
    await staff.goto(`/partner/events/${eventId}`);
    await expect(staff.getByRole("heading", { name: "This event isn't yours" })).toBeVisible();
    expect((await db.select().from(schema.events).where(eq(schema.events.id, eventId)))[0].title).toBe(game.title);

    for (const opened of [owner.context, context]) await opened.close();
    await db.delete(schema.events).where(eq(schema.events.organizationId, organizationId));
    await db.delete(schema.organizations).where(eq(schema.organizations.id, organizationId));
    await db.delete(schema.users).where(inArray(schema.users.id, [ownerId, staffId]));
  });

  test("a receptionist books a free hour for a caller, takes a deposit, moves it and cancels it (MED-61)", async ({ browser }) => {
    const { db, schema } = database;
    const tag = randomUUID().slice(0, 8);
    const [ownerId, staffId] = [`owner-${tag}`, `staff-${tag}`];
    const [{ id: organizationId }] = await db
      .insert(schema.organizations)
      .values({ name: `Rentals ${tag}`, dealAmountSantim: 500_000, dealPeriod: "month", area: "Bole", latitude: 8.99, longitude: 38.78 })
      .returning({ id: schema.organizations.id });
    await addPeople(db, person(ownerId, "Sara Owner"), person(staffId, "Dawit Staff"));
    await db.insert(schema.organizationMembers).values([
      { userId: ownerId, organizationId, role: "owner" },
      { userId: staffId, organizationId, role: "receptionist" },
    ]);
    const spaces = await db
      .insert(schema.organizationSpaces)
      .values([{ organizationId, name: "Far pitch", hourlyRateSantim: 120_000 }, { organizationId, name: "Near pitch", hourlyRateSantim: 150_000 }])
      .returning({ id: schema.organizationSpaces.id });
    // Open from 4 PM to 9 PM every day.
    await db.insert(schema.spaceHours).values(spaces.flatMap(({ id: spaceId }) => [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ spaceId, weekday, opensMinute: 960, closesMinute: 1260 }))));
    const day = new Date(Date.now() + 7 * 24 * 3_600_000).toISOString().slice(0, 10);
    const context = await browser.newContext();
    await signInAs(context, { id: staffId, name: "Dawit Staff" });
    const page = await context.newPage();

    await page.goto(`/partner?day=${day}`);
    await expect(page.getByRole("link", { name: /^Book Far pitch at/ })).toHaveCount(5);
    await page.getByRole("link", { name: /^Book Near pitch at 6:00\sPM$/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Book a pitch" })).toBeVisible();
    const price = page.getByLabel("Price for the whole booking (ETB)");
    await expect(page.getByLabel("Starts at")).toHaveValue("18:00");
    await expect(price).toHaveValue("1500");
    await page.getByLabel("How long").selectOption({ label: "1 hour 30 min" });
    await expect(price).toHaveValue("2250");

    // What was typed and picked stays after a refused try.
    await page.getByLabel("Paid already?").selectOption("Cash");
    await page.getByLabel("Amount paid (ETB)").fill("5000");
    await page.getByRole("button", { name: "Book pitch" }).click();
    await expect(page.getByText("That's more than the price.")).toBeVisible();
    await expect(page.getByLabel("Pitch", { exact: true })).toHaveValue(spaces[1].id);
    await expect(page.getByLabel("How long")).toHaveValue("90");
    await expect(page.getByLabel("Paid already?")).toHaveValue("cash");
    await expect(page.getByLabel("Date")).toHaveValue(day);
    await page.getByLabel("Guest's name").fill("Kebede Worku");
    await page.getByLabel("Phone (optional)").fill("0911 234 567");
    await page.getByLabel("Amount paid (ETB)").fill("500");
    await page.getByRole("button", { name: "Book pitch" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Kebede Worku" })).toBeVisible();
    const payment = page.getByRole("region", { name: "Payment" });
    await expect(payment.getByText(/^Paid 500 ETB in cash\. 1,750 ETB still to pay\.$/)).toBeVisible();

    // Part of the rest, so there are two payments and still something to pay (MED-62).
    await payment.getByText("Add a payment").click();
    await expect(payment.getByLabel("Amount (ETB)")).toHaveValue("1750");
    await payment.getByLabel("Amount (ETB)").fill("750");
    await payment.getByLabel("Paid by").selectOption("Telebirr or mobile money");
    await payment.getByRole("button", { name: "Save payment" }).click();
    await expect(payment.getByText("Paid 1,250 ETB in all. 1,000 ETB still to pay.")).toBeVisible();
    await payment.getByRole("button", { name: "Undo Kebede Worku's payment of 750 ETB" }).click();
    await expect(payment.getByText(/^Paid 500 ETB in cash\. 1,750 ETB still to pay\.$/)).toBeVisible();

    // The hour is gone, and nobody can book over it.
    await page.goto(`/partner?day=${day}`);
    await expect(page.getByRole("link", { name: /Kebede Worku/ })).toBeVisible();
    await expect(page.getByText("1,750 ETB to pay").filter({ visible: true })).toHaveCount(1);
    await expect(page.getByRole("link", { name: /^Book Near pitch at 6:00\sPM$/ })).toHaveCount(0);
    await page.goto(`/partner/bookings/new?pitch=${spaces[1].id}&day=${day}&time=19:00`);
    await page.getByLabel("Guest's name").fill("Almaz");
    await page.getByRole("button", { name: "Book pitch" }).click();
    await expect(toast(page, /Near pitch .*Pitch booking/)).toBeVisible();

    await page.goto(`/partner?day=${day}`);
    await page.getByRole("link", { name: /Kebede Worku/ }).click();
    const change = await openSection(page, "Change the time or price");
    await change.getByLabel("Pitch", { exact: true }).selectOption({ label: "Far pitch" });
    await change.getByRole("button", { name: "Save changes" }).click();
    await expect(toast(page, "Saved.")).toBeVisible();
    await expect(change.getByLabel("Pitch", { exact: true })).toHaveValue(spaces[0].id);
    await expect(page.getByText("Pitch booking, Far pitch")).toBeVisible();

    const cancel = await openSection(page, "Cancel this booking");
    await cancel.getByRole("checkbox").check();
    await cancel.getByRole("button", { name: "Cancel booking" }).click();
    await expect(page.getByText(/^This booking is cancelled\./)).toBeVisible();
    const history = (await openSection(page, "History")).getByRole("listitem");
    await expect(history).toHaveText([/^Booked by Dawit Staff/, /^500 ETB recorded as paid by/, /^750 ETB recorded as paid by/, /^Payment of 750 ETB undone by/, /^Changed by Dawit StaffBefore: Near pitch/, /^Cancelled by Dawit Staff/]);
    await page.goto(`/partner?day=${day}`);
    await expect(page.getByRole("link", { name: /^Book (Far|Near) pitch at/ })).toHaveCount(10);

    await context.close();
    await db.delete(schema.directPayments).where(eq(schema.directPayments.recordedBy, staffId));
    await db.delete(schema.events).where(eq(schema.events.organizationId, organizationId));
    await db.delete(schema.organizations).where(eq(schema.organizations.id, organizationId));
    await db.delete(schema.users).where(inArray(schema.users.id, [ownerId, staffId]));
  });
});
