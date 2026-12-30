import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { eq, inArray } from "drizzle-orm";
import { addPeople } from "@/tests/support/test-people";
import { openTestDatabase } from "@/tests/support/browser/database";
import { openSection } from "@/tests/support/browser/menu-sections";
import { data as png } from "@/tests/support/browser/tiny-png";
import { signInAs } from "@/tests/support/browser/session";
import { toast } from "@/tests/support/browser/toasts";

/** Pictures for events and groups (issue #78), kept in Postgres in e2e (PICTURE_STORAGE=database). */
test.describe("event and group pictures", () => {
  const database = openTestDatabase();
  const tag = randomUUID().slice(0, 8);
  const host = `host-${randomUUID()}`;
  const organizer = `organizer-${randomUUID()}`;
  const member = `member-${randomUUID()}`;
  const title = `Pictured ${tag} run`;
  const groupName = `Pictured ${tag} club`;
  let eventId = "";
  let groupId = "";

  test.beforeAll(async () => {
    const [event] = await database.db
      .insert(database.schema.events)
      .values({
        title,
        kind: "Group run",
        venue: "Meskel Square",
        area: "Kirkos",
        latitude: 9.0105,
        longitude: 38.7613,
        startsAt: new Date(Date.UTC(2099, 0, 9, 4)),
        durationMinutes: 60,
        priceSantim: 0,
        capacity: 30,
        organizerId: host,
      })
      .returning({ id: database.schema.events.id });
    eventId = event.id;
    await database.db.insert(database.schema.events).values({
      title: `Plain ${tag} run`,
      kind: "Group run",
      venue: "Meskel Square",
      area: "Kirkos",
      latitude: 9.0105,
      longitude: 38.7613,
      startsAt: new Date(Date.UTC(2099, 0, 10, 4)),
      durationMinutes: 60,
      priceSantim: 0,
      capacity: 30,
      organizerId: host,
    });
    const [group] = await database.db
      .insert(database.schema.groups)
      .values({ name: groupName, kind: "club", area: "Kirkos", createdBy: organizer })
      .returning({ id: database.schema.groups.id });
    groupId = group.id;
    await addPeople(database.db, organizer, member);
    await database.db.insert(database.schema.groupMembers).values([
      { groupId, userId: organizer, role: "organizer" },
      { groupId, userId: member, role: "member" },
    ]);
  });

  test.afterAll(async () => {
    const pictures = database.schema.galleryPictures;
    const owned = await database.db.select({ key: pictures.storageKey }).from(pictures).where(inArray(pictures.eventId, [eventId]));
    const grouped = await database.db.select({ key: pictures.storageKey }).from(pictures).where(inArray(pictures.groupId, [groupId]));
    const keys = [...owned, ...grouped].map((row) => row.key);
    if (keys.length > 0) await database.db.delete(database.schema.storedPictureFiles).where(inArray(database.schema.storedPictureFiles.key, keys));
    await database.db.delete(pictures).where(inArray(pictures.storageKey, keys.length > 0 ? keys : ["none"]));
    await database.db.delete(database.schema.events).where(eq(database.schema.events.organizerId, host));
    await database.db.delete(database.schema.groups).where(eq(database.schema.groups.id, groupId));
    await database.db.delete(database.schema.users).where(inArray(database.schema.users.id, [organizer, member]));
    await database.close();
  });

  const file = (name: string) => ({ name, mimeType: "image/png", buffer: Buffer.from(png) });

  test("a host adds pictures, picks the cover, and guests see it on the page and in lists", async ({ context, page, request }) => {
    await signInAs(context, { id: host, name: "Host" });
    await context.route(/tile\.openstreetmap\.org|maps\.geoapify\.com/, (route) => route.fulfill({ status: 204 }));
    await page.goto(`/events/${eventId}/manage`);
    const section = await openSection(page, "Pictures");

    await section.getByLabel("Add a picture").setInputFiles(file("one.png"));
    await expect(toast(page, "Picture added.").first()).toBeVisible();
    await expect(section.getByText("Cover", { exact: true })).toBeVisible();
    await section.getByLabel("Add a picture").setInputFiles(file("two.png"));
    await expect(section.getByRole("button", { name: "Make picture 2 the cover" })).toBeVisible();
    await section.getByRole("button", { name: "Make picture 2 the cover" }).click();
    await expect(toast(page, "Cover changed.")).toBeVisible();

    // The browser resized and re-encoded it before upload; the server stored what it sent.
    const [cover] = await database.db
      .select()
      .from(database.schema.galleryPictures)
      .where(eq(database.schema.galleryPictures.eventId, eventId))
      .orderBy(database.schema.galleryPictures.createdAt);
    expect(cover.isCover).toBe(false);

    await page.goto(`/events/${eventId}`);
    const coverImage = page.getByRole("img", { name: `Cover picture of ${title}` });
    await expect(coverImage).toBeVisible();
    const src = await coverImage.getAttribute("src");
    expect(src).toMatch(new RegExp(`^/api/pictures/events/${eventId}/[0-9a-f-]{36}\\.(webp|png|jpg)$`));
    const served = await request.get(src!);
    expect(served.status()).toBe(200);
    expect(served.headers()["content-type"]).toMatch(/^image\//);
    expect(served.headers()["cache-control"]).toContain("immutable");

    await page.goto(`/events?q=${encodeURIComponent(tag)}`);
    const row = page.getByRole("listitem").filter({ hasText: title });
    await expect(row.locator(`img[src="${src}"]`)).toBeVisible();

    // Removing the cover passes it on and deletes the stored file.
    await page.goto(`/events/${eventId}/manage`);
    await openSection(page, "Pictures");
    await section.getByRole("button", { name: "Remove picture 1" }).click();
    await expect(toast(page, "Picture removed.")).toBeVisible();
    await expect(section.getByRole("button", { name: /Remove picture/ })).toHaveCount(1);
    expect((await request.get(src!)).status()).toBe(404);
  });

  test("a group's organizers change its pictures; other members only see them", async ({ browser, context, page }) => {
    await signInAs(context, { id: organizer, name: "Organizer" });
    await page.goto(`/my-groups/${groupId}`);
    const section = page.getByRole("region", { name: "Pictures", exact: true });
    await openSection(page, "Pictures");
    await section.getByLabel("Add a picture").setInputFiles(file("club.png"));
    await expect(toast(page, "Picture added.").first()).toBeVisible();
    await expect(page.getByRole("img", { name: `Cover picture of ${groupName}` })).toBeVisible();

    await page.goto("/my-groups");
    await expect(page.getByRole("listitem").filter({ hasText: groupName }).locator("img")).toBeVisible();

    const memberContext = await browser.newContext();
    await signInAs(memberContext, { id: member, name: "Member" });
    const memberPage = await memberContext.newPage();
    await memberPage.goto(`/my-groups/${groupId}`);
    await expect(memberPage.getByRole("img", { name: `Cover picture of ${groupName}` })).toBeVisible();
    await expect(memberPage.getByRole("region", { name: "Pictures", exact: true })).toHaveCount(0);
    await memberContext.close();
  });

  test("lists draw something for events without pictures", async ({ page }) => {
    await page.goto(`/events?q=${encodeURIComponent(`Plain ${tag}`)}`);
    const row = page.getByRole("listitem").filter({ hasText: `Plain ${tag} run` });
    await expect(row.getByTestId("cover-fallback")).toBeVisible();
    await expect(row.getByRole("img")).toHaveCount(0);
  });

  test("the scheduled jobs need the scheduler's secret", async ({ request }) => {
    for (const job of ["sweep-pictures", "extend-series"]) expect((await request.get(`/api/cron/${job}`)).status()).toBe(401);
  });
});
