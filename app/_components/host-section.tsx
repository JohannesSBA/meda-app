import { ActionLink } from "@/components/ui/action-link";
import { LANDING_COPY } from "@/lib/landing-copy";

const copy = LANDING_COPY.host;

/** Closing section for organizers: what a listing needs, next to the next step. */
export function HostSection() {
  return (
    <section
      id="organizers"
      aria-labelledby="host-heading"
      className="mx-auto grid w-full max-w-[110rem] grid-cols-[minmax(0,1fr)] scroll-mt-6 gap-10 px-[clamp(1.25rem,4vw,6rem)] md:grid-cols-6 md:items-end"
    >
      <div className="grid gap-6 md:col-span-3">
        <h2 id="host-heading" className="font-title text-[clamp(2.5rem,6vw,7rem)] text-balance wrap-anywhere">
          {copy.heading}
        </h2>
        <p className="max-w-[45ch] text-lg leading-snug md:text-xl">{copy.body}</p>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <ActionLink href={copy.action.href} variant="quiet">
            {copy.action.label}
          </ActionLink>
          <p className="text-muted">{copy.note}</p>
        </div>
      </div>
      <div className="rounded-2xl bg-pitch p-6 text-chalk md:col-span-2 md:col-start-5 md:p-8">
        <p className="font-title text-2xl md:text-3xl">{copy.previewLabel}</p>
        <ul className="mt-4 grid">
          {copy.previewFields.map((field) => (
            <li key={field} className="border-t border-chalk/25 py-3 text-lg">
              {field}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
