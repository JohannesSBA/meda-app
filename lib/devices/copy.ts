import { defineCopies } from "@/lib/i18n/copy";

/** The Amharic is a draft for a native speaker to check. */
const en = {
  title: "Where you're signed in",
  intro: (limit: number) => `Your account works on up to ${limit} devices at once. If you sign in on one more, Meda signs out the one you haven't used for longest.`,
  current: "This device",
  lastUsed: (day: string, time: string) => `Last used ${day}, ${time}`,
  signOut: "Sign out",
  signOutOf: (name: string, seen: string) => `Sign out ${name}, ${seen}`,
  signOutOthers: "Sign out all other devices",
  signedOut: "Signed out.",
  othersSignedOut: "Your other devices are signed out.",
  onlyHere: "You're signed in only here.",
  limitReached: {
    metaTitle: "Another device was signed out · Meda",
    title: "You're signed in here",
    body: (limit: number) => `Your account works on up to ${limit} devices at once. To make room, Meda signed out the one used longest ago:`,
    notYou: "If you don't recognise it, change your password in Settings.",
    continue: "Continue",
  },
  staff: {
    signOut: "Sign out everywhere",
    signOutFor: (name: string) => `Sign ${name} out everywhere`,
    signedOut: "Signed out on all their devices.",
  },
};
const am: typeof en = {
  title: "የገቡባቸው መሣሪያዎች",
  intro: (limit) => `መለያዎ በአንድ ጊዜ እስከ ${limit} መሣሪያዎች ላይ ይሠራል። በሌላ ተጨማሪ መሣሪያ ከገቡ፣ Meda ለረጅም ጊዜ ያልተጠቀሙበትን ያስወጣል።`,
  current: "ይህ መሣሪያ",
  lastUsed: (day, time) => `መጨረሻ የተጠቀሙት ${day}፣ ${time}`,
  signOut: "አስወጣ",
  signOutOf: (name, seen) => `${name}ን አስወጣ፣ ${seen}`,
  signOutOthers: "ከሌሎች መሣሪያዎች ሁሉ አስወጣ",
  signedOut: "ወጥቷል።",
  othersSignedOut: "ከሌሎች መሣሪያዎችዎ ወጥተዋል።",
  onlyHere: "የገቡት እዚህ ብቻ ነው።",
  limitReached: {
    metaTitle: "ከሌላ መሣሪያ ወጥተዋል · Meda",
    title: "እዚህ ገብተዋል",
    body: (limit) => `መለያዎ በአንድ ጊዜ እስከ ${limit} መሣሪያዎች ላይ ይሠራል። ቦታ ለማስለቀቅ Meda ለረጅም ጊዜ ያልተጠቀሙበትን አስወጥቷል፦`,
    notYou: "ያንን መሣሪያ ካላወቁት፣ በቅንብሮች ውስጥ የይለፍ ቃልዎን ይቀይሩ።",
    continue: "ቀጥል",
  },
  staff: {
    signOut: "ከሁሉም ቦታ አስወጣ",
    signOutFor: (name) => `${name}ን ከሁሉም ቦታ አስወጣ`,
    signedOut: "ከሁሉም መሣሪያዎቻቸው ወጥተዋል።",
  },
};
export const DEVICES_COPY = defineCopies(en, am);
