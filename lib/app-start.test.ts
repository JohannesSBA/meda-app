import { describe, expect, it } from "vitest";
import { logAppStarted } from "@/lib/app-start";
import { createLogger, type LogEntry } from "@/lib/errors/logger";

function capture(env: Record<string, string | undefined>) {
  const entries: LogEntry[] = [];
  const logger = createLogger((entry) => entries.push(entry), () => new Date("2026-12-18T00:00:00Z"));
  logAppStarted(logger, env);
  return entries;
}

describe("logAppStarted", () => {
  it("logs one app.started line with the environment, runtime and local Mailpit", () => {
    expect(capture({ NODE_ENV: "development", NEXT_RUNTIME: "nodejs" })).toEqual([
      {
        level: "info",
        event: "app.started",
        time: "2026-12-18T00:00:00.000Z",
        environment: "development",
        runtime: "nodejs",
        email: "mailpit (http://localhost:8025)",
      },
    ]);
  });

  it("on Vercel, names the deployment and Resend without logging the key", () => {
    const [entry] = capture({
      VERCEL: "1",
      VERCEL_ENV: "production",
      NODE_ENV: "production",
      NEXT_RUNTIME: "edge",
      RESEND_API_KEY: "re_secret_key",
      VERCEL_GIT_COMMIT_SHA: "c37fdfc23c0a85423a87bf0d2d19d7f043710f3f",
    });
    expect(entry).toMatchObject({
      environment: "production",
      runtime: "edge",
      email: "resend",
      commit: "c37fdfc",
    });
    expect(JSON.stringify(entry)).not.toContain("re_secret_key");
  });

  it("says when email is off or its settings are invalid, instead of failing to start", () => {
    expect(capture({ VERCEL: "1" })[0].email).toBe("off (RESEND_API_KEY is not set)");
    expect(capture({ EMAIL_PROVIDER: "smtp" })[0].email).toMatch(/^invalid settings \(EMAIL_PROVIDER/);
  });
});
