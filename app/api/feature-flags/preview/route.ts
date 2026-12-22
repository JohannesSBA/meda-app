import { getSignedInUser } from "@/lib/auth/server";
import { withErrorReporting } from "@/lib/errors";
import { runWithFeature } from "@/lib/feature-flags/guard";
export const GET = withErrorReporting({ operation: "feature_flags.preview" }, async () => {
  const headers = { "Cache-Control": "private, no-store" };
  if (!(await getSignedInUser())) return Response.json({ error: "unauthorized" }, { status: 401, headers });
  const result = await runWithFeature("feature_flags_demo", async () => ({ available: true }));
  return Response.json(result.ok ? result.value : { error: "feature_disabled" }, { status: result.ok ? 200 : 503, headers });
});
