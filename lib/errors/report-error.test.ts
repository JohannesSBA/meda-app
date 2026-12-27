import { DrizzleQueryError } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { readAlertConfig } from "@/lib/errors/alert-config";
import { createLogger, type LogEntry } from "@/lib/errors/logger";
import { createErrorReporter, summarize } from "@/lib/errors/report-error";
import type { EmailMessage, EmailSender } from "@/lib/email/send-email";

function setup({ sendEmail }: { sendEmail?: EmailSender | null } = {}) {
  let clock = new Date("2026-12-17T10:00:00Z").getTime();
  const logs: LogEntry[] = [];
  const emails: EmailMessage[] = [];
  const sender =
    sendEmail === null
      ? undefined
      : (sendEmail ??
        (async (message: EmailMessage) => {
          emails.push(message);
          return { id: "email_1" };
        }));
  let nextId = 0;
  const report = createErrorReporter({
    config: readAlertConfig({ RESEND_API_KEY: "k", APP_ENV: "production" }),
    logger: createLogger((entry) => logs.push(entry), () => new Date(clock)),
    sendEmail: sender,
    now: () => new Date(clock),
    newId: () => `inc${++nextId}`,
  });
  return { report, logs, emails, advance: (ms: number) => (clock += ms) };
}

const loginContext = {
  operation: "auth.login",
  userId: "user_42",
  request: { method: "POST", path: "/login" },
  details: { email: "abebe@example.com", password: "correct-horse" },
};

describe("createErrorReporter", () => {
  it("logs and emails a login failure without leaking the password", async () => {
    const { report, logs, emails } = setup();

    const incident = await report(new Error("session store unavailable"), loginContext);

    expect(incident).toEqual({
      id: "inc1",
      fingerprint: "auth.login|Error|session store unavailable",
      email: "sent",
    });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      level: "error",
      event: "backend.error",
      incidentId: "inc1",
      operation: "auth.login",
      userId: "user_42",
      details: { email: "abebe@example.com", password: "[redacted]" },
      error: { name: "Error", message: "session store unavailable" },
    });

    expect(emails).toHaveLength(1);
    const [email] = emails;
    expect(email.to).toEqual(["johannesseleshi@gmail.com"]);
    expect(email.subject).toBe("[Meda production] auth.login failed: session store unavailable");
    expect(email.text).toContain("Incident: inc1");
    expect(email.text).toContain("User: user_42");
    expect(email.text).toContain("Request: POST /login");
    expect(email.text).toContain('"password": "[redacted]"');
    expect(email.text).not.toContain("correct-horse");
    expect(email.text).toMatch(/Stack:\nError: session store unavailable/);
  });

  it("keeps the values of a failed query out of the log and the email", async () => {
    const { report, logs, emails } = setup();
    await report(new DrizzleQueryError("select * from guests where name ilike $1", ["%Tirunesh%"], new Error("timeout")), { operation: "organizations.guests" });
    expect(JSON.stringify([logs, emails])).not.toContain("Tirunesh");
    expect(emails[0].text).toContain("select * from guests where name ilike $1");
  });

  it("emails Postgres's own reason when a query fails behind another error", async () => {
    const { report, emails } = setup();
    const refused = Object.assign(new Error("remaining connection slots are reserved"), { code: "53300" });
    const failed = new DrizzleQueryError("select 1 where token = $1", ["session-token"], refused);
    await report(new Error("Failed to get session", { cause: failed }), { operation: "route:/api/feature-flags" });
    expect(emails[0].text).toContain("remaining connection slots are reserved");
    expect(emails[0].text).toContain("53300");
    expect(emails[0].text).not.toContain("session-token");
  });

  it("emails the same error once per throttle window but logs every occurrence", async () => {
    const { report, logs, emails, advance } = setup();

    expect((await report(new Error("db timeout"), loginContext)).email).toBe("sent");
    advance(14 * 60_000);
    expect((await report(new Error("db timeout"), loginContext)).email).toBe("throttled");
    expect((await report(new Error("other"), loginContext)).email).toBe("sent");
    advance(60_000);
    expect((await report(new Error("db timeout"), loginContext)).email).toBe("sent");

    expect(emails).toHaveLength(3);
    expect(logs.filter((entry) => entry.event === "backend.error")).toHaveLength(4);
  });

  it("reports one error object only once, even if it is seen twice", async () => {
    const { report, emails } = setup();
    const error = new Error("boom");

    await report(error, loginContext);
    const second = await report(error, { operation: "action:/login" });

    expect(second).toMatchObject({ id: "inc1", email: "already-reported" });
    expect(emails).toHaveLength(1);
  });

  it("never throws when the email fails, logs why, and retries next time", async () => {
    const failing = vi.fn<EmailSender>().mockRejectedValue(new Error("Resend answered 500"));
    const { report, logs } = setup({ sendEmail: failing });

    await expect(report(new Error("boom"), loginContext)).resolves.toMatchObject({ email: "failed" });
    expect(logs[1]).toMatchObject({
      event: "error_alert.email_failed",
      incidentId: "inc1",
      error: { message: "Resend answered 500" },
    });

    await report(new Error("boom"), loginContext);
    expect(failing).toHaveBeenCalledTimes(2);
  });

  it("redacts secrets in the request's query string", async () => {
    const { report, logs, emails } = setup();
    await report(new Error("boom"), {
      operation: "payments.callback",
      request: { method: "GET", path: "/callback?token=SECRET123&tx_ref=t1" },
    });

    expect(logs[0]).toMatchObject({
      request: { path: "/callback?token=%5Bredacted%5D&tx_ref=t1" },
    });
    expect(emails[0].text).not.toContain("SECRET123");
  });

  it("never throws, even when the context cannot be logged", async () => {
    const { report } = setup();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const hostile = {
      get boom() {
        throw new Error("getter exploded");
      },
    };

    await expect(
      report(new Error("original"), { operation: "op", details: { hostile } }),
    ).resolves.toMatchObject({ id: "unreported", email: "failed" });
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("error_alert.report_failed"));
    vi.mocked(console.error).mockRestore();
  });

  it("logs and emails an error whose details hold an invalid date", async () => {
    const { report, emails } = setup();
    const incident = await report(new Error("boom"), {
      operation: "op",
      details: { startsAt: new Date("not a date") },
    });
    expect(incident.email).toBe("sent");
    expect(emails[0].text).toContain('"startsAt": "Invalid Date"');
  });

  it("only logs when no email sender is configured", async () => {
    const { report, logs } = setup({ sendEmail: null });
    expect((await report(new Error("boom"), loginContext)).email).toBe("disabled");
    expect(logs).toHaveLength(1);
  });

  it("shortens very long messages in the subject", async () => {
    const { report, emails } = setup();
    await report(new Error("x".repeat(500)), { operation: "op" });
    expect(emails[0].subject.length).toBeLessThan(200);
    expect(emails[0].subject.endsWith("…")).toBe(true);
  });
});

describe("summarize", () => {
  it("keeps the Next.js digest and a redacted cause", () => {
    const error = Object.assign(new Error("render failed", { cause: { token: "t", code: 7 } }), {
      digest: "123",
    });
    expect(summarize(error)).toMatchObject({
      name: "Error",
      message: "render failed",
      digest: "123",
      cause: { token: "[redacted]", code: 7 },
    });
  });

  it("describes thrown values that are not Errors", () => {
    expect(summarize("plain string")).toEqual({ name: "NonErrorThrown", message: "plain string" });
    expect(summarize({ code: 1, secret: "s" })).toEqual({
      name: "NonErrorThrown",
      message: '{"code":1,"secret":"[redacted]"}',
    });
  });
});
