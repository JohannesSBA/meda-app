"use server";

import { redirect } from "next/navigation";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { createGroup as insertGroup } from "@/lib/groups/queries";
import { parseNewGroup, type NewGroupFormState } from "@/lib/groups/rules";
import { SIGNED_IN_ROUTES } from "@/lib/routes";
import { getLocale } from "@/lib/i18n/server";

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

    const parsed = parseNewGroup(formData, await getLocale());
    if (!parsed.ok) {
      return { error: parsed.error, values: { name: typed(formData, "name"), kind: typed(formData, "kind"), area: typed(formData, "area") } };
    }

    const id = await createGroup(getDb(), { userId: user.id, input: parsed.input });
    redirect(`${SIGNED_IN_ROUTES.myGroups}/${id}`);
  },
);
