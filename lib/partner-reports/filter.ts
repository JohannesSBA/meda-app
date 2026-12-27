import { parsePitch, type SearchParams } from "@/lib/organizations/event-filter";
import { addDays, addMonths, mondayOf, parseDay } from "@/lib/organizations/calendar";
import { addisAbabaDate } from "@/lib/time";

/** Which days and pitch a partner's report is about (MED-63), read from the address and written back to it. Pure. */

export const REPORT_PRESETS = ["today", "week", "month", "last_month"] as const;
export type ReportPreset = (typeof REPORT_PRESETS)[number];

/** `from` and `to` are days in Addis Ababa, both included. `preset` is null for days someone picked. */
export type ReportFilter = { preset: ReportPreset | null; from: string; to: string; spaceId: string | null };

/** The tables of a report someone can download. */
export const REPORT_TABLES = ["summary", "bookings", "payments", "guests", "unpaid"] as const;
export type ReportTable = (typeof REPORT_TABLES)[number];

/** The longest report, so one never reads years of bookings at once. */
export const REPORT_MAX_DAYS = 366;

function presetDays(preset: ReportPreset, now: Date): { from: string; to: string } {
  const today = addisAbabaDate(now);
  if (preset === "today") return { from: today, to: today };
  if (preset === "week") return { from: mondayOf(today), to: addDays(mondayOf(today), 6) };
  const month = addMonths(today.slice(0, 7), preset === "month" ? 0 : -1);
  return { from: `${month}-01`, to: addDays(`${addMonths(month, 1)}-01`, -1) };
}

/** `?from=` and `?to=` when both are days, else `?range=`, else this month. A stretch that's too long keeps its last days. */
export function parseReportFilter(params: SearchParams, now: Date): ReportFilter {
  const spaceId = parsePitch(params);
  const [first, second] = [parseDay(params.from), parseDay(params.to)];
  if (first && second) {
    const [from, to] = first <= second ? [first, second] : [second, first];
    const earliest = addDays(to, 1 - REPORT_MAX_DAYS);
    return { preset: null, from: from < earliest ? earliest : from, to, spaceId };
  }
  const preset = REPORT_PRESETS.find((known) => known === params.range) ?? "month";
  return { preset, ...presetDays(preset, now), spaceId };
}

/** The address of `path` for the same report. */
export function reportHref(path: string, { preset, from, to, spaceId }: ReportFilter, more: Record<string, string> = {}): string {
  const days: Record<string, string> = preset === null ? { from, to } : preset === "month" ? {} : { range: preset };
  const params = new URLSearchParams({ ...days, ...(spaceId ? { pitch: spaceId } : {}), ...more });
  return params.size > 0 ? `${path}?${params}` : path;
}
