// @vitest-environment node
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FAKE_MAILBOX_URL } from "@/tests/support/browser/fake-mailbox";

const developerServices = {
  EMAIL_PROVIDER: "resend",
  MAILPIT_URL: "https://mail.example.invalid",
  RESEND_API_KEY: "synthetic-resend-key",
  PICTURE_BUCKET: "developer-pictures",
  PICTURE_S3_ENDPOINT: "https://storage.example.invalid",
  PICTURE_S3_ACCESS_KEY_ID: "synthetic-storage-id",
  PICTURE_S3_SECRET_ACCESS_KEY: "synthetic-storage-key",
  PICTURE_S3_REGION: "us-east-1",
  PICTURE_PUBLIC_URL: "https://pictures.example.invalid",
  BETTER_AUTH_SECRET: "synthetic-auth-secret-0123456789abcdef",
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
        // prevent .env.local from restoring a developer's live storage keys.
        const output = execFileSync(process.execPath, ["--conditions=react-server", "--import", "tsx", "-e", `
          const config = require("./playwright.config.ts").default;
          Object.assign(process.env, config.webServer.env);
          require("@next/env").loadEnvConfig(${JSON.stringify(directory)}, false, { info() {}, error() {} }, true);
          const { pictureStorageConfig } = require("./lib/pictures/store-config.ts");
          const { readEmailProvider } = require("./lib/email/email-provider.ts");
          const { readAuthConfig } = require("./lib/auth/config.ts");
          process.stdout.write(JSON.stringify({
            pictures: pictureStorageConfig(process.env),
            email: readEmailProvider(process.env),
            developerSecret: readAuthConfig(process.env).secret === ${JSON.stringify(developerServices.BETTER_AUTH_SECRET)},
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
          email: { kind: "mailpit", url: FAKE_MAILBOX_URL },
          developerSecret: false,
        });
      } finally {
        rmSync(directory, { recursive: true, force: true });
      }
    });
  }
});
