import { defineConfig, devices } from "@playwright/test";
import { E2E_ADMIN_ID, E2E_CRON_SECRET, E2E_DATABASE_URL } from "./e2e/database";
import { FAKE_CHAPA_URL } from "./e2e/fake-chapa";

const PORT = Number(process.env.E2E_PORT ?? 3100);
const BASE_URL = `http://localhost:${PORT}`;

/**
 * End-to-end tests run against the production build: run `npm run build` first.
 * Set PLAYWRIGHT_CHROMIUM_EXECUTABLE to use a Chromium that is already installed
 * instead of the one `npx playwright install chromium` downloads.
 */
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined;

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    launchOptions: { executablePath },
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: `npm run start -- --port ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    // Placeholder Neon Auth settings so auth pages and the account redirect work offline.
    // No test signs in for real; a real .env.local still wins when it sets these.
    // The app uses the e2e database (see e2e/database.ts), never the one in your .env.
    env: {
      DATABASE_URL: E2E_DATABASE_URL,
      NEON_AUTH_BASE_URL: process.env.NEON_AUTH_BASE_URL ?? "https://auth.example.invalid/neondb/auth",
      NEON_AUTH_COOKIE_SECRET:
        process.env.NEON_AUTH_COOKIE_SECRET ?? "e2e-placeholder-cookie-secret-0123456789",
      // Payments go to the fake Chapa started in e2e/global-setup.ts, never the real one.
      CHAPA_API_URL: FAKE_CHAPA_URL,
      // The admin refunds spec signs in as this id (e2e/admin-refunds.spec.ts).
      ADMIN_USER_IDS: E2E_ADMIN_ID,
      CHAPA_SECRET_KEY: "CHASECK_TEST-e2e-placeholder",
      CHAPA_WEBHOOK_SECRET: "e2e-webhook-secret",
      APP_URL: BASE_URL,
      // The scheduled-job spec calls cron routes with this (e2e/hold-expiry.spec.ts).
      CRON_SECRET: E2E_CRON_SECRET,
      // Event and group pictures go to Postgres, not Neon object storage (e2e/pictures.spec.ts).
      PICTURE_STORAGE: "database",
    },
  },
});
