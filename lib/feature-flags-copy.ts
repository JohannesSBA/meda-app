import { defineCopies } from "@/lib/i18n/copy";
import type { FeatureKey } from "@/lib/feature-flags/rules";
const en = {
  title: "Feature Flags", metaTitle: "Feature Flags · Meda", back: "Back to admin",
  intro: "Control which features are available. Changes apply to new operations; work already in progress may finish.",
  loading: "Loading feature flags", empty: "No features registered.", on: "On", off: "Off", enable: "Turn on", disable: "Turn off", saving: "Saving…",
  saved: "Feature flag saved.", conflict: "Someone changed this feature. Review the current state and try again.", invalid: "The change was not valid. Reload and try again.", error: "The change could not be saved. Try again.",
  history: "Recent changes", noHistory: "No changes yet.", deletedActor: "Deleted account", by: "Changed by", to: "→",
  demoVisible: "The feature flag preview is enabled.", demoAction: "Check preview backend", demoSuccess: "The protected backend operation ran.", demoDisabled: "This feature is currently unavailable.",
  definitions: {
    feature_flags_demo: { name: "Feature flag preview", description: "A safe preview for checking frontend visibility and backend enforcement." },
    chapa_payments: { name: "Chapa payments", description: "New payments and payout-account setup. Existing payment settlement and refunds continue when this is off." },
  } satisfies Record<FeatureKey, { name: string; description: string }>,
};
const am = {
  title: "የባህሪ መቆጣጠሪያዎች", metaTitle: "የባህሪ መቆጣጠሪያዎች · Meda", back: "ወደ አስተዳዳሪ ተመለስ",
  intro: "የትኞቹ ባህሪያት እንደሚገኙ ይቆጣጠሩ። ለውጦች በአዲስ እንቅስቃሴዎች ላይ ይተገበራሉ፤ የተጀመረ ሥራ ሊጠናቀቅ ይችላል።",
  loading: "መቆጣጠሪያዎች እየተጫኑ ነው", empty: "ምንም ባህሪ አልተመዘገበም።", on: "በርቷል", off: "ጠፍቷል", enable: "አብራ", disable: "አጥፋ", saving: "እየተቀመጠ ነው…",
  saved: "መቆጣጠሪያው ተቀምጧል።", conflict: "ሌላ ሰው ይህን ባህሪ ቀይሯል። ያለውን ሁኔታ ይመልከቱና እንደገና ይሞክሩ።", invalid: "ለውጡ ትክክል አልነበረም። እንደገና ጭነው ይሞክሩ።", error: "ለውጡ ሊቀመጥ አልቻለም። እንደገና ይሞክሩ።",
  history: "የቅርብ ጊዜ ለውጦች", noHistory: "እስካሁን ለውጥ የለም።", deletedActor: "የተሰረዘ መለያ", by: "የቀየረው", to: "→",
  demoVisible: "የባህሪ መቆጣጠሪያ ቅድመ እይታ በርቷል።", demoAction: "የቅድመ እይታ አገልጋይን ፈትሽ", demoSuccess: "የተጠበቀው የአገልጋይ እንቅስቃሴ ተከናውኗል።", demoDisabled: "ይህ ባህሪ በአሁኑ ጊዜ አይገኝም።",
  definitions: {
    feature_flags_demo: { name: "የባህሪ መቆጣጠሪያ ቅድመ እይታ", description: "የገጽ ታይነትና የአገልጋይ ጥበቃን ለመፈተሽ የሚረዳ ቅድመ እይታ።" },
    chapa_payments: { name: "የChapa ክፍያዎች", description: "አዲስ ክፍያዎችና የክፍያ መቀበያ መለያ ማዘጋጀት። ይህ ሲጠፋ ያሉ ክፍያዎችን ማረጋገጥና ገንዘብ መመለስ ይቀጥላሉ።" },
  },
};
export const FEATURE_FLAGS_COPY = defineCopies(en, am);
