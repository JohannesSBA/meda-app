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
    expect(capture({ NEXT_RUNTIME: "nodejs" })).toEqual([
      {
        level: "info",
        event: "app.started",
        time: "2026-12-18T00:00:00.000Z",
        environment: "local",
        runtime: "nodejs",
        email: "mailpit (http://localhost:8025)",
      },
    ]);
  });

  it("in production, names the commit and Resend without logging the key", () => {
    const [entry] = capture({
      APP_ENV: "production",
      NEXT_RUNTIME: "edge",
      RESEND_API_KEY: "re_secret_key",
      APP_COMMIT: "c37fdfc23c0a85423a87bf0d2d19d7f043710f3f",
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
    expect(capture({ APP_ENV: "production" })[0].email).toBe("off (RESEND_API_KEY is not set)");
    expect(capture({ EMAIL_PROVIDER: "smtp" })[0].email).toMatch(/^invalid settings \(EMAIL_PROVIDER/);
  });
});

describe("shouldEmailAppStart", () => {
  it("emails local and production starts of the Node server only", () => {
    expect(shouldEmailAppStart({ NEXT_RUNTIME: "nodejs" })).toBe(true);
    expect(shouldEmailAppStart({})).toBe(true);
    expect(shouldEmailAppStart({ APP_ENV: "production" })).toBe(true);
    expect(shouldEmailAppStart({ NEXT_RUNTIME: "edge" })).toBe(false);
  });

  it("doesn't email from tests", () => {
    expect(shouldEmailAppStart({ APP_ENV: "test", NEXT_RUNTIME: "nodejs" })).toBe(false);
  });
});

describe("emailAppStarted", () => {
  it("emails Mailpit with the running commit and its settings", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ ID: "mp_1" }));
    const logger = createLogger(() => {});
    const result = await emailAppStarted({
      env: { NEXT_RUNTIME: "nodejs", APP_COMMIT: "c37fdfc23c0a" },
      logger,
      now: () => new Date("2026-12-18T00:00:00Z"),
      fetchImpl,
    });

    expect(result).toBe("sent");
    const body = JSON.parse(String(fetchImpl.mock.calls[0][1]?.body));
    expect(body.Subject).toBe("[Meda local] App started (c37fdfc)");
    expect(body.Text).toContain(
      [
        "Meda started at 2026-12-18T00:00:00.000Z.",
        "",
        "Environment: local",
        "Runtime: nodejs",
        "Email: mailpit (http://localhost:8025)",
        "Commit: c37fdfc",
      ].join("\n"),
    );
  });
});
