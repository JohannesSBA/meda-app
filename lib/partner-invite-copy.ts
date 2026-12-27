import { defineCopies } from "@/lib/i18n/copy";
import type { AcceptRefusal } from "@/lib/organizations/changes";

/** Words on the invite link of a partner's owner (MED-17) or staff (MED-18). */
const en = {
  metaTitle: "Partner invite · Meda",
  title: { owner: (name: string) => `Run ${name} on Meda`, staff: (name: string) => `Join ${name} on Meda` },
  signUpBody: {
    owner: (email: string) => `You're invited as the owner. It was sent to ${email}, so create your account with that address.`,
    staff: (email: string, role: string) => `You're invited to the staff. Your role: ${role}. It was sent to ${email}, so create your account with that address.`,
  },
  createAccount: "Create account",
  haveAccount: "Already created it?",
  signIn: "Sign in",
  readyBody: {
    owner: (email: string) => `You're signed in as ${email}. Accept to become the owner.`,
    staff: (email: string, role: string) => `You're signed in as ${email}. Accept to join the staff. Your role: ${role}.`,
  },
  accept: "Accept invite",
  accepting: "Accepting…",
  acceptedTitle: (name: string) => `You're part of ${name}`,
  acceptedBody: "Its events, bookings and guests are in your workspace.",
  openWorkspace: "Open the workspace",
  wrongEmailTitle: "This invite is for another address",
  wrongEmailBody: (invited: string, current: string) => `It was sent to ${invited}, and you're signed in as ${current}. Sign out from the menu, then open the link again.`,
  problems: {
    invalid: { title: "This link doesn't work", body: "It may have been used already or replaced by a newer one, so look for the latest email. If you've accepted it, sign in. Otherwise staff can ask the owner for a new link, and owners can ask Meda." },
    closed: { title: "Partner accounts aren't open yet", body: "Your invite is saved. Try the link again later." },
    unverified: { title: "Confirm your email first", body: "Enter the code Meda emailed you, then open this link again." },
    "existing-account": { title: "This account can't become a partner account", body: "It was created before the invite. Ask to be invited with a different address." },
  },
  expired: {
    title: "This invite has expired",
    body: {
      owner: (name: string) => `Ask Meda for a new one for ${name}.`,
      staff: (name: string) => `Ask the owner of ${name} to send you a new one.`,
    },
  },
  contactMeda: "Contact Meda",
  acceptErrors: {
    invalid: "This link no longer works. Ask whoever invited you for a new one.",
    expired: "This invite has expired. Ask whoever invited you for a new one.",
    "wrong-email": "This invite is for another address.",
    unverified: "Confirm your email address first.",
    "existing-account": "This account was created before the invite, so it can't become a partner account.",
    "already-partner": "This account already belongs to a partner.",
    "feature-disabled": "Partner accounts aren't open yet. Try again later.",
  } satisfies Record<AcceptRefusal, string>,
};

/** The Amharic is a draft for a native speaker to check. */
export const PARTNER_INVITE_COPY = defineCopies(en, {
  metaTitle: "የአጋር ግብዣ · Meda",
  title: { owner: (name) => `${name}ን በMeda ያስተዳድሩ`, staff: (name) => `በMeda ላይ ${name}ን ይቀላቀሉ` },
  signUpBody: {
    owner: (email) => `እንደ ባለቤት ተጋብዘዋል። ግብዣው የተላከው ወደ ${email} ስለሆነ በዚያ አድራሻ መለያ ይፍጠሩ።`,
    staff: (email, role) => `ሠራተኛ እንዲሆኑ ተጋብዘዋል። የሥራ ድርሻዎ፦ ${role}። ግብዣው የተላከው ወደ ${email} ስለሆነ በዚያ አድራሻ መለያ ይፍጠሩ።`,
  },
  createAccount: "መለያ ይፍጠሩ",
  haveAccount: "አስቀድመው ፈጥረዋል?",
  signIn: "ይግቡ",
  readyBody: {
    owner: (email) => `በ${email} ገብተዋል። ባለቤት ለመሆን ይቀበሉ።`,
    staff: (email, role) => `በ${email} ገብተዋል። ከሠራተኞቹ ጋር ለመቀላቀል ይቀበሉ። የሥራ ድርሻዎ፦ ${role}።`,
  },
  accept: "ግብዣውን ተቀበል",
  accepting: "በመቀበል ላይ…",
  acceptedTitle: (name) => `የ${name} አባል ነዎት`,
  acceptedBody: "ዝግጅቶቹ፣ ቦታ ማስያዣዎቹና እንግዶቹ በሥራ ቦታዎ ውስጥ ናቸው።",
  openWorkspace: "የሥራ ቦታውን ክፈት",
  wrongEmailTitle: "ይህ ግብዣ ለሌላ አድራሻ ነው",
  wrongEmailBody: (invited, current) => `የተላከው ለ${invited} ነው፣ እርስዎ ግን በ${current} ገብተዋል። ከምናሌው ይውጡና ሊንኩን እንደገና ይክፈቱ።`,
  problems: {
    invalid: { title: "ይህ ሊንክ አይሠራም", body: "አስቀድሞ ጥቅም ላይ ውሎ ወይም በአዲስ ተተክቶ ሊሆን ይችላል፣ ስለዚህ የመጨረሻውን ኢሜይል ይፈልጉ። ተቀብለው ከሆነ ይግቡ። ካልሆነ ሠራተኞች ባለቤቱን፣ ባለቤቶች ደግሞ Medaን አዲስ ሊንክ ይጠይቁ።" },
    closed: { title: "የአጋር መለያዎች ገና አልተከፈቱም", body: "ግብዣዎ ተቀምጧል። ሊንኩን በኋላ እንደገና ይሞክሩ።" },
    unverified: { title: "መጀመሪያ ኢሜይልዎን ያረጋግጡ", body: "Meda በኢሜይል የላከልዎን ኮድ ያስገቡ፣ ከዚያ ይህን ሊንክ እንደገና ይክፈቱ።" },
    "existing-account": { title: "ይህ መለያ የአጋር መለያ መሆን አይችልም", body: "ከግብዣው በፊት የተፈጠረ ነው። በሌላ አድራሻ እንዲጋብዙዎ ይጠይቁ።" },
  },
  expired: {
    title: "ይህ ግብዣ ጊዜው አልፏል",
    body: {
      owner: (name) => `ለ${name} አዲስ ግብዣ Medaን ይጠይቁ።`,
      staff: (name) => `የ${name} ባለቤት አዲስ እንዲልክልዎ ይጠይቁ።`,
    },
  },
  contactMeda: "Medaን ያግኙ",
  acceptErrors: {
    invalid: "ይህ ሊንክ ከእንግዲህ አይሠራም። የጋበዘዎትን ሰው አዲስ ይጠይቁ።",
    expired: "ይህ ግብዣ ጊዜው አልፏል። የጋበዘዎትን ሰው አዲስ ይጠይቁ።",
    "wrong-email": "ይህ ግብዣ ለሌላ አድራሻ ነው።",
    unverified: "መጀመሪያ የኢሜይል አድራሻዎን ያረጋግጡ።",
    "existing-account": "ይህ መለያ ከግብዣው በፊት የተፈጠረ ስለሆነ የአጋር መለያ መሆን አይችልም።",
    "already-partner": "ይህ መለያ አስቀድሞ የአንድ አጋር ነው።",
    "feature-disabled": "የአጋር መለያዎች ገና አልተከፈቱም። በኋላ እንደገና ይሞክሩ።",
  },
});
