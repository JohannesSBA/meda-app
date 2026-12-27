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
    partner_workspace: { name: "Partner accounts", description: "Adding partners, inviting their owners and accepting those invites. Existing partners and their deals stay as they are when this is off." },
    recurring_events: { name: "Recurring events", description: "Partners setting up an event that repeats. Dates already made stay when this is off." },
    public_marketplace: { name: "Public marketplace", description: "Browsing and booking events, host profiles, open sign-up and events by regular accounts. When this is off, only partners, people they invite, guests who already booked and admins get in." },
    partner_onboarding: { name: "Partner setup wizard", description: "Walks the owner of a new partner through setting it up, one step at a time. When this is off, they start on the calendar." },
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
    partner_workspace: { name: "የአጋር መለያዎች", description: "አጋሮችን መጨመር፣ ባለቤቶቻቸውን መጋበዝና ግብዣዎቹን መቀበል። ይህ ሲጠፋ ያሉ አጋሮችና ስምምነቶቻቸው እንዳሉ ይቆያሉ።" },
    recurring_events: { name: "ተደጋጋሚ ዝግጅቶች", description: "አጋሮች የሚደጋገም ዝግጅት ሲያዘጋጁ። ይህ ሲጠፋ አስቀድመው የተፈጠሩ ቀኖች ይቆያሉ።" },
    public_marketplace: { name: "ለሁሉም ክፍት ገበያ", description: "ዝግጅቶችን መፈለግና ቦታ መያዝ፣ የአዘጋጆች መገለጫዎች፣ ለሁሉም ክፍት ምዝገባ እና የመደበኛ መለያዎች ዝግጅቶች። ይህ ሲጠፋ አጋሮች፣ እነሱ የጋበዟቸው ሰዎች፣ አስቀድመው ቦታ የያዙ እንግዶችና አስተዳዳሪዎች ብቻ ይገባሉ።" },
    partner_onboarding: { name: "የአጋር ማዋቀሪያ መመሪያ", description: "የአዲስ አጋር ባለቤትን ደረጃ በደረጃ እየመራ አጋሩን ያዋቅራል። ይህ ሲጠፋ ከቀን መቁጠሪያው ይጀምራሉ።" },
  },
};
export const FEATURE_FLAGS_COPY = defineCopies(en, am);
