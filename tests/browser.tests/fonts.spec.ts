import { expect, test, type Page } from "@playwright/test";

/** The most a first visit may spend on fonts, in kilobytes. They are the heaviest part of a page on a slow connection. */
const PAGES = [
  { language: "English", locale: "en-US", search: "Search events", mostKilobytes: 60 },
  { language: "Amharic", locale: "am-ET", search: "ዝግጅቶችን ይፈልጉ", mostKilobytes: 140 },
];

type FontFile = { url: string; status: number; bytes: number };

function watchFonts(page: Page): Promise<FontFile>[] {
  const files: Promise<FontFile>[] = [];
  page.on("response", (response) => {
    if (response.request().resourceType() !== "font") return;
    files.push(response.body().then((body) => ({ url: response.url(), status: response.status(), bytes: body.length })));
  });
  return files;
}

for (const { language, locale, search, mostKilobytes } of PAGES) {
  test.describe(`fonts on ${language} pages`, () => {
    test.use({ locale });

    test("come from Meda and stay light", async ({ page }) => {
      const fonts = watchFonts(page);
      await page.goto("/auth/sign-in");
      await expect(page.getByRole("button", { name: /አማርኛ|English/ })).toBeVisible();
      await page.evaluate(() => document.fonts.ready.then(() => undefined));

      const files = await Promise.all(fonts);
      expect(files.length).toBeGreaterThanOrEqual(2);
      for (const file of files) {
        expect(new URL(file.url).origin).toBe(new URL(page.url()).origin);
        expect(file.status).toBe(200);
      }
      expect(files.reduce((sum, file) => sum + file.bytes, 0) / 1024).toBeLessThan(mostKilobytes);
    });

    test("cover Latin, Amharic and other Ethiopic letters", async ({ page }) => {
      await page.goto("/events");
      await expect(page.getByRole("searchbox", { name: search })).toBeVisible();

      const loaded = await page.evaluate(async () => {
        const styles = getComputedStyle(document.documentElement);
        const load = async (variable: string, font: string, text: string) => {
          const family = styles.getPropertyValue(variable).split(",")[0].trim();
          return (await document.fonts.load(`${font} 20px ${family}`, text)).map((face) => face.status);
        };
        return {
          figtree: await load("--font-figtree", "400", "Meda, Éthiopie"),
          anybody: await load("--font-anybody", "560", "Meda, Éthiopie"),
          ethiopic: await load("--font-ethiopic", "400", "ሜዳ አማርኛ"),
          ethiopicExtended: await load("--font-ethiopic-extended", "400", "ᎀ ⶀ"),
          languageNames: await load("--font-language-names", "600", "አማርኛ"),
        };
      });

      expect(loaded).toEqual({
        figtree: ["loaded"],
        anybody: ["loaded"],
        ethiopic: ["loaded"],
        ethiopicExtended: ["loaded"],
        languageNames: ["loaded"],
      });
    });
  });
}
