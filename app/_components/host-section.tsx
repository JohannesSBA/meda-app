import { PAGE_X } from "@/app/_components/section-styles";
import { TopographyBand } from "@/app/_components/topography-band";
import { LANDING_COPY } from "@/lib/landing-copy";

const copy = LANDING_COPY.host;

/** The invitation to bring people together, which closes the page. */
export function HostSection() {
  return (
    <section id="organizers" aria-labelledby="host-heading" className="grid scroll-mt-6">
      <TopographyBand />
      <div className="bg-pitch text-chalk">
        <div className={`mx-auto grid w-full max-w-[110rem] gap-5 py-10 md:grid-cols-[minmax(0,1fr)_auto] md:items-end md:py-16 ${PAGE_X}`}>
          <div className="grid gap-3">
            <h2 id="host-heading" className="font-title max-w-[18ch] text-[clamp(2.5rem,6vw,6rem)] text-balance wrap-anywhere">
              {copy.heading}
            </h2>
            <p className="max-w-[50ch] text-lg leading-snug md:text-xl">{copy.body}</p>
          </div>
          <a
            href={copy.action.href}
            className="inline-flex min-h-12 items-center justify-center justify-self-start rounded-lg bg-chalk/15 px-5 py-3 text-base leading-tight font-semibold text-chalk ring-1 ring-chalk/60 ring-inset hover:bg-chalk/25 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-chalk md:text-lg"
          >
            {copy.action.label}
          </a>
        </div>
      </div>
    </section>
  );
}
