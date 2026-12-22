import { readAppUrl } from "@/lib/app-url";
import { withErrorReporting } from "@/lib/errors";
import { changeFeatureFlag, flagAdminId, loadFlagManagement } from "@/lib/feature-flags/manage";
const HEADERS = { "Cache-Control": "private, no-store" };
export const GET = withErrorReporting({ operation: "feature_flags.api.manage" }, async () => {
  const data = await loadFlagManagement();
  return Response.json(data ?? { error: "not_found" }, { status: data ? 200 : 404, headers: HEADERS });
});
export const PATCH = withErrorReporting({ operation: "feature_flags.api.update" }, async (request: Request) => {
  if (!(await flagAdminId())) return Response.json({ error: "not_found" }, { status: 404, headers: HEADERS });
  // Not request.url: behind a proxy or in a container it holds the address the server listens on.
  if (request.headers.get("origin") !== readAppUrl()) return Response.json({ error: "origin" }, { status: 403, headers: HEADERS });
  let input: unknown;
  try {
    const text = await request.text();
    if (text.length > 4096) return Response.json({ error: "invalid" }, { status: 400, headers: HEADERS });
    input = JSON.parse(text);
  } catch { return Response.json({ error: "invalid" }, { status: 400, headers: HEADERS }); }
  const result = await changeFeatureFlag(input);
  const status = result.ok ? 200 : result.reason === "forbidden" ? 404 : result.reason === "conflict" ? 409 : 400;
  return Response.json(result, { status, headers: HEADERS });
});
