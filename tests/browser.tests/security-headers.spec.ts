import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { addPeople } from "@/tests/support/test-people";
import { E2E_ADMIN_ID, openTestDatabase } from "@/tests/support/browser/database";
import { signInAs } from "@/tests/support/browser/session";

/** Collects everything the browser blocks because of the security policy, on every page `page` opens. */
async function watchBlocked(page: Page): Promise<string[]> {
  const blocked: string[] = [];
  await page.exposeFunction("noteBlocked", (what: string) => void blocked.push(what));
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      (window as unknown as { noteBlocked: (what: string) => void }).noteBlocked(`${event.effectiveDirective} ${event.blockedURI} on ${location.pathname}`);
    });
  });
  return blocked;
}

test.describe("browser protections", () => {
  const database = openTestDatabase();
  const host = `host-${randomUUID()}`;
  let eventId = "";

  test.beforeAll(async () => {
    await addPeople(database.db, host);
    const [row] = await database.db
      .insert(database.schema.events)
      .values({
        title: `Protected ${randomUUID().slice(0, 8)} run`,
        kind: "Run club",
        venue: "Meskel Square",
        area: "Kirkos",
        latitude: 9.0105,
        longitude: 38.7613,
        startsAt: new Date(Date.UTC(2099, 0, 10, 5)),
        durationMinutes: 60,
        priceSantim: 0,
        capacity: 20,
        organizerId: host,
      })
      .returning({ id: database.schema.events.id });
    eventId = row.id;
  });

  test.afterAll(async () => {
    await database.db.delete(database.schema.events).where(eq(database.schema.events.id, eventId));
    await database.db.delete(database.schema.users).where(eq(database.schema.users.id, host));
    await database.close();
  });

  test("sends them on public, signed-in and admin pages and on api answers", async ({ context, page }) => {
    await signInAs(context, { id: E2E_ADMIN_ID, name: "Meda Admin" });
    for (const path of ["/", "/events", `/events/${eventId}`, "/terms", "/dashboard", "/admin", "/api/feature-flags"]) {
      const headers = (await page.request.get(path)).headers();
      expect(headers["content-security-policy"], path).toContain("frame-ancestors 'none'");
      expect(headers["content-security-policy"], path).not.toContain("unsafe-eval");
      expect(headers["x-frame-options"], path).toBe("DENY");
      expect(headers["x-content-type-options"], path).toBe("nosniff");
      expect(headers["permissions-policy"], path).toContain("microphone=()");
      expect(headers["strict-transport-security"], path).toContain("max-age=");
    }
  });

  test("keeps the stricter rules on screens with account details", async ({ context, page }) => {
    await signInAs(context, { id: host, name: "Tirunesh Dibaba" });
    const account = (await page.request.get("/settings")).headers();
    expect(account["referrer-policy"]).toBe("same-origin");
    expect(account["cache-control"]).toContain("no-store");
    expect((await page.request.get("/events")).headers()["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  });

  test("blocks nothing the main screens need", async ({ context, page }) => {
    const blocked = await watchBlocked(page);
    await signInAs(context, { id: host, name: "Tirunesh Dibaba" });
    for (const path of ["/events", "/events?view=map", `/events/${eventId}`, `/events/${eventId}/check-in`, "/events/new", "/dashboard", "/settings"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    }
    await context.clearCookies();
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    expect(blocked).toEqual([]);
  });

  test("blocks a script from another site", async ({ page }) => {
    const blocked = await watchBlocked(page);
    await page.goto("/events");
    await page.evaluate(() => {
      const script = document.createElement("script");
      script.src = "https://evil.example.com/steal.js";
      document.head.append(script);
    });
    await expect.poll(() => blocked).toEqual([expect.stringContaining("script-src-elem https://evil.example.com")]);
  });
});
