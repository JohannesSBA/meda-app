import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import QRCode from "qrcode";
import { eq, inArray } from "drizzle-orm";
import { openTestDatabase } from "./database";
import { signInAs } from "./session";

test.describe("tickets and check-in", () => {
  const database = openTestDatabase();
  const host = `host-${randomUUID()}`;
  const guest = `guest-${randomUUID()}`;
  const walkIn = `guest-${randomUUID()}`;
  const scanned = `guest-${randomUUID()}`;
  let eventId = "";

  test.beforeAll(async () => {
    const [row] = await database.db
      .insert(database.schema.events)
      .values({
        title: `Ticketed ${randomUUID().slice(0, 8)} game`,
        kind: "5-a-side",
        venue: "Bole community pitch",
        area: "Bole",
        latitude: 8.9935,
        longitude: 38.7861,
        startsAt: new Date(Date.UTC(2099, 0, 9, 15)),
        durationMinutes: 90,
        priceSantim: 0,
        capacity: 10,
        organizerId: host,
      })
      .returning({ id: database.schema.events.id });
    eventId = row.id;
    await database.db.insert(database.schema.bookings).values({ eventId, userId: walkIn, spots: 3, status: "confirmed" });
    await database.db.insert(database.schema.userProfiles).values({ userId: walkIn, name: "Haile Gebrselassie" });
  });

  test.afterAll(async () => {
    await database.db.delete(database.schema.events).where(eq(database.schema.events.id, eventId));
    await database.db.delete(database.schema.notifications).where(inArray(database.schema.notifications.userId, [guest, walkIn, scanned]));
    await database.db.delete(database.schema.userProfiles).where(inArray(database.schema.userProfiles.userId, [guest, walkIn, scanned]));
    await database.close();
  });

  test("a guest shows their ticket and the host checks them in by code and from the list", async ({ browser, context, page }) => {
    await signInAs(context, { id: guest, name: "Derartu Tulu", email: "derartu@example.com" });
    await page.goto(`/events/${eventId}`);
    await page.getByRole("button", { name: "Book 1 spot" }).click();
    await page.getByRole("link", { name: "Show ticket" }).click();

    await expect(page).toHaveURL(/\/tickets\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("img", { name: /QR code for your ticket/ })).toBeVisible();
    const code = (await page.locator("code").textContent())?.trim() ?? "";
    expect(code).toMatch(/^T1\.[0-9a-f]{32}\.[A-Za-z0-9_-]{22}$/);

    // Someone else can't open this ticket.
    const stranger = await browser.newContext();
    await signInAs(stranger, { id: `stranger-${randomUUID()}`, name: "Stranger", email: "s@example.com" });
    const strangerPage = await stranger.newPage();
    await strangerPage.goto(page.url());
    await expect(strangerPage.getByRole("heading", { level: 1 })).toHaveText("We couldn't find that ticket");
    // Nor check people in.
    await strangerPage.goto(`/events/${eventId}/check-in`);
    await expect(strangerPage.getByRole("heading", { level: 1 })).toHaveText("We couldn't find that event");
    await stranger.close();

    const desk = await browser.newContext();
    await signInAs(desk, { id: host, name: "Host", email: "host@example.com" });
    const hostPage = await desk.newPage();
    await hostPage.goto(`/events/${eventId}`);
    await hostPage.getByRole("link", { name: "Check people in" }).click();
    await expect(hostPage.getByText("0 of 4 spots checked in")).toBeVisible();

    await hostPage.getByRole("textbox", { name: "Ticket code" }).fill(code);
    await hostPage.getByRole("button", { name: "Check in", exact: true }).click();
    await expect(hostPage.getByRole("status").filter({ hasText: "Derartu Tulu is in · 1 spot" })).toBeVisible();
    await expect(hostPage.getByText("1 of 4 spots checked in")).toBeVisible();

    await hostPage.getByRole("textbox", { name: "Ticket code" }).fill(code);
    await hostPage.getByRole("button", { name: "Check in", exact: true }).click();
    await expect(hostPage.getByRole("status").filter({ hasText: "already checked in" })).toBeVisible();

    await hostPage.getByRole("searchbox", { name: "Search by name" }).fill("haile");
    await hostPage.getByRole("button", { name: "Check in Haile Gebrselassie" }).click();
    await expect(hostPage.getByText("4 of 4 spots checked in")).toBeVisible();
    await desk.close();

    await page.reload();
    await expect(page.getByText(/^Checked in at /)).toBeVisible();
  });

  test("the host scans a ticket with the camera on a browser without a built-in QR reader, like Safari on iPhone", async ({ browser, context, page }) => {
    await signInAs(context, { id: scanned, name: "Kenenisa Bekele", email: "kenenisa@example.com" });
    await page.goto(`/events/${eventId}`);
    await page.getByRole("button", { name: "Book 1 spot" }).click();
    await page.getByRole("link", { name: "Show ticket" }).click();
    const code = (await page.locator("code").textContent())?.trim() ?? "";
    const qr = await QRCode.toDataURL(code, { margin: 4, scale: 8 });

    const desk = await browser.newContext();
    await signInAs(desk, { id: host, name: "Host", email: "host@example.com" });
    // No BarcodeDetector (as on iPhone), and a camera that films the guest's QR code.
    await desk.addInitScript((image: string) => {
      delete (window as { BarcodeDetector?: unknown }).BarcodeDetector;
      const film = async () => {
        const picture = new Image();
        picture.src = image;
        await picture.decode();
        const canvas = document.createElement("canvas");
        canvas.width = 640;
        canvas.height = 480;
        const context = canvas.getContext("2d")!;
        const draw = () => {
          context.fillStyle = "#fff";
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.drawImage(picture, (canvas.width - 400) / 2, (canvas.height - 400) / 2, 400, 400);
          requestAnimationFrame(draw);
        };
        draw();
        return canvas.captureStream(15);
      };
      Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: film } });
    }, qr);
    const hostPage = await desk.newPage();
    await hostPage.goto(`/events/${eventId}/check-in`);

    await hostPage.getByRole("button", { name: "Scan a ticket" }).click();
    await expect(hostPage.getByRole("status").filter({ hasText: "Kenenisa Bekele is in · 1 spot" })).toBeVisible({ timeout: 10_000 });
    await hostPage.getByRole("button", { name: "Stop scanning" }).click();
    await desk.close();
  });
});
