import { defineCopies } from "@/lib/i18n/copy";

/** Words on the profile page, in English. */
const profile_copy_en = {
  metaTitle: "Your profile · Meda",
  title: "Your profile",
  loading: "Loading your profile",
  settingsDetail: "Name, password, devices, getting paid",
  eventsAttended: "Events joined",
  publicProfile: {
    shown: "Your name, picture, hosting record and public events. Never your email, bookings or groups.",
    see: "See your public profile",
  },
  nextUp: {
    title: "Coming up",
    seeAll: "See all",
  },
  groups: {
    title: "Your groups",
    count: "Groups",
    seeAll: "See all",
    empty: "Start one for the people you meet again and again.",
    start: "Start a group",
  },
  picture: {
    title: "Profile picture",
    edit: "Change your picture",
    close: "Close",
    hint: "Any photo works. We crop it to a square.",
    choose: "Choose a picture",
    change: "Change picture",
    remove: "Remove picture",
    uploading: "Uploading…",
    removing: "Removing…",
    saved: "Picture saved.",
    removed: "Picture removed.",
    errors: {
      missing: "Choose a picture first.",
      "too-large": "That picture is too big. Try a smaller one.",
      "not-an-image": "That file isn't a JPEG, PNG or WebP picture.",
      unreadable: "We couldn't read that picture. Try another one.",
      failed: "We couldn't save your picture. Try again in a moment.",
    },
  },
  error: {
    title: "Your profile didn't load",
    body: "Something went wrong on our side and we've been told about it. Try again in a moment.",
    retry: "Try again",
  },
} as const;

/** The same words in every language Meda speaks. The Amharic is a draft for a native speaker to check. */
export const PROFILE_COPY = defineCopies(profile_copy_en, {
  metaTitle: "የእርስዎ መገለጫ · Meda",
  title: "የእርስዎ መገለጫ",
  loading: "መገለጫዎን በመጫን ላይ",
  settingsDetail: "ስም፣ የይለፍ ቃል፣ መሣሪያዎች፣ ክፍያ",
  eventsAttended: "የተገኙባቸው ዝግጅቶች",
  publicProfile: {
    shown: "ስምዎ፣ ፎቶዎ፣ የአዘጋጅነት ታሪክዎ እና ለሁሉም ክፍት የሆኑ ዝግጅቶችዎ። ኢሜይልዎ፣ የያዟቸው ቦታዎች እና ቡድኖችዎ በፍጹም አይታዩም።",
    see: "ይፋዊ መገለጫዎን ይመልከቱ",
  },
  nextUp: {
    title: "የሚመጡ",
    seeAll: "ሁሉንም ይመልከቱ",
  },
  groups: {
    title: "ቡድኖችዎ",
    count: "ቡድኖች",
    seeAll: "ሁሉንም ይመልከቱ",
    empty: "ደጋግመው ለሚያገኟቸው ሰዎች አንድ ይጀምሩ።",
    start: "ቡድን ይጀምሩ",
  },
  picture: {
    title: "የመገለጫ ፎቶ",
    edit: "ፎቶዎን ይቀይሩ",
    close: "ዝጋ",
    hint: "ማንኛውም ፎቶ ይሰራል። ካሬ አድርገን እንቆርጠዋለን።",
    choose: "ፎቶ ይምረጡ",
    change: "ፎቶ ቀይር",
    remove: "ፎቶ አስወግድ",
    uploading: "በመጫን ላይ…",
    removing: "በማስወገድ ላይ…",
    saved: "ፎቶው ተቀምጧል።",
    removed: "ፎቶው ተወግዷል።",
    errors: {
      missing: "መጀመሪያ ፎቶ ይምረጡ።",
      "too-large": "ፎቶው በጣም ትልቅ ነው። ትንሽ ይሞክሩ።",
      "not-an-image": "ፋይሉ JPEG፣ PNG ወይም WebP ፎቶ አይደለም።",
      unreadable: "ፎቶውን ማንበብ አልቻልንም። ሌላ ይሞክሩ።",
      failed: "ፎቶዎን ማስቀመጥ አልቻልንም። ትንሽ ቆይተው እንደገና ይሞክሩ።",
    },
  },
  error: {
    title: "መገለጫዎ አልተጫነም",
    body: "በእኛ በኩል ችግር ተፈጥሯል፣ ተነግሮናልም። ትንሽ ቆይተው እንደገና ይሞክሩ።",
    retry: "እንደገና ሞክር",
  },
});
