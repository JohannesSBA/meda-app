import { SECTION, SECTION_TITLE } from "@/app/_components/section-styles";
import { LANDING_COPY } from "@/lib/landing-copy";

const copy = LANDING_COPY.steps;

/** Going to an event in three steps, and how paying for one works. */
export function HowItWorksSection() {
  return (
    <section id="guests" aria-labelledby="steps-heading" className={SECTION}>
      <h2 id="steps-heading" className={SECTION_TITLE}>
        {copy.heading}
      </h2>
      <ol className="grid gap-5 md:grid-cols-3 md:gap-10">
        {copy.items.map((step, index) => (
          <li key={step.title} className="grid grid-cols-[auto_minmax(0,1fr)] content-start gap-x-4 gap-y-1">
            <span aria-hidden="true" className="font-title row-span-2 grid size-11 place-items-center rounded-full bg-pitch text-xl text-chalk">
              {index + 1}
            </span>
            <h3 className="text-xl leading-snug font-semibold">{step.title}</h3>
            <p className="max-w-[45ch] text-base text-muted md:text-lg">{step.body}</p>
          </li>
        ))}
      </ol>
      <p className="max-w-prose text-base text-muted">{copy.payments}</p>
    </section>
  );
}
