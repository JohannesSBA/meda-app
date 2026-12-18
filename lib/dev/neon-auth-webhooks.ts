/**
 * Dev tooling: points a Neon branch's auth webhooks at a public URL (a tunnel to your laptop)
 * and turns them off again. Neon Auth then sends sign-up codes and reset emails to our webhook
 * route, which emails them to Mailpit, instead of mailing the real inbox.
 * https://neon.com/docs/auth/guides/webhooks#configure-webhooks
 */
const NEON_API = "https://console.neon.tech/api/v2";
export const WEBHOOK_PATH = "/api/webhooks/neon-auth";
export const EMAIL_EVENTS = ["send.otp", "send.magic_link"] as const;

type Env = Record<string, string | undefined>;

export type NeonWebhookSettings = { apiKey: string; projectId: string; branchId: string };

/** Reads the Neon settings the tunnel needs, saying which are missing and where to get them. */
export function readNeonWebhookSettings(env: Env): NeonWebhookSettings {
  const missing: string[] = [];
  const read = (name: string, hint: string) => {
    const value = env[name]?.trim();
    if (!value) missing.push(`${name}: ${hint}`);
    return value ?? "";
  };
  const settings = {
    apiKey: read("NEON_API_KEY", "Neon Console > Account settings > API keys > Create new API key"),
    projectId: read("NEON_PROJECT_ID", "Neon Console > project meda > Settings > Project ID"),
    branchId: read("NEON_DEV_BRANCH_ID", "the id of the dev branch (br-...), from Neon Console > Branches > dev"),
  };
  if (missing.length) throw new Error(`Set these in .env first:\n  ${missing.join("\n  ")}`);
  return settings;
}

/** Finds the public URL in cloudflared's output ("https://<words>.trycloudflare.com"). */
export function findTunnelUrl(output: string): string | null {
  return /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(output)?.[0] ?? null;
}

export function createNeonWebhookClient(
  { apiKey, projectId, branchId }: NeonWebhookSettings,
  fetchImpl: typeof fetch = fetch,
) {
  const branchUrl = `${NEON_API}/projects/${encodeURIComponent(projectId)}/branches/${encodeURIComponent(branchId)}`;
  const call = async (url: string, init: RequestInit = {}) => {
    const response = await fetchImpl(url, {
      ...init,
      headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json", "Content-Type": "application/json" },
      signal: AbortSignal.timeout(15_000),
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`Neon API ${init.method ?? "GET"} ${url} answered ${response.status}: ${text}`);
    return text ? (JSON.parse(text) as unknown) : null;
  };

  return {
    /** Refuses the project's default branch: that is production, and must keep its own email. */
    async assertDevBranch(): Promise<string> {
      const body = (await call(branchUrl)) as { branch?: { name?: string; default?: boolean } };
      if (body.branch?.default) {
        throw new Error(
          `Branch ${branchId} ("${body.branch.name}") is the project's default (production) branch. Use the dev branch.`,
        );
      }
      return body.branch?.name ?? branchId;
    },
    async enable(publicUrl: string): Promise<void> {
      await call(`${branchUrl}/auth/webhooks`, {
        method: "PUT",
        body: JSON.stringify({
          enabled: true,
          webhook_url: `${publicUrl.replace(/\/$/, "")}${WEBHOOK_PATH}`,
          enabled_events: EMAIL_EVENTS,
          timeout_seconds: 5,
        }),
      });
    },
    /** Neon goes back to sending its own emails. */
    async disable(): Promise<void> {
      await call(`${branchUrl}/auth/webhooks`, { method: "PUT", body: JSON.stringify({ enabled: false }) });
    },
  };
}

/** Retries `attempt` while a new tunnel hostname is still reaching DNS. */
export async function retry<T>(
  attempt: () => Promise<T>,
  { tries = 10, delayMs = 3_000, sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)) } = {},
): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await attempt();
    } catch (error) {
      if (i >= tries) throw error;
      await sleep(delayMs);
    }
  }
}
