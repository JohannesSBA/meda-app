import { defineCopies } from "@/lib/i18n/copy";

/** What the admin groups page can report after a change (issue #79). */
export const GROUP_VERIFY_NOTICES = ["verified", "unverified", "no-group", "renamed"] as const;
export type GroupVerifyNotice = (typeof GROUP_VERIFY_NOTICES)[number];

export function parseGroupVerifyNotice(value: unknown): GroupVerifyNotice | null {
  return typeof value === "string" && (GROUP_VERIFY_NOTICES as readonly string[]).includes(value) ? (value as GroupVerifyNotice) : null;
}

/** Words on the admin groups page (issue #79). */
const en = {
  metaTitle: "Verify groups · Meda",
  title: "Verify groups",
  intro: "Give a group Meda's verified badge once you've checked who runs it. Renaming a group removes its badge until you verify it again.",
  loading: "Loading groups",
  listLabel: "Groups",
  search: "Find a group by name",
  searchSubmit: "Find",
  clear: "Show all groups",
  verifiedOn: (date: string) => `Verified ${date}`,
  notVerified: "Not verified",
  started: (date: string) => `Started ${date}`,
  verify: "Verify",
  verifyLabel: (name: string) => `Verify ${name}`,
  unverify: "Remove badge",
  unverifyLabel: (name: string) => `Remove the verified badge from ${name}`,
  notices: {
    verified: "Group verified.",
    unverified: "Badge removed.",
    "no-group": "That group no longer exists.",
    renamed: "That group was renamed after you opened this list. Check its new name, then verify it again.",
  } satisfies Record<GroupVerifyNotice, string>,
  empty: { title: "No groups yet", search: (query: string) => `No group names contain “${query}”.` },
  pastEnd: { title: (page: number) => `There's no page ${page}`, firstPage: "Go to the first page" },
  error: {
    title: "The groups didn't load",
    body: "Something went wrong on our side and we've been told about it. Try again in a moment.",
    retry: "Try again",
  },
};

/** The Amharic is a draft for a native speaker to check. */
export const ADMIN_GROUPS_COPY = defineCopies(en, {
  metaTitle: "ቡድኖችን ያረጋግጡ · Meda",
  title: "ቡድኖችን ያረጋግጡ",
  intro: "ማን እንደሚያካሂደው ካረጋገጡ በኋላ ለቡድኑ የMeda የተረጋገጠ ምልክት ይስጡ። ቡድንን እንደገና መሰየም እንደገና እስኪያረጋግጡት ድረስ ምልክቱን ያስወግዳል።",
  loading: "ቡድኖችን በመጫን ላይ",
  listLabel: "ቡድኖች",
  search: "ቡድንን በስም ይፈልጉ",
  searchSubmit: "ፈልግ",
  clear: "ሁሉንም ቡድኖች አሳይ",
  verifiedOn: (date: string) => `${date} ተረጋግጧል`,
  notVerified: "አልተረጋገጠም",
  started: (date: string) => `${date} ተጀምሯል`,
  verify: "አረጋግጥ",
  verifyLabel: (name: string) => `${name}ን አረጋግጥ`,
  unverify: "ምልክቱን አስወግድ",
  unverifyLabel: (name: string) => `ከ${name} የተረጋገጠ ምልክቱን አስወግድ`,
  notices: {
    verified: "ቡድኑ ተረጋግጧል።",
    unverified: "ምልክቱ ተወግዷል።",
    "no-group": "ያ ቡድን ከእንግዲህ የለም።",
    renamed: "ይህን ዝርዝር ከከፈቱ በኋላ ቡድኑ ተሰይሟል። አዲሱን ስሙን ይመልከቱ፣ ከዚያ እንደገና ያረጋግጡት።",
  },
  empty: { title: "ገና ቡድኖች የሉም", search: (query: string) => `“${query}” የያዘ የቡድን ስም የለም።` },
  pastEnd: { title: (page: number) => `ገጽ ${page} የለም`, firstPage: "ወደ መጀመሪያው ገጽ ይሂዱ" },
  error: {
    title: "ቡድኖቹ አልተጫኑም",
    body: "በእኛ በኩል የሆነ ችግር ተፈጥሯል፣ እናም ተነግሮናል። ትንሽ ቆይተው እንደገና ይሞክሩ።",
    retry: "እንደገና ይሞክሩ",
  },
});
