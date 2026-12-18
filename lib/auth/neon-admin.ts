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
 * already gone counts as deleted, but only once the project and branch are confirmed to exist:
 * a wrong NEON_PROJECT_ID or NEON_BRANCH_ID also answers 404, and treating that as success would
 * wipe the person's Meda data while their sign-in lives on. Any other failure throws, so it gets reported.
 */
export async function deleteAuthUser(
  config: NeonAdminConfig,
  userId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  if (!userId) throw new Error("deleteAuthUser needs the person's id");
  const branchPath = ["projects", config.projectId, "branches", config.branchId].map(encodeURIComponent).join("/");
  const headers = { Authorization: `Bearer ${config.apiKey}`, Accept: "application/json" };
  const response = await fetchImpl(`${config.apiUrl}/${branchPath}/auth/users/${encodeURIComponent(userId)}`, {
    method: "DELETE",
    headers,
    cache: "no-store",
  });
  if (response.ok) return;
  if (response.status === 404) {
    const branch = await fetchImpl(`${config.apiUrl}/${branchPath}`, { headers, cache: "no-store" });
    if (branch.ok) return;
    throw new Error(
      `Neon API answered 404 for the auth user, and the branch lookup failed with HTTP ${branch.status}: check NEON_PROJECT_ID and NEON_BRANCH_ID.`,
    );
  }
  const detail = await response.text().catch(() => "");
  throw new Error(`Neon API refused to delete the auth user: HTTP ${response.status} ${detail.slice(0, 200)}`.trim());
}
