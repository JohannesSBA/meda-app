import type { ADMIN_PARTNERS_COPY } from "@/lib/admin-partners-copy";
import { formatDay } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { dealState } from "@/lib/organizations/rules";

type DealStatusProps = {
  partner: { paidUntil: string | null; pausedAt: Date | null };
  today: string;
  copy: (typeof ADMIN_PARTNERS_COPY)[Locale];
  locale: Locale;
};

/** Whether a partner is paid up, and whether it is paused. Money owed stands out by weight and color. */
export function DealStatus({ partner, today, copy, locale }: DealStatusProps) {
  const state = dealState(partner.paidUntil, today);
  const day = partner.paidUntil ? formatDay(partner.paidUntil, locale) : "";
  const words = state === "unpaid" ? copy.unpaid : state === "overdue" ? copy.overdue(day) : copy.paid(day);
  return (
    <>
      <span className={state === "paid" ? undefined : "font-semibold text-clay"}>{words}</span>
      {partner.pausedAt ? (
        <>
          {" · "}
          <span className="font-semibold text-ink">{copy.paused}</span>
        </>
      ) : null}
    </>
  );
}
