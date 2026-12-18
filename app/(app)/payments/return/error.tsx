"use client";

import Link from "next/link";
import { ActionButton } from "@/components/ui/action-button";
import { actionClassName } from "@/components/ui/action-styles";
import { SIGNED_IN_ROUTES } from "@/lib/routes";
import { useLocale } from "@/lib/i18n/locale-context";
import { PAYMENT_RETURN_COPY } from "@/lib/payment-copy";

/** Checking the payment failed (Chapa unreachable, say). The error was already reported. */
export default function PaymentReturnError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const copy = PAYMENT_RETURN_COPY[useLocale()];
  return (
    <main className="mx-auto grid w-full max-w-2xl flex-1 content-start gap-4 px-4 py-10 md:px-8 md:py-16">
      <h1 className="font-title text-4xl md:text-5xl">{copy.error.title}</h1>
      <p className="max-w-prose text-lg text-muted">{copy.error.body}</p>
      <div className="flex flex-wrap gap-3">
        <ActionButton onClick={reset}>{copy.error.retry}</ActionButton>
        <Link href={SIGNED_IN_ROUTES.myEvents} className={actionClassName("quiet")}>
          {copy.yourEvents}
        </Link>
      </div>
    </main>
  );
}
