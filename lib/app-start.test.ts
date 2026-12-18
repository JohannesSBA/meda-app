import { describe, expect, it, vi } from "vitest";
import { emailAppStarted, logAppStarted, shouldEmailAppStart } from "@/lib/app-start";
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

describe("shouldEmailAppStart", () => {
  it("emails local starts of the Node server only", () => {
    expect(shouldEmailAppStart({ NEXT_RUNTIME: "nodejs" })).toBe(true);
    expect(shouldEmailAppStart({})).toBe(true);
    expect(shouldEmailAppStart({ NEXT_RUNTIME: "edge" })).toBe(false);
  });

  it("doesn't email every Vercel cold start or CI run", () => {
    expect(shouldEmailAppStart({ VERCEL: "1", NEXT_RUNTIME: "nodejs" })).toBe(false);
    expect(shouldEmailAppStart({ GITHUB_ACTIONS: "true" })).toBe(false);
  });
});

describe("emailAppStarted", () => {
  it("emails Mailpit with how the app started", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ ID: "mp_1" }));
    const logger = createLogger(() => {});
    const result = await emailAppStarted({
      env: { NODE_ENV: "development", NEXT_RUNTIME: "nodejs" },
      logger,
      now: () => new Date("2026-12-18T00:00:00Z"),
      fetchImpl,
    });

    expect(result).toBe("sent");
    const body = JSON.parse(String(fetchImpl.mock.calls[0][1]?.body));
    expect(body.Subject).toBe("[Meda development] App started (next dev)");
    expect(body.Text).toBe(
      [
        "Meda started at 2026-12-18T00:00:00.000Z.",
        "",
        "Command: next dev",
        "Environment: development",
        "Runtime: nodejs",
        "Email: mailpit (http://localhost:8025)",
      ].join("\n"),
    );
  });
});
