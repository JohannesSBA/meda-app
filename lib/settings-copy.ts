import { defineCopies } from "@/lib/i18n/copy";
/** Words on the settings page, in one place so they can be translated later. */
const en = {
  metaTitle: "Settings · Meda",
  title: "Settings",
  loading: "Loading your settings",
  name: {
    title: "Name",
    label: "Your name",
    hint: "Shown to organizers and on your profile.",
    submit: "Save name",
    pending: "Saving…",
    saved: "Name saved.",
  },
  email: {
    title: "Email",
    body: "You sign in with this address. Changing it isn't available yet.",
  },
  password: {
    title: "Password",
    current: "Current password",
    next: "New password",
    hint: "At least 8 characters. Changing it signs you out on your other devices.",
    submit: "Change password",
    pending: "Changing…",
    saved: "Password changed. Your other devices are signed out.",
  },
  language: {
    title: "Language",
    label: "Language Meda is shown in",
    body: "Your choice is remembered on this browser. The translation is still in progress, so some screens are still in English.",
  },
  notifications: {
    title: "Notifications",
    body: "Choices about which notifications you get will appear here once notifications arrive.",
  },
  delete: {
    title: "Delete your account",
    body: "This removes your account and signs you out everywhere. It can't be undone.",
    password: "Your password",
    confirm: "I understand my account will be deleted for good",
    submit: "Delete my account",
    pending: "Deleting…",
    failed: "We couldn't delete your account, so nothing was removed. We've been told about it. Try again later.",
  },
  error: {
    title: "Your settings didn't load",
    body: "Something went wrong on our side and we've been told about it. Try again in a moment.",
    retry: "Try again",
  },
} as const;

/** The same words in every language Meda speaks. The Amharic is a draft for a native speaker to check. */
export const SETTINGS_COPY = defineCopies(en, {
  metaTitle: "ቅንብሮች · Meda",
  title: "ቅንብሮች",
  loading: "ቅንብሮችዎ እየተጫኑ ነው",
  name: {
    title: "ስም",
    label: "ስምዎ",
    hint: "ለአዘጋጆች እና በመገለጫዎ ላይ ይታያል።",
    submit: "ስሙን አስቀምጥ",
    pending: "በማስቀመጥ ላይ…",
    saved: "ስምዎ ተቀምጧል።",
  },
  email: {
    title: "ኢሜይል",
    body: "በዚህ አድራሻ ይገባሉ። እስካሁን መቀየር አይቻልም።",
  },
  password: {
    title: "የይለፍ ቃል",
    current: "የአሁኑ የይለፍ ቃል",
    next: "አዲስ የይለፍ ቃል",
    hint: "ቢያንስ 8 ቁምፊዎች። ሲቀይሩት በሌሎች መሣሪያዎችዎ ላይ ይወጣሉ።",
    submit: "የይለፍ ቃል ቀይር",
    pending: "በመቀየር ላይ…",
    saved: "የይለፍ ቃልዎ ተቀይሯል። ከሌሎች መሣሪያዎችዎ ወጥተዋል።",
  },
  language: {
    title: "ቋንቋ",
    label: "Meda የሚታይበት ቋንቋ",
    body: "ምርጫዎ በዚህ አሳሽ ላይ ይታወሳል። ትርጉሙ ገና በሂደት ላይ ነው፤ አንዳንድ ገጾች አሁንም በእንግሊዝኛ ናቸው።",
  },
  notifications: {
    title: "ማሳወቂያዎች",
    body: "የትኞቹን ማሳወቂያዎች እንደሚያገኙ የሚመርጡበት ቦታ ማሳወቂያዎች ሲጀምሩ እዚህ ይታያል።",
  },
  delete: {
    title: "መለያዎን ይሰርዙ",
    body: "ይህ መለያዎን ያጠፋል፤ ከሁሉም ቦታ ያስወጣዎታል። መልሶ ማግኘት አይቻልም።",
    password: "የይለፍ ቃልዎ",
    confirm: "መለያዬ ለዘለቄታው እንደሚሰረዝ ተረድቻለሁ",
    submit: "መለያዬን ሰርዝ",
    pending: "በመሰረዝ ላይ…",
    failed: "መለያዎን መሰረዝ አልቻልንም፤ ምንም አልተወገደም። ለቡድናችን ተነግሯል። ቆይተው እንደገና ይሞክሩ።",
  },
  error: {
    title: "ቅንብሮችዎ አልተጫኑም",
    body: "በእኛ በኩል ችግር ተፈጥሯል፤ ለቡድናችን ተነግሯል። ትንሽ ቆይተው እንደገና ይሞክሩ።",
    retry: "እንደገና ይሞክሩ",
  },
});
