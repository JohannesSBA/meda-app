import { expect, test } from "@playwright/test";

for (const locale of ["en-US", "am-ET"]) {
  test.describe(`bundled fonts (${locale})`, () => {
    test.use({ locale });

    test("loads the Latin and Ethiopic variable faces from Meda", async ({ page }) => {
      const responses: { url: string; status: number }[] = [];
      page.on("response", (response) => {
        if (response.request().resourceType() === "font") {
          responses.push({ url: response.url(), status: response.status() });
        }
      });
      await page.goto("/events");
      await expect(page.getByRole("searchbox", {
        name: locale === "am-ET" ? "ዝግጅቶችን ይፈልጉ" : "Search events",
      })).toBeVisible();

      const faces = await page.evaluate(async () => {
        const styles = getComputedStyle(document.documentElement);
        const load = async (variable: string, text: string) => {
          const family = styles.getPropertyValue(variable).split(",")[0].trim();
          const [face] = await document.fonts.load(`400 20px ${family}`, text);
          if (!face) throw new Error(`No font face loaded for ${variable}`);
          return { status: face.status, weight: face.weight, stretch: face.stretch, unicodeRange: face.unicodeRange };
        };
        return {
          figtree: await load("--font-figtree", "Meda, Éthiopie"),
          anybody: await load("--font-anybody", "Meda, Éthiopie"),
          ethiopic: await load("--font-ethiopic", "ሜዳ አማርኛ"),
        };
      });

      expect(faces.figtree).toMatchObject({ status: "loaded", weight: "300 900" });
      expect(faces.anybody).toMatchObject({ status: "loaded", weight: "100 900", stretch: "50% 150%" });
      expect(faces.ethiopic).toMatchObject({ status: "loaded", weight: "100 900", stretch: "62.5% 100%" });
      expect(faces.ethiopic.unicodeRange).toContain("U+1200-139F");
      expect(responses.length).toBeGreaterThanOrEqual(3);
      for (const response of responses) {
        expect(new URL(response.url).origin).toBe(new URL(page.url()).origin);
        expect(response.status).toBe(200);
      }
    });
  });
}
