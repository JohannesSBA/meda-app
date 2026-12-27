import { defineCopies } from "@/lib/i18n/copy";

/** The `?notice=` an admin action sends back when the password has to be typed first (MED-45). */
export const PASSWORD_NEEDED = "password";

/** Words for asking an admin for their password before money and account steps. */
const en = {
  title: "Confirm it's you",
  body: (minutes: number) => `Refunds, payouts, paying a host at checkout, deleting an account and viewing as someone need your password. Meda asks again after ${minutes} minutes.`,
  asked: "Nothing was done yet. Type your password, then do that step again.",
  password: "Your password",
  submit: "Confirm password",
  pending: "Checking…",
  confirmed: "Password confirmed. You can go ahead.",
};

const am: typeof en = {
  title: "እርስዎ መሆንዎን ያረጋግጡ",
  body: (minutes: number) => `ገንዘብ መመለስ፣ ለአዘጋጆች መክፈል፣ በክፍያ ጊዜ መክፈል፣ መለያ መሰረዝ እና እንደ ሌላ ሰው ማየት የይለፍ ቃልዎን ይፈልጋሉ። Meda ከ${minutes} ደቂቃዎች በኋላ እንደገና ይጠይቃል።`,
  asked: "እስካሁን ምንም አልተደረገም። የይለፍ ቃልዎን ያስገቡ፣ ከዚያ ያንን እርምጃ እንደገና ያድርጉ።",
  password: "የይለፍ ቃልዎ",
  submit: "የይለፍ ቃል አረጋግጥ",
  pending: "በማረጋገጥ ላይ…",
  confirmed: "የይለፍ ቃሉ ተረጋግጧል። መቀጠል ይችላሉ።",
};

export const ADMIN_PASSWORD_COPY = defineCopies(en, am);
