import { defineCopies } from "@/lib/i18n/copy";

/** The way from a partner's invite into the workspace, told on every screen of it (MED-85). */
const en = {
  label: "Your invite",
  steps: { account: "Create your account", email: "Confirm your email", join: "Accept the invite" },
  done: "done",
  signUpIntro: {
    owner: (name: string) => `This is the account you'll run ${name} with.`,
    staff: (name: string) => `This is the account you'll work at ${name} with.`,
  },
  emailHint: "Your invite was sent to this address, so it only works with this one.",
  language: "Choose your language",
};

export type InviteStep = keyof typeof en.steps;

/** The Amharic is a draft for a native speaker to check. */
export const INVITE_STEPS_COPY = defineCopies(en, {
  label: "ግብዣዎ",
  steps: { account: "መለያ ይፍጠሩ", email: "ኢሜይልዎን ያረጋግጡ", join: "ግብዣውን ይቀበሉ" },
  done: "ተጠናቋል",
  signUpIntro: {
    owner: (name) => `${name}ን የሚያስተዳድሩበት መለያ ይህ ነው።`,
    staff: (name) => `በ${name} የሚሠሩበት መለያ ይህ ነው።`,
  },
  emailHint: "ግብዣዎ የተላከው ወደዚህ አድራሻ ስለሆነ የሚሠራው በዚህ ብቻ ነው።",
  language: "ቋንቋዎን ይምረጡ",
});
