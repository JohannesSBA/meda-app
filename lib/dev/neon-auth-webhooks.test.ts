import { describe, expect, it, vi } from "vitest";
import {
  createNeonWebhookClient,
  findTunnelUrl,
  readNeonWebhookSettings,
  retry,
} from "@/lib/dev/neon-auth-webhooks";

const settings = { apiKey: "napi_k", projectId: "rapid-cherry-1", branchId: "br-dev-1" };
const BRANCH = "https://console.neon.tech/api/v2/projects/rapid-cherry-1/branches/br-dev-1";

describe("readNeonWebhookSettings", () => {
  it("reads the three settings", () => {
    expect(
      readNeonWebhookSettings({ NEON_API_KEY: " napi_k ", NEON_PROJECT_ID: "rapid-cherry-1", NEON_DEV_BRANCH_ID: "br-dev-1" }),
    ).toEqual(settings);
  });

  it("names every missing setting and where to find it", () => {
    expect(() => readNeonWebhookSettings({ NEON_PROJECT_ID: "p" })).toThrow(
      /NEON_API_KEY: Neon Console > Account settings[\s\S]*NEON_DEV_BRANCH_ID/,
    );
  });
});

describe("findTunnelUrl", () => {
  it("finds the trycloudflare URL in cloudflared's banner", () => {
    const banner = "INF |  https://quiet-river-bold-fox.trycloudflare.com                    |\nINF Registered";
    expect(findTunnelUrl(banner)).toBe("https://quiet-river-bold-fox.trycloudflare.com");
    expect(findTunnelUrl("INF Requesting new quick Tunnel on trycloudflare.com...")).toBeNull();
  });
});

describe("createNeonWebhookClient", () => {
  it("turns the email webhooks on for the tunnel, then off", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({}));
    const neon = createNeonWebhookClient(settings, fetchImpl);

    await neon.enable("https://quiet-river.trycloudflare.com/");
    await neon.disable();

    const [enableUrl, enableInit] = fetchImpl.mock.calls[0];
    expect(enableUrl).toBe(`${BRANCH}/auth/webhooks`);
    expect(enableInit?.method).toBe("PUT");
    expect(new Headers(enableInit?.headers).get("authorization")).toBe("Bearer napi_k");
    expect(JSON.parse(String(enableInit?.body))).toEqual({
      enabled: true,
      webhook_url: "https://quiet-river.trycloudflare.com/api/webhooks/neon-auth",
      enabled_events: ["send.otp", "send.magic_link"],
      timeout_seconds: 5,
    });
    expect(JSON.parse(String(fetchImpl.mock.calls[1][1]?.body))).toEqual({ enabled: false });
  });

  it("refuses the production (default) branch", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ branch: { name: "main", default: true } }));
    await expect(createNeonWebhookClient(settings, fetchImpl).assertDevBranch()).rejects.toThrow(/production/);
    expect(fetchImpl.mock.calls[0][0]).toBe(BRANCH);
  });

  it("accepts the dev branch and says what Neon answered when it refuses", async () => {
    const ok = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ branch: { name: "dev", default: false } }));
    await expect(createNeonWebhookClient(settings, ok).assertDevBranch()).resolves.toBe("dev");

    const refused = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('{"code":"INVALID_WEBHOOK_URL_FORMAT"}', { status: 400 }));
    await expect(createNeonWebhookClient(settings, refused).enable("https://x.trycloudflare.com")).rejects.toThrow(
      /400.*INVALID_WEBHOOK_URL_FORMAT/,
    );
  });
});

describe("retry", () => {
  it("retries until the attempt succeeds, and gives up after the last try", async () => {
    const sleep = vi.fn(async () => {});
    const flaky = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new Error("dns")).mockResolvedValue("ok");
    await expect(retry(flaky, { sleep })).resolves.toBe("ok");
    expect(sleep).toHaveBeenCalledTimes(1);

    const failing = vi.fn<() => Promise<string>>().mockRejectedValue(new Error("still dns"));
    await expect(retry(failing, { tries: 3, sleep })).rejects.toThrow("still dns");
    expect(failing).toHaveBeenCalledTimes(3);
  });
});
