import { defineConfig, devices } from "@playwright/test";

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
    env: {
      NEON_AUTH_BASE_URL: process.env.NEON_AUTH_BASE_URL ?? "https://auth.example.invalid/neondb/auth",
      NEON_AUTH_COOKIE_SECRET:
        process.env.NEON_AUTH_COOKIE_SECRET ?? "e2e-placeholder-cookie-secret-0123456789",
    },
  },
});
