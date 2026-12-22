import { defineConfig, devices } from "@playwright/test";
import { E2E_ADMIN_ID, E2E_CRON_SECRET, E2E_DATABASE_URL } from "./e2e/database";
import { FAKE_CHAPA_URL } from "./e2e/fake-chapa";

const PORT = Number(process.env.E2E_PORT ?? 3100);
const BASE_URL = `http://localhost:${PORT}`;

/**
 * End-to-end tests run against the production build: run `npm run build` first, or set E2E_IMAGE.
 * Set PLAYWRIGHT_CHROMIUM_EXECUTABLE to use a Chromium that is already installed
 * instead of the one `npx playwright install chromium` downloads.
 */
/** Switches the global `chapa_payments` flag off, so it can't run beside specs that take payments. */
const PAYMENTS_OFF_SPEC = "payments-off.spec.ts";

/** Tests a built Docker image instead of the local build, as CI does (docs/local-setup.md, step 13). */
const IMAGE = process.env.E2E_IMAGE;

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined;

/**
 * Settings for the app under test. Placeholder Neon Auth settings let auth pages and the account
 * redirect work offline; no test signs in for real (e2e/session.ts shares the cookie secret). The
 * app uses the e2e database (e2e/database.ts), never the one in your .env.
 */
const APP_SETTINGS = {
  APP_ENV: "test",
  DATABASE_URL: E2E_DATABASE_URL,
  NEON_AUTH_BASE_URL: "https://auth.example.invalid/neondb/auth",
  NEON_AUTH_COOKIE_SECRET:
    process.env.NEON_AUTH_COOKIE_SECRET ?? "e2e-placeholder-cookie-secret-0123456789",
  // Account settings tests stop before Neon calls; never inherit management access.
  NEON_API_KEY: "",
  // Booking, host-message and alert emails must stay off even with local Resend settings.
  EMAIL_PROVIDER: "none",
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
  // Empty strings also stop Next's dotenv loader from restoring local bucket credentials.
  PICTURE_BUCKET: "",
  PICTURE_S3_ENDPOINT: "",
  PICTURE_S3_ACCESS_KEY_ID: "",
  PICTURE_S3_SECRET_ACCESS_KEY: "",
  PICTURE_S3_REGION: "",
  PICTURE_PUBLIC_URL: "",
};

/** Creates the e2e database first, because the image migrates it on start. Passes each setting by name, so Docker reads its value from the environment Playwright gives the command. */
const runImage = `npx tsx e2e/create-database.ts && docker run --rm --network host ${[...Object.keys(APP_SETTINGS), "PORT"].map((name) => `--env ${name}`).join(" ")} ${IMAGE}`;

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
    { name: "desktop", testIgnore: PAYMENTS_OFF_SPEC, use: { ...devices["Desktop Chrome"] } },
    { name: "phone", testIgnore: PAYMENTS_OFF_SPEC, use: { ...devices["Pixel 7"] } },
    // After everything else, one size at a time.
    { name: "payments-off-desktop", testMatch: PAYMENTS_OFF_SPEC, dependencies: ["desktop", "phone"], use: { ...devices["Desktop Chrome"] } },
    { name: "payments-off-phone", testMatch: PAYMENTS_OFF_SPEC, dependencies: ["payments-off-desktop"], use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: IMAGE ? runImage : "npm run start",
    url: BASE_URL,
    // An existing app could use a developer's database and real services instead.
    reuseExistingServer: false,
    timeout: 60_000,
    // Docker forwards the signal to the container; killing the command at once would leave it running.
    gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
    env: { ...APP_SETTINGS, PORT: String(PORT) },
  },
});
