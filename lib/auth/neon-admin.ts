import "server-only";

/** Neon's management API. Override with NEON_API_URL only for tests. */
const DEFAULT_NEON_API_URL = "https://console.neon.tech/api/v2";

/** What the server needs to manage Neon Auth users on one branch. */
export type NeonAdminConfig = { apiUrl: string; apiKey: string; projectId: string; branchId: string };

/**
 * Reads the Neon admin settings, or throws a fix-it message naming every missing one.
 * Neon Auth doesn't let people delete their own account, so the server does it with an API key.
 */
export function readNeonAdminConfig(env: Readonly<Record<string, string | undefined>>): NeonAdminConfig {
  const apiKey = env.NEON_API_KEY?.trim();
  const projectId = env.NEON_PROJECT_ID?.trim();
  const branchId = env.NEON_BRANCH_ID?.trim();
  const missing = [
    ["NEON_API_KEY", apiKey],
    ["NEON_PROJECT_ID", projectId],
    ["NEON_BRANCH_ID", branchId],
  ]
    .filter(([, value]) => !value)
    .map(([name]) => name);
  if (missing.length > 0 || !apiKey || !projectId || !branchId) {
    throw new Error(`Deleting accounts needs ${missing.join(", ")} in the environment (see .env.example).`);
  }
  const apiUrl = env.NEON_API_URL?.trim() || DEFAULT_NEON_API_URL;
  return { apiUrl: apiUrl.replace(/\/+$/, ""), apiKey, projectId, branchId };
}

/**
 * Deletes a Neon Auth user, with their sessions, through Neon's management API. A user who is
 * already gone counts as deleted. Any other failure throws, so it gets reported.
 */
export async function deleteAuthUser(
  config: NeonAdminConfig,
  userId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  if (!userId) throw new Error("deleteAuthUser needs the person's id");
  const path = ["projects", config.projectId, "branches", config.branchId, "auth", "users", userId]
    .map(encodeURIComponent)
    .join("/");
  const response = await fetchImpl(`${config.apiUrl}/${path}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${config.apiKey}`, Accept: "application/json" },
    cache: "no-store",
  });
  if (response.ok || response.status === 404) return;
  const detail = await response.text().catch(() => "");
  throw new Error(`Neon API refused to delete the auth user: HTTP ${response.status} ${detail.slice(0, 200)}`.trim());
}
