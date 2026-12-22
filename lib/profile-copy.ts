import { defineCopies } from "@/lib/i18n/copy";

/** Words on the profile page, in English. */
const profile_copy_en = {
  metaTitle: "Your profile · Meda",
  title: "Your profile",
  loading: "Loading your profile",
  email: "Email",
  joined: "Joined",
  editDetails: "Change your name or password in Settings",
  eventsAttended: "Events attended",
  publicProfile: {
    title: "What others see",
    shown: "Your name, picture, hosting record and public events. Never your email, bookings or groups.",
    none: "You don't have a public profile yet. You get one when you host an event anyone can find.",
    see: "See your public profile",
  },
  nextUp: {
    title: "Coming up",
    seeAll: "See all your events",
    empty: "Nothing booked yet. Events you book or host show up here.",
  },
  groups: {
    title: "Your groups",
    seeAll: "Go to your groups",
    empty: "You're not in a group yet.",
    start: "Start a group",
  },
  picture: {
    title: "Profile picture",
    hint: "Shown next to your name. We crop it to a square and make it small, so any photo works.",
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
  email: "ኢሜይል",
  joined: "የተቀላቀሉት",
  editDetails: "ስምዎን ወይም የይለፍ ቃልዎን በቅንብሮች ይቀይሩ",
  eventsAttended: "የተገኙባቸው ዝግጅቶች",
  publicProfile: {
    title: "ሌሎች የሚያዩት",
    shown: "ስምዎ፣ ፎቶዎ፣ የአዘጋጅነት ታሪክዎ እና ለሁሉም ክፍት የሆኑ ዝግጅቶችዎ። ኢሜይልዎ፣ የያዟቸው ቦታዎች እና ቡድኖችዎ በፍጹም አይታዩም።",
    none: "እስካሁን ይፋዊ መገለጫ የለዎትም። ማንም ሊያገኘው የሚችል ዝግጅት ሲያዘጋጁ ይኖርዎታል።",
    see: "ይፋዊ መገለጫዎን ይመልከቱ",
  },
  nextUp: {
    title: "የሚመጡ",
    seeAll: "ሁሉንም ዝግጅቶችዎን ይመልከቱ",
    empty: "እስካሁን ምንም አልያዙም። ቦታ የያዙባቸው ወይም የሚያዘጋጇቸው ዝግጅቶች እዚህ ይታያሉ።",
  },
  groups: {
    title: "ቡድኖችዎ",
    seeAll: "ወደ ቡድኖችዎ ይሂዱ",
    empty: "እስካሁን በቡድን ውስጥ የሉም።",
    start: "ቡድን ይጀምሩ",
  },
  picture: {
    title: "የመገለጫ ፎቶ",
    hint: "ከስምዎ አጠገብ ይታያል። ካሬ አድርገን እናሳንሰዋለን፤ ማንኛውም ፎቶ ይሰራል።",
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
