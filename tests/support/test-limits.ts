import type { LimitAnswer } from "@/lib/limits/rules";

/** `countHold` for tests about something other than how often a person may hold spots. */
export const countHold = async (): Promise<LimitAnswer> => ({ ok: true });
