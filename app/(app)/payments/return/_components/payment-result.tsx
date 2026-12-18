import { io } from "next/cache";
import Link from "next/link";
import { actionClassName } from "@/components/ui/action-styles";
import { PAYMENT_RETURN_COPY } from "@/lib/payment-copy";
import { isTxRef } from "@/lib/payments/rules";
import { settlePayment } from "@/lib/payments/service";
import { eventPath, paymentReturnPath, SIGNED_IN_ROUTES } from "@/lib/routes";
import { getLocale } from "@/lib/i18n/server";

/** Asks Chapa (through settlePayment) what happened, and says so. */
export async function PaymentResult({ searchParams }: { searchParams: PageProps<"/payments/return">["searchParams"] }) {
  const copy = PAYMENT_RETURN_COPY[await getLocale()];
  const value = (await searchParams).tx_ref;
  const txRef = Array.isArray(value) ? value[0] : value;
  // Settling reads the clock: mark it per request, or a prefetch that already knows the search
  // params would read it while prerendering (AGENTS.md §17).
  await io();
  const result = isTxRef(txRef) ? await settlePayment({ txRef, now: new Date() }) : { outcome: "unknown" as const };
  const words = copy[result.outcome];
  const eventId = "eventId" in result ? result.eventId : null;

  return (
    <section aria-labelledby="payment-title" className="grid gap-4">
      <h1 id="payment-title" className="font-title text-4xl md:text-5xl">
        {words.title}
      </h1>
      <p className="max-w-prose text-lg text-muted">{words.body}</p>
      <div className="flex flex-wrap gap-3">
        {result.outcome === "pending" && txRef ? (
          <Link href={paymentReturnPath(txRef)} prefetch={false} className={actionClassName("primary")}>
            {copy.pending.retry}
          </Link>
        ) : null}
        {eventId ? (
          <Link href={eventPath(eventId)} className={actionClassName(result.outcome === "pending" ? "quiet" : "primary")}>
            {copy.toEvent}
          </Link>
        ) : null}
        <Link href={SIGNED_IN_ROUTES.myEvents} className={actionClassName("quiet")}>
          {copy.yourEvents}
        </Link>
      </div>
    </section>
  );
}
