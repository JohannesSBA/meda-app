import { getLocale } from "@/lib/i18n/server";
import { PARTNER_SETUP_COPY } from "@/lib/partner-setup-copy";

/** Above the calendar right after the setup wizard's last step (MED-80). It's gone with the next click, because only that address asks for it. */
export async function SetupDone() {
  const copy = PARTNER_SETUP_COPY[await getLocale()].finished;
  return (
    <section aria-labelledby="setup-done" className="grid gap-1 rounded-lg border border-rule p-4 md:p-6">
      <h2 id="setup-done" className="text-xl font-semibold">
        {copy.title}
      </h2>
      <p className="max-w-prose text-base text-muted">{copy.body}</p>
    </section>
  );
}
