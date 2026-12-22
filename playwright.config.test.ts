// @vitest-environment node
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const developerServices = {
  EMAIL_PROVIDER: "resend",
  RESEND_API_KEY: "synthetic-resend-key",
  PICTURE_BUCKET: "developer-pictures",
  PICTURE_S3_ENDPOINT: "https://storage.example.invalid",
  PICTURE_S3_ACCESS_KEY_ID: "synthetic-storage-id",
  PICTURE_S3_SECRET_ACCESS_KEY: "synthetic-storage-key",
  PICTURE_S3_REGION: "us-east-1",
  PICTURE_PUBLIC_URL: "https://pictures.example.invalid",
  NEON_AUTH_BASE_URL: "https://developer-auth.example.invalid/meda_app/auth",
  NEON_AUTH_COOKIE_SECRET: "synthetic-cookie-secret-0123456789abcdef",
  NEON_API_KEY: "synthetic-neon-key",
  NEON_PROJECT_ID: "developer-project",
  NEON_BRANCH_ID: "developer-branch",
};

describe("the Playwright app's external services", () => {
  for (const source of ["the parent process", ".env.local"] as const) {
    it(`keeps email and pictures local when developer credentials come from ${source}`, () => {
      const directory = mkdtempSync(join(tmpdir(), "meda-e2e-env-"));
      try {
        const inheritedEnv = { ...process.env };
        for (const name of Object.keys(developerServices)) delete inheritedEnv[name];
        if (source === ".env.local") {
          writeFileSync(join(directory, ".env.local"), Object.entries(developerServices).map(([name, value]) => `${name}=${value}`).join("\n"));
        }
        // Use Next's real dotenv loader in an isolated process: empty explicit variables must
        // prevent .env.local from restoring a developer's live storage or management keys.
        const output = execFileSync(process.execPath, ["--conditions=react-server", "--import", "tsx", "-e", `
          const config = require("./playwright.config.ts").default;
          Object.assign(process.env, config.webServer.env);
          require("@next/env").loadEnvConfig(${JSON.stringify(directory)}, false, { info() {}, error() {} }, true);
          const { pictureStorageConfig } = require("./lib/pictures/store-config.ts");
          const { readEmailProvider, createEmailSender } = require("./lib/email/email-provider.ts");
          const { readNeonAdminConfig } = require("./lib/auth/neon-admin.ts");
          const { readAuthConfig } = require("./lib/auth/config.ts");
          const provider = readEmailProvider(process.env);
          let managementConfigured = true;
          try { readNeonAdminConfig(process.env); } catch { managementConfigured = false; }
          process.stdout.write(JSON.stringify({
            pictures: pictureStorageConfig(process.env),
            emailSenderEnabled: Boolean(createEmailSender(provider, { from: "setup@example.invalid" })),
            managementConfigured,
            authHost: new URL(readAuthConfig(process.env).baseUrl).hostname,
          }));
        `], {
          cwd: process.cwd(),
          encoding: "utf8",
          env: {
            ...inheritedEnv,
            ...(source === "the parent process" ? developerServices : {}),
            NODE_ENV: "production",
          },
        });
        expect(JSON.parse(output)).toEqual({
          pictures: { driver: "database" },
          emailSenderEnabled: false,
          managementConfigured: false,
          authHost: "auth.example.invalid",
        });
      } finally {
        rmSync(directory, { recursive: true, force: true });
      }
    });
  }
});
