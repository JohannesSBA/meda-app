import { formatDay } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { setupProgress } from "@/lib/organizations/setup-progress";
import type { Setup } from "@/lib/organizations/setup-rules";
import { SETUP_PROGRESS_COPY } from "@/lib/setup-progress-copy";
import { addisAbabaDate } from "@/lib/time";

/** Where the partner's owner is with setting up, and since when (MED-86). What Meda might call about stands out. */
export function SetupStatus({ setup, joinedAt, locale }: { setup: Setup; joinedAt: Date; locale: Locale }) {
  const copy = SETUP_PROGRESS_COPY[locale];
  const progress = setupProgress(setup, joinedAt);
  const day = progress.since ? formatDay(addisAbabaDate(progress.since), locale) : null;
  if (progress.state === "joined") return <span className="font-semibold text-clay">{copy.joined(day ?? "")}</span>;
  if (progress.state === "setting-up") return <span className="font-semibold text-clay">{copy.settingUp(copy.steps[progress.step], day ?? "")}</span>;
  const { missing } = progress;
  if (missing.length === 0) return day ? copy.setUpOn(day) : copy.setUp;
  return (
    <>
      {day ? `${copy.leftOn(day)}. ` : null}
      <span className="font-semibold text-ink">{copy.missing(missing.map((step) => copy.steps[step]).join(", "))}</span>
    </>
  );
}
