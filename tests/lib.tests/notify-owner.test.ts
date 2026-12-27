import { describe, expect, it, vi } from "vitest";
import { createLogger, type LogEntry } from "@/lib/errors/logger";
import { notifyOwner } from "@/lib/notify-owner";

function setup(env: Record<string, string | undefined>, fetchImpl?: typeof fetch) {
  const logs: LogEntry[] = [];
  const logger = createLogger((entry) => logs.push(entry));
  const run = () => notifyOwner({ status: "info", subject: "Build succeeded", text: "Body" }, { env, logger, fetchImpl });
  return { run, logs };
}

describe("notifyOwner", () => {
  it("emails the alert recipients through Mailpit locally, tagged with the environment", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ ID: "mp_1" }));
    const { run } = setup({ ERROR_ALERT_EMAIL_TO: "ops@meda.et" }, fetchImpl);

    await expect(run()).resolves.toBe("sent");

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("http://localhost:8025/api/v1/send");
    const body = JSON.parse(String(init?.body));
    expect(body.To).toEqual([{ Email: "ops@meda.et" }]);
    expect(body.Subject).toBe("[Meda local] Build succeeded");
    expect(body.Text).toMatch(/^For your information: Build succeeded\n\nBody\n/);
    expect(body.HTML).toContain("Build succeeded</h1>");
  });

  it("goes through Resend in production", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ id: "re_1" }));
    const { run } = setup({ APP_ENV: "production", RESEND_API_KEY: "re_k" }, fetchImpl);

    await expect(run()).resolves.toBe("sent");
    expect(fetchImpl.mock.calls[0][0]).toBe("https://api.resend.com/emails");
    expect(JSON.parse(String(fetchImpl.mock.calls[0][1]?.body)).subject).toBe("[Meda production] Build succeeded");
  });

  it("logs and carries on when email is off, settings are bad, or sending fails", async () => {
    const off = setup({ APP_ENV: "production" });
    await expect(off.run()).resolves.toBe("disabled");
    expect(off.logs[0]).toMatchObject({ event: "notify.email_disabled", reason: "RESEND_API_KEY is not set" });

    const bad = setup({ EMAIL_PROVIDER: "fax" });
    await expect(bad.run()).resolves.toBe("failed");
    expect(bad.logs[0]).toMatchObject({ event: "notify.email_failed", error: expect.stringMatching(/EMAIL_PROVIDER/) });

    const down = setup({}, vi.fn<typeof fetch>().mockRejectedValue(new TypeError("fetch failed")));
    await expect(down.run()).resolves.toBe("failed");
    expect(down.logs[0]).toMatchObject({ event: "notify.email_failed", error: expect.stringMatching(/Mailpit running/) });
  });
});
