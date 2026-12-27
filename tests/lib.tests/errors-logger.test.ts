import { afterEach, describe, expect, it, vi } from "vitest";
import { consoleLogWriter, createLogger, type LogEntry } from "@/lib/errors/logger";

const fixedNow = () => new Date("2026-12-17T10:00:00Z");

describe("createLogger", () => {
  it("writes one entry with level, event, time and redacted fields", () => {
    const entries: LogEntry[] = [];
    const log = createLogger((entry) => entries.push(entry), fixedNow);

    log.error("auth.login_failed", { email: "a@b.et", password: "secret!" });

    expect(entries).toEqual([
      {
        level: "error",
        event: "auth.login_failed",
        time: "2026-12-17T10:00:00.000Z",
        email: "a@b.et",
        password: "[redacted]",
      },
    ]);
  });

  it("does not let fields overwrite level, event or time", () => {
    const entries: LogEntry[] = [];
    createLogger((entry) => entries.push(entry), fixedNow).info("x", { level: "error", event: "y" });
    expect(entries[0]).toMatchObject({ level: "info", event: "x" });
  });
});

describe("consoleLogWriter", () => {
  afterEach(() => vi.restoreAllMocks());

  it("sends each level to the matching console method as one JSON line", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const base = { event: "e", time: "t" };

    consoleLogWriter({ ...base, level: "error" });
    consoleLogWriter({ ...base, level: "warn" });
    consoleLogWriter({ ...base, level: "info" });

    expect(JSON.parse(error.mock.calls[0][0])).toEqual({ ...base, level: "error" });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(info).toHaveBeenCalledTimes(1);
  });
});
