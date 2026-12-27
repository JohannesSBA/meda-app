// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { sendSamples } from "@/lib/email/preview";
import { emailSamples } from "@/lib/email/samples";

const fetchMock = vi.fn<typeof fetch>(async () => Response.json({ ID: "mp_1" }));

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockClear();
});

describe("sendSamples", () => {
  it("sends every sample to Mailpit", async () => {
    vi.stubGlobal("fetch", fetchMock);
    const total = Object.values(emailSamples()).flatMap(Object.keys).length;
    await expect(sendSamples({ MAILPIT_URL: "http://localhost:9025" })).resolves.toEqual({ count: total, inbox: "http://localhost:9025" });
    expect(fetchMock).toHaveBeenCalledTimes(total);
    for (const [url] of fetchMock.mock.calls) expect(url).toBe("http://localhost:9025/api/v1/send");
  });

  it.each([{ EMAIL_PROVIDER: "resend", RESEND_API_KEY: "re_1" }, { APP_ENV: "production", RESEND_API_KEY: "re_1" }, { EMAIL_PROVIDER: "none" }])("sends nothing with %o", async (env) => {
    vi.stubGlobal("fetch", fetchMock);
    await expect(sendSamples(env)).rejects.toThrow(/only sends to Mailpit/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
