"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { blockedWhileViewingAs } from "@/lib/admin/viewing-as";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { withErrorReporting } from "@/lib/errors";
import { getLocale } from "@/lib/i18n/server";
import { parseSpaceName, SPACE_LIMITS } from "@/lib/organizations/space-rules";
import type { SpaceChange } from "@/lib/organizations/spaces";
import { addPitch, renamePitch, restorePitch, retirePitch } from "@/lib/organizations/workspace";
import { PARTNER_SPACES_COPY } from "@/lib/partner-spaces-copy";

/** What a pitch's form shows after a submit. `name` keeps what was typed. */
/** `field` marks an error about the typed name itself: it shows beside the field, not in a toast. */
export type SpaceFormState = { notice: string } | { error: string; name?: string; field?: "name" } | null;

type Copy = (typeof PARTNER_SPACES_COPY)["en"];

/** The signed-in person's id. Whether they own the partner is checked where the change is made. */
async function requireUserId(): Promise<string> {
  const user = await getSignedInUser();
  if (!user) redirect(SIGN_IN_PATH);
  return user.id;
}

const typedName = (formData: FormData) => String(formData.get("name") ?? "");

/** What to show after a change: `notice`, or why it was refused. */
function answer(result: SpaceChange, notice: string, copy: Copy): { notice: string } | { error: string } {
  if (!result.ok) return { error: result.reason === "in-use" ? copy.errors["in-use"](result.upcoming) : copy.errors.refusals[result.reason] };
  refresh();
  return { notice };
}

/** Runs a change that takes the name from the form, which a refusal leaves as typed. */
async function withName(formData: FormData, copy: Copy, run: (name: string) => Promise<SpaceChange>, noticeFor: (name: string) => string): Promise<SpaceFormState> {
  const parsed = parseSpaceName(formData.get("name"));
  const state = parsed.ok ? answer(await run(parsed.name), noticeFor(parsed.name), copy) : { error: parsed.reason === "required" ? copy.errors.required : copy.errors["too-long"](SPACE_LIMITS.nameMax), field: "name" as const };
  return "error" in state ? { ...state, name: typedName(formData) } : state;
}

export const addSpaceAction = withErrorReporting(
  { operation: "organizations.add_space_action" },
  async (_previous: SpaceFormState, formData: FormData): Promise<SpaceFormState> => {
    const ownerId = await requireUserId();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked, name: typedName(formData) };
    const copy = PARTNER_SPACES_COPY[await getLocale()];
    return withName(formData, copy, (name) => addPitch({ ownerId, name }), copy.add.done);
  },
);

export const renameSpaceAction = withErrorReporting(
  (...[spaceId]: [string, SpaceFormState, FormData]) => ({ operation: "organizations.rename_space_action", details: { spaceId } }),
  async (spaceId: string, _previous: SpaceFormState, formData: FormData): Promise<SpaceFormState> => {
    const ownerId = await requireUserId();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked, name: typedName(formData) };
    const copy = PARTNER_SPACES_COPY[await getLocale()];
    return withName(formData, copy, (name) => renamePitch({ ownerId, spaceId, name }), () => copy.rename.done);
  },
);

export const retireSpaceAction = withErrorReporting(
  (spaceId: string) => ({ operation: "organizations.retire_space_action", details: { spaceId } }),
  async (spaceId: string): Promise<SpaceFormState> => {
    const ownerId = await requireUserId();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const copy = PARTNER_SPACES_COPY[await getLocale()];
    return answer(await retirePitch({ ownerId, spaceId, now: new Date() }), copy.retire.done, copy);
  },
);

export const restoreSpaceAction = withErrorReporting(
  (spaceId: string) => ({ operation: "organizations.restore_space_action", details: { spaceId } }),
  async (spaceId: string): Promise<SpaceFormState> => {
    const ownerId = await requireUserId();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const copy = PARTNER_SPACES_COPY[await getLocale()];
    return answer(await restorePitch({ ownerId, spaceId }), copy.restore.done, copy);
  },
);
