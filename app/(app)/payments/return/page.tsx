import type { Metadata } from "next";
import { Suspense } from "react";
import { PaymentResult } from "@/app/(app)/payments/return/_components/payment-result";
import { PAYMENT_RETURN_COPY } from "@/lib/payment-copy";
import { getLocale } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const copy = PAYMENT_RETURN_COPY[await getLocale()];
  return { title: copy.metaTitle, robots: { index: false } };
}

/** Where Chapa sends people after paying (issue #30). The result comes from Chapa's verify endpoint. */
export default async function PaymentReturnPage({ searchParams }: PageProps<"/payments/return">) {
  const copy = PAYMENT_RETURN_COPY[await getLocale()];
  return (
    <main className="mx-auto grid w-full max-w-2xl flex-1 content-start gap-6 px-4 py-10 md:px-8 md:py-16">
      <Suspense
        fallback={
          <div role="status" aria-label={copy.checking} className="grid gap-3">
            <span className="h-10 w-3/4 animate-pulse rounded-md bg-rule motion-reduce:animate-none" />
            <span className="h-6 w-full animate-pulse rounded-md bg-rule/60 motion-reduce:animate-none" />
          </div>
        }
      >
        <PaymentResult searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
