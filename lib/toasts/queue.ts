/**
 * Toasts (issue #102): short messages about something the person just did. This file is the pure
 * queue; app/_components/toaster.tsx shows it. See AGENTS.md §17, "Messages and toasts".
 */

/** `error` stays longer and is announced at once (role="alert"); the others wait their turn (role="status"). */
export type ToastKind = "error" | "success" | "info";

export type ToastInput = { kind: ToastKind; text: string };
export type Toast = ToastInput & { id: number };

/** At most this many show at once; the oldest goes first. */
export const TOAST_LIMIT = 3;

/** How long a toast stays, in milliseconds, unless it is closed, hovered or focused. */
export const TOAST_DURATION_MS: Record<ToastKind, number> = { success: 5000, info: 5000, error: 8000 };

/** Adds a toast, newest first, dropping the oldest past the limit. A blank message adds nothing. */
export function addToast(queue: readonly Toast[], toast: Toast): Toast[] {
  if (!toast.text.trim()) return [...queue];
  return [toast, ...queue].slice(0, TOAST_LIMIT);
}

export function removeToast(queue: readonly Toast[], id: number): Toast[] {
  return queue.filter((toast) => toast.id !== id);
}

/**
 * The toast for a server action's result, for the two shapes Meda's actions return:
 * `{ error } | { notice }` and `{ tone, message }`. Anything else (null, idle) shows nothing.
 */
export function toastFromState(state: unknown): ToastInput | null {
  if (!state || typeof state !== "object") return null;
  const record = state as Record<string, unknown>;
  // Errors about inputs (`field`, or `fieldErrors` for several) stay beside them (fieldErrorOf), never in a toast,
  // in either shape.
  if (typeof record.error === "string") return typeof record.field === "string" || isRecord(record.fieldErrors) ? null : { kind: "error", text: record.error };
  if (typeof record.notice === "string") return { kind: "success", text: record.notice };
  if (typeof record.message === "string") {
    if (typeof record.field === "string") return null;
    const tone = record.tone;
    if (tone === "error") return { kind: "error", text: record.message };
    if (tone === "warn") return { kind: "info", text: record.message };
    return { kind: "success", text: record.message };
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * The error an action's state has about one input, by the input's `name`, or null: either
 * `{ error, field }` (or `{ tone: "error", message, field }`) for one input, or
 * `{ error, fieldErrors: { [name]: message } }` for several.
 */
export function fieldErrorOf(state: unknown, field: string): string | null {
  if (!isRecord(state)) return null;
  if (isRecord(state.fieldErrors)) {
    const message = state.fieldErrors[field];
    return typeof message === "string" ? message : null;
  }
  if (state.field !== field) return null;
  if (typeof state.error === "string") return state.error;
  return state.tone === "error" && typeof state.message === "string" ? state.message : null;
}
