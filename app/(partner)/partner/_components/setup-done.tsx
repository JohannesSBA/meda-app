import { UrlToast } from "@/components/ui/toaster";
import { getLocale } from "@/lib/i18n/server";
import { PARTNER_SETUP_COPY } from "@/lib/partner-setup-copy";

/** Says the calendar is ready, once, right after the setup wizard's last step (MED-80). */
export async function SetupDone() {
  return <UrlToast kind="success" text={PARTNER_SETUP_COPY[await getLocale()].finished} param="setup" />;
}
