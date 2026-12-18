import type { Metadata } from "next";
import { DASHBOARD_COPY } from "@/lib/dashboard-copy";

export const metadata: Metadata = { title: DASHBOARD_COPY.metaTitle };

/** Where people land after signing in. Empty for now: the header is the whole screen. */
export default function DashboardPage() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 md:px-8">
      <h1 className="sr-only">{DASHBOARD_COPY.title}</h1>
    </main>
  );
}
