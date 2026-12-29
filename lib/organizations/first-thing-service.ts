import "server-only";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { firstThing, type FirstScreen, type FirstThing } from "@/lib/organizations/first-thing";
import { findStarted } from "@/lib/organizations/setup";
import type { Workspace } from "@/lib/organizations/workspace";

/** Asked only by a screen with nothing to show: what it says when there never was anything, or null. */
export const loadFirstThing = withErrorReporting(
  ({ organizationId }: Workspace, screen: FirstScreen) => ({ operation: "organizations.first_thing", details: { organizationId, screen } }),
  async (workspace: Workspace, screen: FirstScreen): Promise<FirstThing | null> => firstThing(screen, await findStarted(getDb(), workspace.organizationId), workspace, workspace.pausedAt !== null),
);
