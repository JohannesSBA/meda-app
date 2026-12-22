import { defineCopies } from "@/lib/i18n/copy";
import type { AcceptRefusal } from "@/lib/organizations/changes";

/** Words on a partner owner's invite link (MED-17). */
const en = {
  metaTitle: "Partner invite · Meda",
  title: (name: string) => `Run ${name} on Meda`,
  signUpBody: (email: string) => `You're invited as the owner. Create your account with ${email}. Once you've confirmed the address, you can accept here.`,
  createAccount: "Create account",
  haveAccount: "Already created it?",
  signIn: "Sign in",
  readyBody: (email: string) => `You're signed in as ${email}. Accept to become the owner.`,
  accept: "Accept invite",
  accepting: "Accepting…",
  acceptedTitle: (name: string) => `You run ${name}`,
  acceptedBody: "Your account is linked to it. The partner workspace isn't open yet.",
  wrongEmailTitle: "This invite is for another address",
  wrongEmailBody: (invited: string, current: string) => `It was sent to ${invited}, and you're signed in as ${current}. Sign out from the menu, then open the link again.`,
  problems: {
    invalid: { title: "This link doesn't work", body: "It may have been used already or replaced by a newer one. If you've accepted it, sign in. Otherwise ask Meda for a new link." },
    expired: { title: "This invite has expired", body: "Ask Meda to send you a new one." },
    closed: { title: "Partner accounts aren't open yet", body: "Your invite is saved. Try the link again later." },
    unverified: { title: "Confirm your email first", body: "Enter the code Meda emailed you, then open this link again." },
    "existing-account": { title: "This account can't become a partner account", body: "It was created before the invite. Ask Meda to invite a different address." },
  },
  acceptErrors: {
    invalid: "This link no longer works. Ask Meda for a new one.",
    expired: "This invite has expired. Ask Meda for a new one.",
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
  title: (name) => `${name}ን በMeda ያስተዳድሩ`,
  signUpBody: (email) => `እንደ ባለቤት ተጋብዘዋል። በ${email} መለያዎን ይፍጠሩ፣ አድራሻውን ካረጋገጡ በኋላ እዚህ መቀበል ይችላሉ።`,
  createAccount: "መለያ ይፍጠሩ",
  haveAccount: "አስቀድመው ፈጥረዋል?",
  signIn: "ይግቡ",
  readyBody: (email) => `በ${email} ገብተዋል። ባለቤት ለመሆን ይቀበሉ።`,
  accept: "ግብዣውን ተቀበል",
  accepting: "በመቀበል ላይ…",
  acceptedTitle: (name) => `${name}ን ያስተዳድራሉ`,
  acceptedBody: "መለያዎ ከእሱ ጋር ተገናኝቷል። የአጋሮች የሥራ ቦታ ገና አልተከፈተም።",
  wrongEmailTitle: "ይህ ግብዣ ለሌላ አድራሻ ነው",
  wrongEmailBody: (invited, current) => `የተላከው ለ${invited} ነው፣ እርስዎ ግን በ${current} ገብተዋል። ከምናሌው ይውጡና ሊንኩን እንደገና ይክፈቱ።`,
  problems: {
    invalid: { title: "ይህ ሊንክ አይሠራም", body: "አስቀድሞ ጥቅም ላይ ውሎ ወይም በአዲስ ተተክቶ ሊሆን ይችላል። ተቀብለው ከሆነ ይግቡ። ካልሆነ Medaን አዲስ ሊንክ ይጠይቁ።" },
    expired: { title: "ይህ ግብዣ ጊዜው አልፏል", body: "Meda አዲስ እንዲልክልዎ ይጠይቁ።" },
    closed: { title: "የአጋር መለያዎች ገና አልተከፈቱም", body: "ግብዣዎ ተቀምጧል። ሊንኩን በኋላ እንደገና ይሞክሩ።" },
    unverified: { title: "መጀመሪያ ኢሜይልዎን ያረጋግጡ", body: "Meda በኢሜይል የላከልዎን ኮድ ያስገቡ፣ ከዚያ ይህን ሊንክ እንደገና ይክፈቱ።" },
    "existing-account": { title: "ይህ መለያ የአጋር መለያ መሆን አይችልም", body: "ከግብዣው በፊት የተፈጠረ ነው። Meda ሌላ አድራሻ እንዲጋብዝ ይጠይቁ።" },
  },
  acceptErrors: {
    invalid: "ይህ ሊንክ ከእንግዲህ አይሠራም። Medaን አዲስ ይጠይቁ።",
    expired: "ይህ ግብዣ ጊዜው አልፏል። Medaን አዲስ ይጠይቁ።",
    "wrong-email": "ይህ ግብዣ ለሌላ አድራሻ ነው።",
    unverified: "መጀመሪያ የኢሜይል አድራሻዎን ያረጋግጡ።",
    "existing-account": "ይህ መለያ ከግብዣው በፊት የተፈጠረ ስለሆነ የአጋር መለያ መሆን አይችልም።",
    "already-partner": "ይህ መለያ አስቀድሞ የአንድ አጋር ነው።",
    "feature-disabled": "የአጋር መለያዎች ገና አልተከፈቱም። በኋላ እንደገና ይሞክሩ።",
  },
});
