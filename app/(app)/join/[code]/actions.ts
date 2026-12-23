"use server";

import { redirect } from "next/navigation";
import { blockedWhileViewingAs } from "@/lib/admin/viewing-as";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { withErrorReporting } from "@/lib/errors";
import { GROUPS_COPY } from "@/lib/groups-copy";
import { joinGroup } from "@/lib/groups/service";
import { groupPath } from "@/lib/routes";
import { getLocale } from "@/lib/i18n/server";

export type JoinState = { error: string } | null;

/** Joins the group whose invite code is bound as the first argument, then opens it. */
export const joinGroupAction = withErrorReporting(
  { operation: "groups.join_action" },
  async (code: string): Promise<JoinState> => {
    const user = await getSignedInUser();
    if (!user) redirect(SIGN_IN_PATH);
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const result = await joinGroup({ code, user: { id: user.id }, now: new Date() });
    if (!result.ok) return { error: GROUPS_COPY[await getLocale()].join.invalidTitle };
    redirect(groupPath(result.groupId));
  },
);
