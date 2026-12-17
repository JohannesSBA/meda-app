import { describe, expect, it } from "vitest";
import {
  DEFAULT_ALERT_EMAIL_FROM,
  DEFAULT_ALERT_EMAIL_TO,
  readAlertConfig,
} from "@/lib/errors/alert-config";

describe("readAlertConfig", () => {
  it("defaults to the owner's address and a 15 minute throttle", () => {
    expect(readAlertConfig({})).toEqual({
      to: [DEFAULT_ALERT_EMAIL_TO],
      from: DEFAULT_ALERT_EMAIL_FROM,
      resendApiKey: undefined,
      throttleMs: 15 * 60_000,
      environment: "development",
    });
  });

  it("reads every setting from the environment", () => {
    expect(
      readAlertConfig({
        ERROR_ALERT_EMAIL_TO: "ops@meda.et, dev@meda.et",
        ERROR_ALERT_EMAIL_FROM: "Alerts <alerts@meda.et>",
        RESEND_API_KEY: " re_123 ",
        ERROR_ALERT_THROTTLE_MINUTES: "0",
        VERCEL_ENV: "production",
        NODE_ENV: "production",
      }),
    ).toEqual({
      to: ["ops@meda.et", "dev@meda.et"],
      from: "Alerts <alerts@meda.et>",
      resendApiKey: "re_123",
      throttleMs: 0,
      environment: "production",
    });
  });

  it("rejects a malformed recipient", () => {
    expect(() => readAlertConfig({ ERROR_ALERT_EMAIL_TO: "not-an-email" })).toThrow(
      /invalid address: "not-an-email"/,
    );
  });

  it("rejects a throttle that is not a non-negative number", () => {
    expect(() => readAlertConfig({ ERROR_ALERT_THROTTLE_MINUTES: "soon" })).toThrow(/THROTTLE/);
    expect(() => readAlertConfig({ ERROR_ALERT_THROTTLE_MINUTES: "-1" })).toThrow(/THROTTLE/);
  });
});
