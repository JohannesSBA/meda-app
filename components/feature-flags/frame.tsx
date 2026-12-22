import { connection } from "next/server";
import type { ReactNode } from "react";
import { FeatureFlagsProvider } from "@/components/feature-flags/provider";
import { loadClientFlags } from "@/lib/feature-flags/service";

/** Initial data comes from a Server Component under the app's Suspense boundary. */
export async function FeatureFlagsFrame({ children }: { children: ReactNode }) {
  await connection();
  return <FeatureFlagsProvider initialFlags={await loadClientFlags()}>{children}</FeatureFlagsProvider>;
}
