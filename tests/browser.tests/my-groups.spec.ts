import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { inArray } from "drizzle-orm";
import { addPeople } from "@/tests/support/test-people";
import { openTestDatabase } from "@/tests/support/browser/database";
import { openSection } from "@/tests/support/browser/menu-sections";
import { signInAs } from "@/tests/support/browser/session";
import { toast } from "@/tests/support/browser/toasts";

// Group names are unique across Meda (issue #77), so each worker uses its own.
const tag = randomUUID().slice(0, 6);
const RUN_CLUB = `Bole Tuesday run club ${tag}`;
const SEVENS = `Kazanchis Thursday 7s ${tag}`;

// Signed-out visitors never reach the group pages.
for (const path of ["/my-groups", "/my-groups/00000000-0000-4000-8000-000000000000"]) {
  test(`sends signed-out visitors from ${path} to sign in`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL(/\/auth\/sign-in(\?|$)/);
  });
}

test.describe("signed-in", () => {
  // A person only this worker uses, so parallel tests sharing the database don't collide.
  const userId = `e2e-${randomUUID()}`;
  const ownerId = `e2e-${randomUUID()}`;
  const database = openTestDatabase();

  test.afterAll(async () => {
    // Memberships go with their groups (on delete cascade).
    const { groups } = database.schema;
    await database.db.delete(groups).where(inArray(groups.createdBy, [userId, ownerId]));
    await database.close();
  });

  test("starts a group, opens it and finds it in the list", async ({ context, page }) => {
    await signInAs(context, { id: userId, name: "Abebe Bikila" });
    await page.goto("/my-groups");
    await expect(page.getByRole("heading", { name: "Find your regulars" })).toBeVisible();

    await page.getByRole("textbox", { name: "Group name" }).fill(RUN_CLUB);
    await page.getByRole("radio", { name: /Regular meetup/ }).check();
    await page.getByRole("textbox", { name: /Where do you usually meet/ }).fill("Bole");
    await page.getByRole("button", { name: "Start the group" }).click();

    await expect(page).toHaveURL(/\/my-groups\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(RUN_CLUB);
    await expect(page.getByText("Regular meetup · Bole · 1 member · You run it")).toBeVisible();

    await page.getByRole("link", { name: "All your groups" }).click();
    await expect(page.getByRole("listitem").filter({ hasText: RUN_CLUB })).toContainText("1 member");

    // Nobody can start a second group with the same name, whatever its capitals or spaces.
    await openSection(page, "Start a group");
    await page.getByRole("textbox", { name: "Group name" }).fill(` ${RUN_CLUB.toUpperCase()} `);
    await page.getByRole("radio", { name: /Regular meetup/ }).check();
    await page.getByRole("button", { name: "Start the group" }).click();
    await expect(toast(page, "That name is taken. Try another.")).toBeVisible();
    await expect(page).toHaveURL(/\/my-groups$/);
  });

  test("hides a group from people outside it", async ({ context, page }) => {
    const { groups, groupMembers } = database.schema;
    const [group] = await database.db
      .insert(groups)
      .values({ name: `Someone else's team ${tag}`, kind: "team", createdBy: ownerId })
      .returning({ id: groups.id });
    await addPeople(database.db, ownerId);
    await database.db.insert(groupMembers).values({ groupId: group.id, userId: ownerId, role: "organizer" });

    await signInAs(context, { id: userId, name: "Kenenisa Bekele" });
    // The page streams, so the 404 shows as Next's not-found page rather than the HTTP status.
    await page.goto(`/my-groups/${group.id}`);
    await expect(page.getByText("This page could not be found.")).toBeVisible();
    await expect(page.getByText(`Someone else's team ${tag}`)).toHaveCount(0);
  });
});

test.describe("invites and group games", () => {
  const organizerId = `e2e-org-${randomUUID()}`;
  const friendId = `e2e-friend-${randomUUID()}`;
  const outsiderId = `e2e-out-${randomUUID()}`;
  const database = openTestDatabase();

  test.afterAll(async () => {
    const { groups, events } = database.schema;
    await database.db.delete(events).where(inArray(events.organizerId, [organizerId]));
    await database.db.delete(groups).where(inArray(groups.createdBy, [organizerId]));
    await database.close();
  });

  test("an organizer shares the link, a friend joins, and only members can book a members-only game", async ({ browser }) => {
    const organizer = await browser.newContext();
    await signInAs(organizer, { id: organizerId, name: "Haile Gebrselassie" });
    const host = await organizer.newPage();
    await host.goto("/my-groups");
    await host.getByRole("textbox", { name: "Group name" }).fill(SEVENS);
    await host.getByRole("radio", { name: /Team/ }).check();
    await host.getByRole("button", { name: "Start the group" }).click();
    await expect(host).toHaveURL(/\/my-groups\/[0-9a-f-]{36}$/);
    const inviteUrl = await host.getByLabel("Invite link").inputValue();
    expect(inviteUrl).toMatch(/\/join\/[0-9a-f]{32}$/);
    const invitePath = new URL(inviteUrl).pathname;

    // The friend opens the link signed out, signs in, and comes back to it.
    const friendContext = await browser.newContext();
    const friend = await friendContext.newPage();
    await friend.goto(invitePath);
    await expect(friend).toHaveURL(new RegExp(`/auth/sign-in\\?next=${encodeURIComponent(invitePath)}$`));
    await signInAs(friendContext, { id: friendId, name: "Meseret Defar" });
    await friend.goto(invitePath);
    await expect(friend.getByRole("heading", { level: 1 })).toHaveText(`Join ${SEVENS}`);
    await friend.getByRole("button", { name: "Join group" }).click();
    await expect(friend.getByRole("heading", { level: 1 })).toHaveText(SEVENS);
    await expect(friend.getByRole("region", { name: "Members" })).toContainText("Meseret Defar (you)");

    // The organizer schedules a members-only game.
    await host.reload();
    await expect(host.getByRole("region", { name: "Members" })).toContainText("Meseret Defar");
    await organizer.route(/tile\.openstreetmap\.org/, (route) => route.fulfill({ status: 204 }));
    await host.getByRole("link", { name: "Schedule an event" }).click();
    await expect(host.getByText(`Members of ${SEVENS} hear about it as soon as you publish.`)).toBeVisible();
    await host.getByLabel("Name", { exact: true }).fill("Thursday 7s");
    await host.getByLabel("Type", { exact: true }).selectOption("7-a-side");
    await host.getByLabel("Venue", { exact: true }).fill("Kazanchis turf");
    await host.getByLabel("Area", { exact: true }).fill("Kazanchis");
    await host.getByRole("application", { name: /tap to place/ }).click({ position: { x: 120, y: 120 } });
    await host.getByLabel("Date", { exact: true }).fill("2099-03-05");
    await host.getByLabel("Start time (EAT)", { exact: true }).fill("18:00");
    await host.getByLabel("Price per spot (ETB)", { exact: true }).fill("0");
    await host.getByLabel("Spots", { exact: true }).fill("14");
    await host.getByRole("checkbox", { name: /Only group members can book/ }).check();
    await host.getByRole("button", { name: "Publish event" }).click();
    await expect(host.getByRole("heading", { level: 1 })).toHaveText("Thursday 7s");
    await expect(host.getByText(`${SEVENS} (members only)`)).toBeVisible();
    const gamePath = new URL(host.url()).pathname;

    // The friend hears about it and can book; an outsider can't.
    await friend.goto("/notifications");
    await expect(friend.getByText("Your group scheduled an event")).toBeVisible();
    await friend.goto(gamePath);
    await friend.getByRole("button", { name: "Book 1 spot" }).click();
    await expect(friend.getByRole("button", { name: "Cancel booking" })).toBeVisible();

    const outsiderContext = await browser.newContext();
    await signInAs(outsiderContext, { id: outsiderId, name: "Outsider" });
    const outsider = await outsiderContext.newPage();
    await outsider.goto(gamePath);
    await outsider.getByRole("button", { name: "Book 1 spot" }).click();
    await expect(toast(outsider, "Only members of this group can book this event.")).toBeVisible();

    await Promise.all([organizer.close(), friendContext.close(), outsiderContext.close()]);
  });
});
