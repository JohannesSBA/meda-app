import { formatDay, formatList, weekdayName } from "@/lib/format";
import { defineCopies } from "@/lib/i18n/copy";
import type { Locale } from "@/lib/i18n/locales";
import { WEEKDAYS, type LaterRefusal, type SeriesPattern, type SeriesRepeats, type SeriesScope } from "@/lib/series/rules";

/** Words for recurring events (MED-53). */
const en = {
  form: {
    repeats: { label: "Repeats", options: { no: "Doesn't repeat", weekly: "On days of the week", monthly: "Once a month" } satisfies Record<"no" | SeriesRepeats, string> },
    hint: "The first date is the first day that fits, from the date above. Meda keeps the next 12 weeks filled.",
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
  /** On an event's public page (MED-55). */
  otherDates: "Other dates",
  event: {
    editState: "This date, or all later ones",
    leftOver: "This date no longer follows its series. It stayed because someone booked it or you changed it on its own, so move or cancel it by itself.",
    seeAll: "See all its dates",
  },
  /** Changing or cancelling later dates too (MED-54). */
  change: {
    scope: { one: "This date only", later: "This and later dates" } satisfies Record<SeriesScope, string>,
    editLegend: "What to change",
    editHints: { one: "The other dates stay as they are.", later: "Dates you changed on their own stay as they are. Each guest hears about it once." } satisfies Record<SeriesScope, string>,
    daysHint: "If you change the days, dates nobody booked are replaced. Booked ones stay, and you get a list of them to move or cancel.",
    cancelLegend: "What to cancel",
    cancelHints: { one: "The other dates still go ahead.", later: "The series ends here. Dates you changed on their own are cancelled too." } satisfies Record<SeriesScope, string>,
    cancelConfirm: "I understand: cancel this and every later date for everyone",
    onDate: (day: string, problem: string) => `On ${day}: ${problem}`,
    refusals: {
      started: "This date has started, so it can't change any more.",
      cancelled: "This date is cancelled.",
      "not-host": "You're no longer part of the account that runs this event.",
      "left-over": "This date no longer follows its series. Change or cancel it by itself.",
      paused: "Meda has paused this account, so you can't add dates. You can still change the other details.",
      "no-owner": "This account has no owner right now, so you can't add dates. Ask Meda to invite one.",
      "feature-disabled": "Recurring events are turned off right now, so the days can't change. Try again later.",
    } satisfies Record<LaterRefusal, string>,
  },
  leftOver: {
    title: "Dates to move or cancel",
    body: "These no longer follow the series. They stayed because someone booked them or you changed them on their own.",
  },
};

/** The Amharic is a draft for a native speaker to check. */
export const SERIES_COPY = defineCopies(en, {
  form: {
    repeats: { label: "ይደጋገማል", options: { no: "አይደጋገምም", weekly: "በሳምንቱ ቀናት", monthly: "በወር አንድ ጊዜ" } },
    hint: "የመጀመሪያው ቀን ከላይ ካለው ቀን ጀምሮ የሚስማማው የመጀመሪያ ቀን ነው። Meda የሚቀጥሉትን 12 ሳምንታት ቀኖች ሁልጊዜ ይሞላል።",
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
  otherDates: "ሌሎች ቀኖች",
  event: {
    editState: "ይህ ቀን ወይም ቀጣዮቹ ሁሉ",
    leftOver: "ይህ ቀን ከእንግዲህ ተከታታዩን አይከተልም። የቀረው ሰው ስለያዘው ወይም ለብቻው ስለቀየሩት ነው፤ ስለዚህ ለብቻው ያዛውሩት ወይም ይሰርዙት።",
    seeAll: "ሁሉንም ቀኖቹን ይመልከቱ",
  },
  change: {
    scope: { one: "ይህን ቀን ብቻ", later: "ይህንና ቀጣይ ቀኖችን" },
    editLegend: "የሚቀየረው",
    editHints: { one: "ሌሎቹ ቀኖች እንዳሉ ይቆያሉ።", later: "ለብቻቸው የቀየሯቸው ቀኖች እንዳሉ ይቆያሉ። እያንዳንዱ እንግዳ አንድ ጊዜ ብቻ ይነገረዋል።" },
    daysHint: "ቀናቱን ከቀየሩ ማንም ያልያዛቸው ቀኖች ይተካሉ። የተያዙት ይቆያሉ፤ እንዲያዛውሯቸው ወይም እንዲሰርዟቸው ዝርዝራቸውን ያያሉ።",
    cancelLegend: "የሚሰረዘው",
    cancelHints: { one: "ሌሎቹ ቀኖች ይቀጥላሉ።", later: "ተከታታዩ እዚህ ያበቃል። ለብቻቸው የቀየሯቸው ቀኖችም ይሰረዛሉ።" },
    cancelConfirm: "ተረድቻለሁ፦ ይህንና ቀጣይ ቀኖችን ሁሉ ለሁሉም ሰርዝ",
    onDate: (day, problem) => `${day}፦ ${problem}`,
    refusals: {
      started: "ይህ ቀን ጀምሯል፤ ከእንግዲህ ሊቀየር አይችልም።",
      cancelled: "ይህ ቀን ተሰርዟል።",
      "not-host": "ከእንግዲህ ይህን ዝግጅት የሚያስተዳድረው መለያ አባል አይደሉም።",
      "left-over": "ይህ ቀን ከእንግዲህ ተከታታዩን አይከተልም። ለብቻው ይቀይሩት ወይም ይሰርዙት።",
      paused: "Meda ይህን መለያ ለጊዜው ስላቆመው ቀኖችን መጨመር አይችሉም። ሌሎቹን ዝርዝሮች ግን መቀየር ይችላሉ።",
      "no-owner": "ይህ መለያ አሁን ባለቤት ስለሌለው ቀኖችን መጨመር አይችሉም። Meda አንድ እንዲጋብዝ ይጠይቁ።",
      "feature-disabled": "ተደጋጋሚ ዝግጅቶች አሁን ስለጠፉ ቀናቱ ሊቀየሩ አይችሉም። በኋላ እንደገና ይሞክሩ።",
    },
  },
  leftOver: {
    title: "የሚዛወሩ ወይም የሚሰረዙ ቀኖች",
    body: "እነዚህ ከእንግዲህ ተከታታዩን አይከተሉም። የቀሩት ሰው ስለያዛቸው ወይም ለብቻቸው ስለቀየሯቸው ነው።",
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
