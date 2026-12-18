import type { GroupRole } from "@/lib/groups/rules";

/**
 * Who may change a group's membership (issue #34). Pure: lib/groups/members.ts reads the facts
 * under a lock and asks these.
 */

/** An invite code as Meda makes them: 32 lowercase hex characters. */
export function isInviteCode(value: string): boolean {
  return /^[0-9a-f]{32}$/.test(value);
}

export type MemberChangeRefusal = "not-organizer" | "not-member" | "self" | "organizer";

/**
 * Organizers can remove members. Nobody removes themselves this way (they leave instead), and
 * organizers can't remove each other, so no organizer can take a group from another.
 */
export function decideRemove({
  actorRole,
  targetRole,
  isSelf,
}: {
  actorRole: GroupRole | null;
  targetRole: GroupRole | null;
  isSelf: boolean;
}): { ok: true } | { ok: false; reason: MemberChangeRefusal } {
  if (actorRole !== "organizer") return { ok: false, reason: "not-organizer" };
  if (isSelf) return { ok: false, reason: "self" };
  if (targetRole === null) return { ok: false, reason: "not-member" };
  if (targetRole === "organizer") return { ok: false, reason: "organizer" };
  return { ok: true };
}

/** Organizers can make a member an organizer too. */
export function decidePromote({
  actorRole,
  targetRole,
}: {
  actorRole: GroupRole | null;
  targetRole: GroupRole | null;
}): { ok: true } | { ok: false; reason: MemberChangeRefusal } {
  if (actorRole !== "organizer") return { ok: false, reason: "not-organizer" };
  if (targetRole === null) return { ok: false, reason: "not-member" };
  if (targetRole === "organizer") return { ok: false, reason: "organizer" };
  return { ok: true };
}

export type LeaveDecision =
  | { ok: true; deleteGroup: boolean }
  | { ok: false; reason: "not-member" | "last-organizer" };

/**
 * Anyone can leave. The last person out deletes the group. The last organizer can't leave while
 * others remain: they make someone else an organizer first, so a group is never left unrun.
 */
export function decideLeave({
  role,
  organizers,
  members,
}: {
  role: GroupRole | null;
  organizers: number;
  members: number;
}): LeaveDecision {
  if (role === null) return { ok: false, reason: "not-member" };
  if (members <= 1) return { ok: true, deleteGroup: true };
  if (role === "organizer" && organizers <= 1) return { ok: false, reason: "last-organizer" };
  return { ok: true, deleteGroup: false };
}
