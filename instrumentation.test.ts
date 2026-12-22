import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const request = { path: "/events?page=2", method: "GET", headers: { cookie: "session=abc" } };
const context = {
  routerKind: "App Router",
  routePath: "/events",
  routeType: "render",
  renderSource: "react-server-components",
  revalidateReason: undefined,
} as const;

describe("onRequestError", () => {
  let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;

  beforeEach(() => {
    vi.resetModules();
    // Production unless a test says otherwise, so email goes to Resend.
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("APP_ENV", "production");
    vi.stubEnv("APP_URL", "https://meda.example");
    vi.stubEnv("EMAIL_PROVIDER", "");
    vi.stubEnv("MAILPIT_URL", "");
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("ERROR_ALERT_EMAIL_TO", "");
    fetchMock = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({ id: "email_1" }));
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("does not run Node startup in the Edge runtime", async () => {
    vi.stubEnv("NEXT_RUNTIME", "edge");
    vi.stubEnv("APP_ENV", "invalid");
    vi.stubEnv("APP_URL", "");
    const exit = vi.spyOn(process, "exit").mockImplementation(() => {
      throw new Error("Node startup ran in Edge");
    });
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const { register } = await import("@/instrumentation");

    await register();

    expect(exit).not.toHaveBeenCalled();
    expect(info).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("logs app.started once when the server starts", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    const { register } = await import("@/instrumentation");

    await register();

    expect(console.info).toHaveBeenCalledTimes(1);
    expect(JSON.parse(vi.mocked(console.info).mock.calls[0][0])).toMatchObject({
      level: "info",
      event: "app.started",
      email: "resend",
    });
  });

  it("emails the local Mailpit when the app starts on a developer's machine", async () => {
    vi.stubEnv("APP_ENV", "local");
    vi.spyOn(console, "info").mockImplementation(() => {});
    fetchMock.mockImplementation(async () => Response.json({ ID: "mailpit_1" }));
    const { register } = await import("@/instrumentation");

    await register();

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:8025/api/v1/send");
    expect(JSON.parse(String(init?.body)).Subject).toMatch(/App started/);
  });

  it("emails the owner through Resend when a release starts in production", async () => {
    vi.stubEnv("APP_COMMIT", "c37fdfc23c0a");
    vi.spyOn(console, "info").mockImplementation(() => {});
    const { register } = await import("@/instrumentation");

    await register();

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(JSON.parse(String(init?.body)).subject).toBe("[Meda production] App started (c37fdfc)");
  });

  it("refuses to start with an unknown APP_ENV, or in production without an address", async () => {
    vi.spyOn(process, "exit").mockImplementation((code) => {
      throw new Error(`exit ${code}`);
    });
    const { register } = await import("@/instrumentation");

    vi.stubEnv("APP_ENV", "staging");
    await expect(register()).rejects.toThrow("exit 1");
    expect(console.error).toHaveBeenLastCalledWith(expect.stringContaining("APP_ENV must be"));

    vi.stubEnv("APP_ENV", "production");
    vi.stubEnv("APP_URL", "");
    await expect(register()).rejects.toThrow("exit 1");
    expect(console.error).toHaveBeenLastCalledWith(expect.stringContaining("APP_URL must be set"));
  });

  it("does not email when the app starts for tests", async () => {
    vi.stubEnv("APP_ENV", "test");
    vi.spyOn(console, "info").mockImplementation(() => {});
    const { register } = await import("@/instrumentation");

    await register();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(["nodejs", "edge"])("logs and emails uncaught server errors in %s", async (runtime) => {
    vi.stubEnv("NEXT_RUNTIME", runtime);
    const { onRequestError } = await import("@/instrumentation");

    await onRequestError(new Error("events query failed"), request, context);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    const body = JSON.parse(String(init?.body));
    expect(body.to).toEqual(["johannesseleshi@gmail.com"]);
    expect(body.subject).toContain("render:/events failed: events query failed");
    expect(body.text).toContain("Request: GET /events?page=2");
    expect(body.text).not.toContain("session=abc");

    const logged = JSON.parse(vi.mocked(console.error).mock.calls[0][0]);
    expect(logged).toMatchObject({ event: "backend.error", operation: "render:/events" });
  });

  it("sends alerts to the local Mailpit, not Resend, when running on a developer's machine", async () => {
    vi.stubEnv("APP_ENV", "local");
    fetchMock.mockImplementation(async () => Response.json({ ID: "mailpit_1" }));
    const { onRequestError } = await import("@/instrumentation");

    await onRequestError(new Error("events query failed"), request, context);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:8025/api/v1/send");
    const body = JSON.parse(String(init?.body));
    expect(body.To).toEqual([{ Email: "johannesseleshi@gmail.com" }]);
    expect(body.Subject).toContain("render:/events failed: events query failed");
  });

  it("does not report again an error a withErrorReporting wrapper already reported", async () => {
    const { withErrorReporting } = await import("@/lib/errors");
    const { onRequestError } = await import("@/instrumentation");
    const action = withErrorReporting({ operation: "auth.login" }, async () => {
      throw new Error("login failed");
    });

    const error = await action().catch((caught: unknown) => caught);
    await onRequestError(error, request, { ...context, routeType: "action" });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("still logs, without emailing, when no Resend key is set", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const { onRequestError } = await import("@/instrumentation");

    await onRequestError(new Error("boom"), request, context);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("error_alert.email_disabled"));
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("backend.error"));
  });

  it("keeps logging, without emailing, when EMAIL_PROVIDER is not one it knows", async () => {
    vi.stubEnv("EMAIL_PROVIDER", "carrier-pigeon");
    const { onRequestError } = await import("@/instrumentation");

    await onRequestError(new Error("boom"), request, context);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("error_alert.email_config_invalid"));
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("backend.error"));
  });

  it("keeps logging errors when the alert settings are invalid", async () => {
    vi.stubEnv("ERROR_ALERT_EMAIL_TO", "nope");
    const { onRequestError } = await import("@/instrumentation");

    await onRequestError(new Error("boom"), request, context);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("error_alert.config_invalid"));
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("backend.error"));
  });
});
