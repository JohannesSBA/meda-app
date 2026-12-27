import { defineConfig, devices } from "@playwright/test";
import { E2E_CRON_SECRET, E2E_DATABASE_URL } from "./tests/support/browser/database";
import { FAKE_CHAPA_URL } from "./tests/support/browser/fake-chapa";
import { FAKE_MAILBOX_URL } from "./tests/support/browser/fake-mailbox";
import { E2E_AUTH_SECRET } from "./tests/support/browser/session";

const PORT = Number(process.env.E2E_PORT ?? 3100);
const BASE_URL = `http://localhost:${PORT}`;

/**
 * End-to-end tests run against the production build: run `npm run build` first, or set E2E_IMAGE.
 * Set PLAYWRIGHT_CHROMIUM_EXECUTABLE to use a Chromium that is already installed
 * instead of the one `npx playwright install chromium` downloads.
 */
/** Switches the global `chapa_payments` flag off, so it can't run beside specs that take payments. */
const PAYMENTS_OFF_SPEC = "payments-off.spec.ts";
/** Switches the global `public_marketplace` flag off, so it can't run beside specs that browse or sign up. */
const PUBLIC_SIDE_OFF_SPEC = "public-side-off.spec.ts";
const ALONE = [PAYMENTS_OFF_SPEC, PUBLIC_SIDE_OFF_SPEC];

/** Tests a built Docker image instead of the local build, as CI does (docs/local-setup.md, step 13). */
const IMAGE = process.env.E2E_IMAGE;

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined;

/**
 * Settings for the app under test. tests/support/browser/session.ts signs people in with the same secret. The app
 * uses the e2e database (tests/support/browser/database.ts), never the one in your .env.
 */
const APP_SETTINGS = {
  APP_ENV: "test",
  DATABASE_URL: E2E_DATABASE_URL,
  BETTER_AUTH_SECRET: E2E_AUTH_SECRET,
  // Emails go to the fake mailbox started in tests/support/browser/global-setup.ts, even with local Resend settings.
  EMAIL_PROVIDER: "mailpit",
  MAILPIT_URL: FAKE_MAILBOX_URL,
  // Payments go to the fake Chapa started in tests/support/browser/global-setup.ts, never the real one.
  CHAPA_API_URL: FAKE_CHAPA_URL,
  // The admin refunds spec signs in as this id (tests/browser.tests/admin-refunds.spec.ts).
  CHAPA_SECRET_KEY: "CHASECK_TEST-e2e-placeholder",
  CHAPA_WEBHOOK_SECRET: "e2e-webhook-secret",
  APP_URL: BASE_URL,
  // The scheduled-job spec calls cron routes with this (tests/browser.tests/hold-expiry.spec.ts).
  CRON_SECRET: E2E_CRON_SECRET,
  // Event and group pictures go to Postgres, not a storage bucket (tests/browser.tests/pictures.spec.ts).
  PICTURE_STORAGE: "database",
  // Empty strings also stop Next's dotenv loader from restoring local bucket credentials.
  PICTURE_BUCKET: "",
  PICTURE_S3_ENDPOINT: "",
  PICTURE_S3_ACCESS_KEY_ID: "",
  PICTURE_S3_SECRET_ACCESS_KEY: "",
  PICTURE_S3_REGION: "",
  PICTURE_PUBLIC_URL: "",
};

/** Creates the e2e database first, because the image migrates it on start. Passes each setting by name, so Docker reads its value from the environment Playwright gives the command. */
const runImage = `npx tsx tests/support/browser/create-database.ts && docker run --rm --network host ${[...Object.keys(APP_SETTINGS), "PORT"].map((name) => `--env ${name}`).join(" ")} ${IMAGE}`;

export default defineConfig({
  testDir: "./tests/browser.tests",
  globalSetup: "./tests/support/browser/global-setup.ts",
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
    { name: "desktop", testIgnore: ALONE, use: { ...devices["Desktop Chrome"] } },
    { name: "phone", testIgnore: ALONE, use: { ...devices["Pixel 7"] } },
    // After everything else, one size at a time.
    { name: "payments-off-desktop", testMatch: PAYMENTS_OFF_SPEC, dependencies: ["desktop", "phone"], use: { ...devices["Desktop Chrome"] } },
    { name: "payments-off-phone", testMatch: PAYMENTS_OFF_SPEC, dependencies: ["payments-off-desktop"], use: { ...devices["Pixel 7"] } },
    { name: "public-side-off-desktop", testMatch: PUBLIC_SIDE_OFF_SPEC, dependencies: ["payments-off-phone"], use: { ...devices["Desktop Chrome"] } },
    { name: "public-side-off-phone", testMatch: PUBLIC_SIDE_OFF_SPEC, dependencies: ["public-side-off-desktop"], use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: IMAGE ? runImage : "npm run start",
    // A page that needs no feature flag: the database is only set up after the app answers.
    url: `${BASE_URL}/terms`,
    // An existing app could use a developer's database and real services instead.
    reuseExistingServer: false,
    timeout: 60_000,
    // Docker forwards the signal to the container; killing the command at once would leave it running.
    gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
    env: { ...APP_SETTINGS, PORT: String(PORT) },
  },
});
