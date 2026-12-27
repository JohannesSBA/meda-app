import { expect, test } from "@playwright/test";
import { signInAs } from "@/tests/support/browser/session";

test("shows the logo beside Meda's name on the sign-in page", async ({ page }) => {
  await page.goto("/auth/sign-in");
  const home = page.getByRole("link", { name: "Meda", exact: true });
  await expect(home).toBeVisible();
  await expect(home.locator("svg")).toBeVisible();
});

test("gives browsers and phones the logo as an icon, signed out", async ({ page, request }) => {
  await page.goto("/auth/sign-in");
  const linked = await page
    .locator('link[rel="icon"], link[rel="apple-touch-icon"]')
    .evaluateAll((links) => links.map((link) => (link as HTMLLinkElement).href));
  expect(linked.length).toBeGreaterThanOrEqual(3);

  const manifestPath = await page.locator('link[rel="manifest"]').getAttribute("href");
  const manifest: { icons: { src: string }[] } = await (await request.get(manifestPath!)).json();
  for (const address of [...linked, ...manifest.icons.map((icon) => icon.src)]) {
    const answer = await request.get(address, { maxRedirects: 0 });
    expect(answer.status(), address).toBe(200);
    expect(answer.headers()["content-type"], address).toMatch(/^image\//);
  }
});

test("leaves the app header on one row, with a named link home", async ({ context, page }) => {
  await signInAs(context, { name: "Hana Bekele" });
  await page.goto("/dashboard");
  const header = page.getByRole("banner");
  const home = await header.getByRole("link", { name: "Meda home" }).boundingBox();
  const account = await header.getByRole("button", { name: /Hana Bekele|account/i }).boundingBox();
  const middle = (box: typeof home) => box!.y + box!.height / 2;
  expect(Math.abs(middle(home) - middle(account))).toBeLessThan(8);
});
