import { LANDING_COPY } from "@/lib/landing-copy";

const copy = LANDING_COPY.payments;

export function PaymentsSection() {
  return (
    <section
      id="payments"
      aria-labelledby="payments-heading"
      className="mx-auto grid w-full max-w-[110rem] grid-cols-[minmax(0,1fr)] scroll-mt-6 gap-5 px-[clamp(1.25rem,4vw,6rem)] md:grid-cols-6"
    >
      <h2
        id="payments-heading"
        className="font-title text-[clamp(2.25rem,4.6vw,5rem)] md:col-span-3 md:col-start-2"
      >
        {copy.heading}
      </h2>
      <p className="max-w-[48ch] text-lg leading-relaxed md:col-span-3 md:col-start-2 md:text-xl">
        {copy.body}
      </p>
    </section>
  );
}
