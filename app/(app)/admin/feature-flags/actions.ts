"use server";
import { revalidatePath } from "next/cache";
import { notFound, unstable_rethrow } from "next/navigation";
import { changeFeatureFlag } from "@/lib/feature-flags/manage";
import { withErrorReporting } from "@/lib/errors";
import { ADMIN_ROUTES } from "@/lib/routes";
export type FlagActionState = { status: "saved" | "conflict" | "invalid" | "error" } | null;
export const changeFeatureFlagAction = withErrorReporting({ operation: "feature_flags.action" }, async (_previous: FlagActionState, form: FormData): Promise<FlagActionState> => {
  let result;
  try {
    result = await changeFeatureFlag({ key: form.get("key"), enabled: form.get("enabled") === "true" ? true : form.get("enabled") === "false" ? false : null, version: /^\d+$/.test(String(form.get("version"))) ? Number(form.get("version")) : null });
  } catch (error) {
    unstable_rethrow(error);
    // changeFeatureFlag already reports storage errors; return feedback without claiming a save.
    return { status: "error" };
  }
  if (!result.ok && result.reason === "forbidden") notFound();
  revalidatePath(ADMIN_ROUTES.featureFlags);
  return { status: result.ok ? "saved" : result.reason };
});
