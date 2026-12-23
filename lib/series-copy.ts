import { formatDay, formatList, weekdayName } from "@/lib/format";
import { defineCopies } from "@/lib/i18n/copy";
import type { Locale } from "@/lib/i18n/locales";
import { WEEKDAYS, type SeriesPattern, type SeriesRepeats } from "@/lib/series/rules";

/** Words for recurring events (MED-53). */
const en = {
  form: {
    repeats: { label: "Repeats", options: { no: "Doesn't repeat", weekly: "On days of the week", monthly: "Once a month" } satisfies Record<"no" | SeriesRepeats, string> },
    hint: "The first date is the first day that fits, from the date above. Meda adds every date in the next 12 weeks.",
    intervalWeeks: { label: "How often", option: (weeks: number) => (weeks === 1 ? "Every week" : `Every ${weeks} weeks`) },
    weekdays: "On these days",
    monthWeek: "Which week",
    monthDay: "Day",
    ends: { label: "Ends", options: { never: "Never", on: "On a day", after: "After a number of dates" } },
    endsOn: "Last day",
    maxDates: "Number of dates",
    errors: {
      weekdays: "Pick at least one day.",
      endsOn: "Pick the last day.",
      noDates: "No date fits before that day. Pick a later one.",
      maxDates: (min: number, max: number) => `Enter a whole number from ${min} to ${max}.`,
    },
  },
  /** By which week of the month, from the first to the last. */
  ordinals: ["First", "Second", "Third", "Fourth", "Last"],
  everyDay: "Every day",
  weekly: (weeks: number, days: string) => (weeks === 1 ? `Every ${days}` : `Every ${weeks} weeks on ${days}`),
  monthly: (ordinal: string, day: string) => `${ordinal} ${day} of every month`,
  until: (pattern: string, day: string) => `${pattern}, until ${day}`,
  times: (pattern: string, dates: number) => `${pattern}, ${dates} dates`,
  mark: "Repeats",
  event: {
    title: "Recurring event",
    onlyThisDate: "What you change or cancel here is for this date only.",
    seeAll: "See all its dates",
  },
};

/** The Amharic is a draft for a native speaker to check. */
export const SERIES_COPY = defineCopies(en, {
  form: {
    repeats: { label: "ይደጋገማል", options: { no: "አይደጋገምም", weekly: "በሳምንቱ ቀናት", monthly: "በወር አንድ ጊዜ" } },
    hint: "የመጀመሪያው ቀን ከላይ ካለው ቀን ጀምሮ የሚስማማው የመጀመሪያ ቀን ነው። Meda በሚቀጥሉት 12 ሳምንታት ያሉትን ቀኖች ሁሉ ይጨምራል።",
    intervalWeeks: { label: "በየስንት ጊዜው", option: (weeks) => (weeks === 1 ? "በየሳምንቱ" : `በየ${weeks} ሳምንቱ`) },
    weekdays: "በእነዚህ ቀናት",
    monthWeek: "የትኛው ሳምንት",
    monthDay: "ቀን",
    ends: { label: "የሚያበቃው", options: { never: "አያበቃም", on: "በተወሰነ ቀን", after: "ከተወሰኑ ቀኖች በኋላ" } },
    endsOn: "የመጨረሻው ቀን",
    maxDates: "የቀኖች ብዛት",
    errors: {
      weekdays: "ቢያንስ አንድ ቀን ይምረጡ።",
      endsOn: "የመጨረሻውን ቀን ይምረጡ።",
      noDates: "ከዚያ ቀን በፊት የሚስማማ ቀን የለም። ከዚያ በኋላ ያለ ቀን ይምረጡ።",
      maxDates: (min, max) => `ከ${min} እስከ ${max} ያለ ሙሉ ቁጥር ያስገቡ።`,
    },
  },
  ordinals: ["የመጀመሪያው", "ሁለተኛው", "ሦስተኛው", "አራተኛው", "የመጨረሻው"],
  everyDay: "በየቀኑ",
  weekly: (weeks, days) => (weeks === 1 ? `በየሳምንቱ ${days}` : `በየ${weeks} ሳምንቱ ${days}`),
  monthly: (ordinal, day) => `በየወሩ ${ordinal} ${day}`,
  until: (pattern, day) => `${pattern}፣ እስከ ${day}`,
  times: (pattern, dates) => `${pattern}፣ ${dates} ቀኖች`,
  mark: "ይደጋገማል",
  event: {
    title: "ተደጋጋሚ ዝግጅት",
    onlyThisDate: "እዚህ የሚቀይሩት ወይም የሚሰርዙት ለዚህ ቀን ብቻ ነው።",
    seeAll: "ሁሉንም ቀኖቹን ይመልከቱ",
  },
});

/** "Every Tuesday and Thursday, until Mar 5, 2027". */
export function describePattern(pattern: SeriesPattern, locale: Locale): string {
  const copy = SERIES_COPY[locale];
  const days = formatList(pattern.weekdays.map((day) => weekdayName(day, locale)), locale);
  const words =
    pattern.repeats === "monthly"
      ? copy.monthly(copy.ordinals[(pattern.monthWeek ?? 1) - 1], days)
      : pattern.weekdays.length === WEEKDAYS.length && pattern.intervalWeeks === 1
        ? copy.everyDay
        : copy.weekly(pattern.intervalWeeks ?? 1, days);
  if (pattern.endsOn) return copy.until(words, formatDay(pattern.endsOn, locale));
  return pattern.maxDates ? copy.times(words, pattern.maxDates) : words;
}
