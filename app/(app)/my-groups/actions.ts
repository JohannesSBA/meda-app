"use server";

import { redirect } from "next/navigation";
import { blockedWhileViewingAs } from "@/lib/admin/viewing-as";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { startGroup as insertGroup } from "@/lib/groups/queries";
import { parseNewGroup, type NewGroupFormState } from "@/lib/groups/rules";
import { refusedByLimit } from "@/lib/limits/service";
import { SIGNED_IN_ROUTES } from "@/lib/routes";
import { getLocale } from "@/lib/i18n/server";
import { GROUPS_COPY } from "@/lib/groups-copy";

function typed(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/** The insert, with any database failure reported along with who was creating the group. */
const createGroup = withErrorReporting(
  (_db: Parameters<typeof insertGroup>[0], { userId, input }: Parameters<typeof insertGroup>[1]) => ({
    operation: "groups.create.insert",
    userId,
    details: { kind: input.kind },
  }),
  insertGroup,
);

/** Starts a group with the signed-in person as its organizer, then opens it. */
export const createGroupAction = withErrorReporting(
  { operation: "groups.create" },
  async (_previous: NewGroupFormState, formData: FormData): Promise<NewGroupFormState> => {
    const user = await getSignedInUser();
    if (!user) redirect(SIGN_IN_PATH);
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked, values: { name: typed(formData, "name"), kind: typed(formData, "kind"), area: typed(formData, "area") } };

    const parsed = parseNewGroup(formData, await getLocale());
    if (!parsed.ok) {
      return { error: parsed.error, field: parsed.field, values: { name: typed(formData, "name"), kind: typed(formData, "kind"), area: typed(formData, "area") } };
    }

    const limited = await refusedByLimit("newGroup", { account: user.id });
    if (limited) return { error: limited, values: { name: typed(formData, "name"), kind: typed(formData, "kind"), area: typed(formData, "area") } };
    const started = await createGroup(getDb(), { userId: user.id, input: parsed.input });
    if (!started.ok) {
      const errors = GROUPS_COPY[await getLocale()].form.errors;
      return { error: errors.nameTaken, values: { name: typed(formData, "name"), kind: typed(formData, "kind"), area: typed(formData, "area") } };
    }
    redirect(`${SIGNED_IN_ROUTES.myGroups}/${started.groupId}`);
  },
);
