import { defineCopies } from "@/lib/i18n/copy";
import type { SpaceChange } from "@/lib/organizations/spaces";

type Refusal = Exclude<Extract<SpaceChange, { ok: false }>["reason"], "in-use">;

/** Words for a partner's pitches and rooms (MED-58). */
const en = {
  title: "Pitches and rooms",
  intro: "List each pitch or room you use, then pick one when you add an event. Meda refuses two events on the same one at the same time.",
  add: { label: "Name of a pitch or room", hint: "Such as Pitch 1 or Main hall.", submit: "Add", pending: "Adding…", done: (name: string) => `${name} added.` },
  rename: { open: "Rename or retire", label: "New name", submit: "Rename", pending: "Saving…", done: "Renamed." },
  retire: {
    body: (name: string) => `Retire ${name} when you no longer use it. Nobody can put new events on it, and past events still show it.`,
    submit: (name: string) => `Retire ${name}`,
    done: "Retired.",
  },
  retired: "Retired",
  restore: { submit: "Use again", name: (name: string) => `Use ${name} again`, done: "Back in use." },
  errors: {
    required: "Enter a name.",
    "too-long": (max: number) => `Keep the name to ${max} characters or fewer.`,
    "in-use": (upcoming: number) => `${upcoming === 1 ? "1 event is" : `${upcoming} events are`} still coming up there. Move or cancel ${upcoming === 1 ? "it" : "them"} first.`,
    refusals: {
      "not-owner": "Only the owner can do that.",
      "name-used": "You already have one with that name, maybe a retired one.",
      "too-many": "You've listed as many as an account can have. Rename one you no longer use.",
      gone: "We couldn't find that pitch or room. Reload the page and try again.",
    } satisfies Record<Refusal, string>,
  },
  filter: { label: "Pitch or room", any: "Any pitch or room", all: "All", retired: (name: string) => `${name} (retired)` },
  blocked: {
    title: "Dates with no event",
    body: "Something else is on the pitch at these times, so Meda didn't add them. Move or cancel what's in the way, and Meda adds the date within a day.",
    by: (title: string) => `taken by ${title}`,
  },
};

/** The Amharic is a draft for a native speaker to check. */
export const PARTNER_SPACES_COPY = defineCopies(en, {
  title: "ሜዳዎችና ክፍሎች",
  intro: "የሚጠቀሙበትን እያንዳንዱን ሜዳ ወይም ክፍል ይዘርዝሩ፤ ከዚያ ዝግጅት ሲጨምሩ አንዱን ይምረጡ። Meda በአንድ ቦታ ላይ በተመሳሳይ ሰዓት ሁለት ዝግጅቶችን አይፈቅድም።",
  add: { label: "የሜዳው ወይም የክፍሉ ስም", hint: "ለምሳሌ ሜዳ 1 ወይም ዋናው አዳራሽ።", submit: "ጨምር", pending: "በመጨመር ላይ…", done: (name) => `${name} ተጨምሯል።` },
  rename: { open: "ስም ቀይር ወይም ከአገልግሎት አውጣ", label: "አዲስ ስም", submit: "ስም ቀይር", pending: "በማስቀመጥ ላይ…", done: "ስሙ ተቀይሯል።" },
  retire: {
    body: (name) => `${name}ን ከእንግዲህ የማይጠቀሙበት ከሆነ ከአገልግሎት ያውጡት። አዲስ ዝግጅት ሊያዝበት አይችልም፤ ያለፉ ዝግጅቶች ግን ያሳዩታል።`,
    submit: (name) => `${name}ን ከአገልግሎት አውጣ`,
    done: "ከአገልግሎት ወጥቷል።",
  },
  retired: "ከአገልግሎት የወጣ",
  restore: { submit: "እንደገና ተጠቀም", name: (name) => `${name}ን እንደገና ተጠቀም`, done: "ወደ አገልግሎት ተመልሷል።" },
  errors: {
    required: "ስም ያስገቡ።",
    "too-long": (max) => `ስሙ ከ${max} ፊደላት አይብለጥ።`,
    "in-use": (upcoming) => `እዚያ የሚካሄዱ ${upcoming} ዝግጅቶች ገና ይመጣሉ። መጀመሪያ ያዛውሯቸው ወይም ይሰርዟቸው።`,
    refusals: {
      "not-owner": "ይህን ማድረግ የሚችለው ባለቤቱ ብቻ ነው።",
      "name-used": "በዚያ ስም አስቀድሞ አንድ አለዎት፤ ምናልባት ከአገልግሎት የወጣ ሊሆን ይችላል።",
      "too-many": "አንድ መለያ ሊኖረው የሚችለውን ያህል ዘርዝረዋል። ከእንግዲህ የማይጠቀሙበትን ስም ይቀይሩ።",
      gone: "ያንን ሜዳ ወይም ክፍል ማግኘት አልቻልንም። ገጹን እንደገና ከፍተው ይሞክሩ።",
    },
  },
  filter: { label: "ሜዳ ወይም ክፍል", any: "ማንኛውም ሜዳ ወይም ክፍል", all: "ሁሉም", retired: (name) => `${name} (ከአገልግሎት የወጣ)` },
  blocked: {
    title: "ዝግጅት የሌለባቸው ቀኖች",
    body: "በእነዚህ ሰዓቶች ሜዳው በሌላ ዝግጅት ስለተያዘ Meda አልጨመራቸውም። የያዘውን ያዛውሩ ወይም ይሰርዙ፤ Meda በአንድ ቀን ውስጥ ቀኑን ይጨምራል።",
    by: (title) => `በ${title} የተያዘ`,
  },
});
