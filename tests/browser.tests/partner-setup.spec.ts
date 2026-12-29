import { randomUUID } from "node:crypto";
import { expect, test, type Browser } from "@playwright/test";
import { eq, inArray } from "drizzle-orm";
import { addPeople, person } from "@/tests/support/test-people";
import { hashInviteCode } from "@/lib/organizations/invite-code";
import { openTestDatabase } from "@/tests/support/browser/database";
import { withFlagToItself } from "@/tests/support/browser/feature-flags";
import { signInAs } from "@/tests/support/browser/session";
import { toast } from "@/tests/support/browser/toasts";

/** A new partner's owner sets up in a few steps, and goes on where they left off (MED-76). */
test.describe("partner setup", () => {
  const database = openTestDatabase();
  test.afterAll(() => database.close());

  const HOUR = 60 * 60 * 1000;

  /** Always in this order, so that two tests never wait for each other's flag. */
  async function withWizardOn(run: () => Promise<void>) {
    const { featureFlags } = database.schema;
    await withFlagToItself(database, "partner_workspace", () =>
      withFlagToItself(database, "partner_onboarding", async () => {
        await database.db.update(featureFlags).set({ enabled: true }).where(inArray(featureFlags.key, ["partner_workspace", "partner_onboarding"]));
        await run();
      }),
    );
  }

  async function addPartner() {
    const { db, schema } = database;
    const tag = randomUUID().slice(0, 8);
    const name = `Pitch ${tag}`;
    const [{ id }] = await db.insert(schema.organizations).values({ name, dealAmountSantim: 500_000, dealPeriod: "month" }).returning({ id: schema.organizations.id });
    return { id, name, tag, ownerId: `owner-${tag}`, staffId: `staff-${tag}` };
  }

  async function removePartner({ id, ownerId, staffId }: { id: string; ownerId: string; staffId: string }) {
    const { db, schema } = database;
    await db.delete(schema.events).where(eq(schema.events.organizationId, id));
    await db.delete(schema.organizations).where(eq(schema.organizations.id, id));
    await db.delete(schema.users).where(inArray(schema.users.id, [ownerId, staffId]));
  }

  /** The same person on another device each time. */
  async function on(browser: Browser, id: string) {
    const context = await browser.newContext();
    await signInAs(context, { id, name: `Name ${id}` });
    return { context, page: await context.newPage() };
  }

  test("a new owner answers the first question, and goes on from another device", async ({ browser }) => {
    test.slow();
    const { db, schema } = database;
    const partner = await addPartner();
    const code = `code-${partner.tag}`;
    const email = `${partner.ownerId}@example.com`;
    await db
      .insert(schema.organizationInvites)
      .values({ organizationId: partner.id, role: "owner", email, codeHash: hashInviteCode(code), createdAt: new Date(Date.now() - HOUR), expiresAt: new Date(Date.now() + HOUR) });

    await withWizardOn(async () => {
      const phone = await on(browser, partner.ownerId);
      await phone.page.goto(`/partner-invite/${code}`);
      await phone.page.getByRole("button", { name: "Accept invite" }).click();
      await expect(phone.page).toHaveURL(/\/partner\/setup\/welcome$/);
      await expect(phone.page.getByRole("heading", { level: 1, name: `Welcome, ${partner.name}` })).toBeVisible();
      await expect(phone.page.getByText("Step 1 of 5")).toBeVisible();

      await phone.page.getByRole("button", { name: "Continue" }).click();
      await expect(phone.page.getByText("Choose what you do, or skip this for now.")).toBeVisible();
      await phone.page.getByRole("radio", { name: "Run events" }).check();
      await phone.page.getByRole("button", { name: "Continue" }).click();
      // Someone who only runs events isn't asked for pitches.
      await expect(phone.page).toHaveURL(/\/partner\/setup\/place$/);
      await expect(phone.page.getByText("Step 2 of 4")).toBeVisible();
      await phone.context.close();

      const laptop = await on(browser, partner.ownerId);
      await laptop.page.goto("/dashboard");
      await expect(laptop.page).toHaveURL(/\/partner\/setup\/place$/);
      await laptop.page.getByRole("link", { name: "Back" }).click();
      await expect(laptop.page.getByRole("radio", { name: "Run events" })).toBeChecked();
      await laptop.page.goto("/partner/setup/pitches");
      await expect(laptop.page).toHaveURL(/\/partner\/setup\/place$/);
      await laptop.page.getByRole("button", { name: "Skip for now" }).click();
      await expect(laptop.page.getByRole("heading", { level: 1, name: "Does anyone else work here?" })).toBeVisible();
      await laptop.page.getByRole("button", { name: "Just me" }).click();
      await expect(laptop.page).toHaveURL(/\/partner\/setup\/first$/);
      await expect(laptop.page.getByRole("heading", { level: 1, name: "Put something on your calendar" })).toBeVisible();
      await laptop.page.getByRole("button", { name: "I don't have one yet" }).click();
      const ready = toast(laptop.page, /^Your calendar is ready/);
      await expect(ready).toBeVisible();
      await expect(laptop.page).toHaveURL(/\/partner$/);
      await laptop.page.reload();
      await expect(laptop.page.getByRole("heading", { level: 1, name: "Calendar" })).toBeVisible();
      await expect(ready).toHaveCount(0);
      await laptop.context.close();
    });
    await removePartner(partner);
  });

  test("an owner adds three pitches and types the hours once (MED-77)", async ({ browser }) => {
    test.slow();
    const { db, schema } = database;
    const partner = await addPartner();
    await addPeople(db, person(partner.ownerId, "Sara Owner"));
    await db.insert(schema.organizationMembers).values({ userId: partner.ownerId, organizationId: partner.id, role: "owner" });
    await db.insert(schema.organizationSetups).values({ organizationId: partner.id, offers: "pitches" });

    await withWizardOn(async () => {
      const { context, page } = await on(browser, partner.ownerId);
      await page.goto("/partner");
      await expect(page).toHaveURL(/\/partner\/setup\/pitches$/);
      await page.getByLabel("Name of the pitch or hall").fill("Near pitch");
      await page.getByLabel("Price for an hour (ETB)").fill("free");
      await page.getByLabel("Opens").fill("09:00");
      await page.getByRole("button", { name: "Add pitch" }).click();
      await expect(page.getByText(/^Enter a price above 0/)).toBeVisible();
      await expect(page.getByLabel("Name of the pitch or hall")).toHaveValue("Near pitch");
      await expect(page.getByLabel("Opens")).toHaveValue("09:00");
      await page.getByLabel("Price for an hour (ETB)").fill("1500");
      await page.getByRole("button", { name: "Add pitch" }).click();

      const list = page.getByRole("region", { name: "Your pitches" });
      await expect(list.getByText(/^9:00\sAM to 10:00\sPM every day$/)).toHaveCount(1);
      for (const [name, latest] of [
        ["Far pitch", "Near pitch"],
        ["Hall", "Far pitch"],
      ]) {
        const another = page.getByRole("region", { name: `Add another like ${latest}` });
        await another.getByLabel("Name of the pitch or hall").fill(name);
        await another.getByRole("button", { name: "Add", exact: true }).click();
        await expect(list.getByText(name, { exact: true })).toBeVisible();
      }
      await expect(list.getByText(/^9:00\sAM to 10:00\sPM every day$/)).toHaveCount(3);

      await list.getByRole("link", { name: "Change Hall" }).click();
      await page.getByRole("button", { name: "Set different hours for some days" }).click();
      await page.getByLabel("Sunday: opens").fill("");
      await page.getByLabel("Sunday: closes").fill("");
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await expect(list.getByText(/^Mon to Sat: 9:00\sAM to 10:00\sPM$/)).toBeVisible();

      await page.getByRole("button", { name: "Continue" }).click();
      await expect(page).toHaveURL(/\/partner\/setup\/place$/);
      // A Wednesday far ahead: every pitch offers its free hours from when it opens.
      await page.goto("/partner?day=2099-12-23");
      for (const name of ["Near pitch", "Far pitch", "Hall"]) await expect(page.getByRole("link", { name: new RegExp(`${name}.*[^0-9]9:00\\sAM`) })).toBeVisible();
      await context.close();
    });
    await removePartner(partner);
  });

  test("an owner sets the place from where they stand, or by hand when location is off (MED-78)", async ({ browser }) => {
    test.slow();
    const { db, schema } = database;
    const partner = await addPartner();
    await addPeople(db, person(partner.ownerId, "Sara Owner"));
    await db.insert(schema.organizationMembers).values({ userId: partner.ownerId, organizationId: partner.id, role: "owner" });
    await db.insert(schema.organizationSetups).values({ organizationId: partner.id, offers: "pitches", skippedSteps: ["pitches"] });
    const savedPlace = async () => {
      const [{ area, latitude, longitude }] = await db.select().from(schema.organizations).where(eq(schema.organizations.id, partner.id));
      return { area, latitude, longitude };
    };

    await withWizardOn(async () => {
      const { context, page } = await on(browser, partner.ownerId);
      await context.route(/tile\.openstreetmap\.org/, (route) => route.fulfill({ status: 204 }));
      await page.goto("/partner/setup/place");
      await expect(page.getByText(/^If you skip this, pitches can't be booked/)).toBeVisible();
      await page.getByRole("button", { name: "Use my location" }).click();
      await expect(page.getByText("We couldn't get your location. Tap the map instead.")).toBeVisible();
      await page.locator("summary").click();
      await page.getByLabel("Latitude").fill("8.99");
      await page.getByLabel("Longitude").fill("38.78");
      await page.getByRole("button", { name: "Save and continue" }).click();
      await expect(page.getByText("Add the area.")).toBeVisible();
      await page.getByLabel("Area").fill("Bole");
      await page.getByRole("button", { name: "Save and continue" }).click();
      await expect(page).toHaveURL(/\/partner\/setup\/team$/);
      expect(await savedPlace()).toEqual({ area: "Bole", latitude: 8.99, longitude: 38.78 });

      await context.grantPermissions(["geolocation"]);
      await context.setGeolocation({ latitude: 9.03, longitude: 38.75 });
      await page.getByRole("link", { name: "Back" }).click();
      await expect(page.getByLabel("Area")).toHaveValue("Bole");
      await page.getByRole("button", { name: "Use my location" }).click();
      await expect(page.getByText("Pinned at 9.03000, 38.75000")).toBeVisible();
      await page.getByRole("button", { name: "Save and continue" }).click();
      await expect(page).toHaveURL(/\/partner\/setup\/team$/);
      expect(await savedPlace()).toEqual({ area: "Bole", latitude: 9.03, longitude: 38.75 });
      await context.close();
    });
    await removePartner(partner);
  });

  test("an owner invites two people one after the other, and Settings shows their roles (MED-79)", async ({ browser }) => {
    test.slow();
    const { db, schema } = database;
    const partner = await addPartner();
    await addPeople(db, person(partner.ownerId, "Sara Owner"));
    await db.insert(schema.organizationMembers).values({ userId: partner.ownerId, organizationId: partner.id, role: "owner" });
    await db.insert(schema.organizationSetups).values({ organizationId: partner.id, offers: "pitches", skippedSteps: ["pitches", "place"] });

    await withWizardOn(async () => {
      const { context, page } = await on(browser, partner.ownerId);
      await page.goto("/partner/setup/team");
      await page.getByRole("link", { name: "Yes, invite someone" }).click();
      const team = page.getByRole("region", { name: "Your team" });
      for (const [email, role] of [
        [`desk-${partner.tag}@example.com`, "Receptionist"],
        [`books-${partner.tag}@example.com`, "Accountant"],
      ]) {
        await page.getByLabel("Staff member's email").fill(email);
        await page.getByRole("radio", { name: role }).check();
        await page.getByRole("button", { name: "Send invite" }).click();
        await expect(team.getByRole("listitem").filter({ hasText: email })).toContainText(role);
        await expect(page.getByLabel("Staff member's email")).toHaveValue("");
      }
      await page.getByRole("button", { name: "Continue" }).click();
      await expect(page).toHaveURL(/\/partner\/setup\/first$/);
      await page.goto("/partner/settings/team");
      const staff = page.getByRole("region", { name: "Staff" }).getByRole("listitem");
      await expect(staff.filter({ hasText: `desk-${partner.tag}` })).toContainText("Receptionist");
      await expect(staff.filter({ hasText: `books-${partner.tag}` })).toContainText("Accountant");
      await context.close();
    });
    await removePartner(partner);
  });

  test("an owner goes from the invite to a booked pitch on the calendar (MED-80)", async ({ browser }) => {
    test.slow();
    const { db, schema } = database;
    const partner = await addPartner();
    const code = `code-${partner.tag}`;
    await db
      .insert(schema.organizationInvites)
      .values({ organizationId: partner.id, role: "owner", email: `${partner.ownerId}@example.com`, codeHash: hashInviteCode(code), createdAt: new Date(Date.now() - HOUR), expiresAt: new Date(Date.now() + HOUR) });

    await withWizardOn(async () => {
      const { context, page } = await on(browser, partner.ownerId);
      await context.route(/tile\.openstreetmap\.org/, (route) => route.fulfill({ status: 204 }));
      await page.goto(`/partner-invite/${code}`);
      await page.getByRole("button", { name: "Accept invite" }).click();
      await page.getByRole("radio", { name: "Rent out pitches" }).check();
      await page.getByRole("button", { name: "Continue" }).click();
      await expect(page).toHaveURL(/\/partner\/setup\/pitches$/);
      // Straight to the last step: it leads back to what a booking needs.
      await page.goto("/partner/setup/first");
      await page.getByRole("link", { name: "Add a pitch" }).click();
      await page.getByLabel("Name of the pitch or hall").fill("Near pitch");
      await page.getByLabel("Price for an hour (ETB)").fill("1500");
      await page.getByRole("button", { name: "Add pitch" }).click();
      await page.getByRole("button", { name: "Continue" }).click();
      await page.locator("summary").click();
      await page.getByLabel("Latitude").fill("8.99");
      await page.getByLabel("Longitude").fill("38.78");
      await page.getByLabel("Area").fill("Bole");
      await page.getByRole("button", { name: "Save and continue" }).click();
      await page.getByRole("button", { name: "Just me" }).click();

      await expect(page.getByText(/^This is your next free hour/)).toBeVisible();
      const day = await page.getByLabel("Date").inputValue();
      await expect(page.getByLabel("Starts at")).not.toHaveValue("");
      await page.getByLabel("Guest's name").fill("Kebede");
      await page.getByRole("button", { name: "Book pitch" }).click();
      await expect(toast(page, /^Your calendar is ready/)).toBeVisible();
      await expect(page).toHaveURL(`/partner?day=${day}`);
      await expect(page.getByRole("link", { name: /Kebede/ }).first()).toBeVisible();
      await context.close();
    });
    await removePartner(partner);
  });

  test("a partner that does both starts with an event at its own venue (MED-80)", async ({ browser }) => {
    test.slow();
    const { db, schema } = database;
    const partner = await addPartner();
    await db.update(schema.organizations).set({ area: "Bole", latitude: 8.99, longitude: 38.78 }).where(eq(schema.organizations.id, partner.id));
    await addPeople(db, person(partner.ownerId, "Sara Owner"));
    await db.insert(schema.organizationMembers).values({ userId: partner.ownerId, organizationId: partner.id, role: "owner" });
    await db.insert(schema.organizationSetups).values({ organizationId: partner.id, offers: "both", skippedSteps: ["pitches", "team"] });

    await withWizardOn(async () => {
      const { context, page } = await on(browser, partner.ownerId);
      await context.route(/tile\.openstreetmap\.org/, (route) => route.fulfill({ status: 204 }));
      await page.goto("/partner");
      await expect(page).toHaveURL(/\/partner\/setup\/first$/);
      await page.getByRole("link", { name: "Add an event" }).click();
      await expect(page.getByLabel("Venue", { exact: true })).toHaveValue(partner.name);
      await expect(page.getByLabel("Area")).toHaveValue("Bole");
      // The browser knows which features are on here too, so this partner can be paid on Meda.
      await page.getByLabel("Price per spot (ETB)").fill("200");
      await expect(page.getByRole("radio", { name: /^Online on Meda/ })).toBeEnabled();
      await page.getByLabel("Price per spot (ETB)").fill("0");
      await page.getByLabel("Name", { exact: true }).fill("Friday futsal");
      await page.getByLabel("Type", { exact: true }).selectOption("5-a-side");
      await page.getByLabel("Date", { exact: true }).fill("2099-12-25");
      await page.getByLabel("Start time (EAT)").fill("18:00");
      await page.getByRole("button", { name: "Add event" }).click();
      await expect(page).toHaveURL("/partner?day=2099-12-25");
      await expect(page.getByRole("link", { name: /Friday futsal/ })).toBeVisible();
      await context.close();
    });
    await removePartner(partner);
  });

  test("what was skipped waits on the calendar until it's done, or hidden (MED-81)", async ({ browser }) => {
    test.slow();
    const { db, schema } = database;
    const partner = await addPartner();
    await addPeople(db, person(partner.ownerId, "Sara Owner"));
    await db.insert(schema.organizationMembers).values({ userId: partner.ownerId, organizationId: partner.id, role: "owner" });
    await db.insert(schema.organizationSpaces).values({ organizationId: partner.id, name: "Near pitch" });
    await db.insert(schema.organizationSetups).values({ organizationId: partner.id, offers: "pitches" });

    await withWizardOn(async () => {
      const { context, page } = await on(browser, partner.ownerId);
      await context.route(/tile\.openstreetmap\.org/, (route) => route.fulfill({ status: 204 }));
      await page.goto("/partner/setup/place");
      await page.getByRole("button", { name: "Skip for now" }).click();
      await page.getByRole("button", { name: "Just me" }).click();
      await page.getByRole("button", { name: "I don't have one yet" }).click();
      const list = page.getByRole("region", { name: "Left to set up" });
      await expect(list.getByRole("link")).toHaveCount(0);
      await list.getByText("3 setup steps left").click();
      await expect(list.getByRole("link")).toHaveText(["Set where your venue is", "Put something on the calendar", "Protect your account with a code from your phone"]);

      await list.getByRole("button", { name: "Hide what's left to set up" }).click();
      await expect(list).toHaveCount(0);
      await page.goto("/partner/settings");
      await page.getByRole("button", { name: "Show it on the calendar" }).click();
      await expect(list).toBeVisible();

      await page.goto("/partner/settings/place");
      const place = page.getByRole("region", { name: "Where you are" });
      await place.getByLabel("Area").fill("Bole");
      await place.locator("summary").click();
      await place.getByLabel("Latitude").fill("8.99");
      await place.getByLabel("Longitude").fill("38.78");
      await place.getByRole("button", { name: "Save" }).click();
      await expect(toast(page, "Saved.")).toBeVisible();
      await page.goto("/partner");
      await expect(list.getByText("2 setup steps left")).toBeVisible();
      await list.getByText("2 setup steps left").click();
      await expect(list.getByRole("link", { name: "Set where your venue is" })).toHaveCount(0);

      // A step opened from the list comes back to the calendar.
      await list.getByRole("link", { name: "Put something on the calendar" }).click();
      await page.getByRole("button", { name: "I don't have one yet" }).click();
      await expect(page).toHaveURL(/\/partner$/);
      await context.close();
    });
    await removePartner(partner);
  });

  test("staff are welcomed with what their role can do, and each link opens (MED-82)", async ({ browser }) => {
    test.slow();
    const { db, schema } = database;
    const partner = await addPartner();
    await db.update(schema.organizations).set({ area: "Bole", latitude: 8.99, longitude: 38.78 }).where(eq(schema.organizations.id, partner.id));
    await db.insert(schema.organizationSpaces).values({ organizationId: partner.id, name: "Near pitch" });
    const roles = [
      { role: "manager", tasks: ["Book a pitch", "Add an event", "Write down an expense"], opens: "Calendar" },
      { role: "receptionist", tasks: ["Book a pitch", "Find a guest", "Check people in"], opens: "Calendar" },
      { role: "accountant", tasks: ["See the reports", "Write down an expense", "Download the numbers"], opens: "Reports" },
    ] as const;
    const emailOf = (role: string) => `${role}-${partner.tag}@example.com`;
    await db
      .insert(schema.organizationInvites)
      .values(roles.map(({ role }) => ({ organizationId: partner.id, role, email: emailOf(role), codeHash: hashInviteCode(`${role}-${partner.tag}`), createdAt: new Date(Date.now() - HOUR), expiresAt: new Date(Date.now() + HOUR) })));

    await withWizardOn(async () => {
      for (const { role, tasks, opens } of roles) {
        const context = await browser.newContext();
        await context.route(/tile\.openstreetmap\.org/, (route) => route.fulfill({ status: 204 }));
        await signInAs(context, { name: "Dawit Staff", email: emailOf(role) });
        const page = await context.newPage();
        await page.goto(`/partner-invite/${role}-${partner.tag}`);
        await page.getByRole("button", { name: "Accept invite" }).click();
        await expect(page).toHaveURL(/\/partner\/welcome$/);
        await expect(page.getByRole("heading", { level: 1, name: `Welcome to ${partner.name}` })).toBeVisible();
        await expect(page.getByText(new RegExp(`^You're an? ${role} here`))).toBeVisible();
        const links = page.getByRole("region", { name: "What you'll do most" }).getByRole("link");
        await expect(links).toHaveCount(tasks.length);
        for (const [index, task] of tasks.entries()) {
          await expect(links.nth(index)).toContainText(task);
          await links.nth(index).click();
          await expect(page).not.toHaveURL(/\/partner\/welcome$/);
          await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(`Welcome to ${partner.name}`);
          await expect(page.getByText("This page could not be found.")).toHaveCount(0);
          await page.goto("/partner/welcome");
        }
        await page.getByRole("link", { name: `Open the ${opens.toLowerCase()}` }).click();
        await expect(page.getByRole("heading", { level: 1, name: opens })).toBeVisible();
        await page.goto("/partner/settings");
        await page.getByRole("link", { name: /^Your role/ }).click();
        await expect(page).toHaveURL(/\/partner\/welcome$/);
        await context.close();
      }
    });
    await removePartner(partner);
    await db.delete(schema.users).where(inArray(schema.users.email, roles.map(({ role }) => emailOf(role))));
  });

  test("every empty screen leads to its first thing in one press, for the owner and staff (MED-83)", async ({ browser }) => {
    test.slow();
    const { db, schema } = database;
    const partner = await addPartner();
    await addPeople(db, person(partner.ownerId, "Sara Owner"), person(partner.staffId, "Dawit Staff"));
    await db.insert(schema.organizationMembers).values([
      { userId: partner.ownerId, organizationId: partner.id, role: "owner" },
      { userId: partner.staffId, organizationId: partner.id, role: "receptionist" },
    ]);
    await db.insert(schema.organizationSetups).values({ organizationId: partner.id, offers: "both", closedAt: new Date() });

    await withWizardOn(async () => {
      const owner = await on(browser, partner.ownerId);
      const staff = await on(browser, partner.staffId);
      const press = async ({ page }: typeof owner, path: string, name: string, to: RegExp) => {
        await page.goto(path);
        await page.getByRole("region", { name: /empty|yet$/ }).getByRole("link", { name }).click();
        await expect(page).toHaveURL(to);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      };

      // Without a pitch, the owner adds one, and a receptionist reads who to ask.
      await press(owner, "/partner/bookings", "Add a pitch", /\/settings\/pitches$/);
      await staff.page.goto("/partner/bookings");
      const waits = staff.page.getByRole("region", { name: "No bookings yet" });
      await expect(waits.getByText(/Ask the owner to add one/)).toBeVisible();
      await expect(waits.getByRole("link")).toHaveCount(0);

      await db.insert(schema.organizationSpaces).values({ organizationId: partner.id, name: "Near pitch" });
      await press(owner, "/partner", "Set the venue's place", /\/settings\/place$/);
      await db.update(schema.organizations).set({ area: "Bole", latitude: 8.99, longitude: 38.78 }).where(eq(schema.organizations.id, partner.id));

      for (const path of ["/partner", "/partner/bookings", "/partner/guests"]) {
        await press(owner, path, "Book a pitch", /\/bookings\/new$/);
        await press(staff, path, "Book a pitch", /\/bookings\/new$/);
      }
      await press(owner, "/partner/reports", "Book a pitch", /\/bookings\/new$/);
      await press(owner, "/partner/events", "Add an event", /\/events\/new$/);
      await press(owner, "/partner/money", "Write down an expense", /\/money\/new\?kind=expense$/);
      await owner.context.close();
      await staff.context.close();
    });
    await removePartner(partner);
  });

  test("an owner can finish later, and staff never see the wizard", async ({ browser }) => {
    test.slow();
    const { db, schema } = database;
    const partner = await addPartner();
    await addPeople(db, person(partner.ownerId, "Sara Owner"), person(partner.staffId, "Dawit Staff"));
    await db.insert(schema.organizationMembers).values([
      { userId: partner.ownerId, organizationId: partner.id, role: "owner" },
      { userId: partner.staffId, organizationId: partner.id, role: "manager" },
    ]);

    await withWizardOn(async () => {
      const staff = await on(browser, partner.staffId);
      await staff.page.goto("/partner");
      await expect(staff.page.getByRole("heading", { level: 1, name: "Calendar" })).toBeVisible();
      await staff.page.goto("/partner/setup");
      await expect(staff.page.getByText("This page could not be found.")).toBeVisible();
      await staff.context.close();

      const owner = await on(browser, partner.ownerId);
      await owner.page.goto("/partner");
      await expect(owner.page).toHaveURL(/\/partner\/setup\/welcome$/);
      await owner.page.getByRole("button", { name: "Finish later" }).click();
      await expect(owner.page).toHaveURL(/\/partner$/);
      await owner.page.reload();
      await expect(owner.page.getByRole("heading", { level: 1, name: "Calendar" })).toBeVisible();
      await expect(owner.page).toHaveURL(/\/partner$/);
      await owner.context.close();
    });
    await removePartner(partner);
  });
});
