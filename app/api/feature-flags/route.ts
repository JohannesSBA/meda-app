import { getSignedInUser } from "@/lib/auth/server";
import { withErrorReporting } from "@/lib/errors";
import { loadClientFlags } from "@/lib/feature-flags/service";

export const GET = withErrorReporting({ operation: "feature_flags.api.read" }, async () => {
  if (!(await getSignedInUser())) return Response.json({ error: "unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  return Response.json(await loadClientFlags(), { headers: { "Cache-Control": "private, no-store" } });
});
