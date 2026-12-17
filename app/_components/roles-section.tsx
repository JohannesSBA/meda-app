import { LANDING_COPY } from "@/lib/landing-copy";

const copy = LANDING_COPY.roles;

/** What players do next to what organizers do, at the same scale. */
export function RolesSection() {
  const columns = [copy.players, copy.organizers];
  return (
    <section
      id="players"
      aria-labelledby="roles-heading"
      className="mx-auto grid w-full max-w-[110rem] grid-cols-[minmax(0,1fr)] scroll-mt-6 gap-10 px-[clamp(1.25rem,4vw,6rem)]"
    >
      <h2
        id="roles-heading"
        className="font-title max-w-[16ch] text-[clamp(2.25rem,4.6vw,5rem)] md:ml-[16.66%]"
      >
        {copy.heading}
      </h2>
      <div className="grid gap-10 md:grid-cols-2 md:gap-16">
        {columns.map((column) => (
          <div key={column.title} className="grid content-start gap-4">
            <h3 className="font-title text-3xl md:text-4xl">{column.title}</h3>
            <ul className="grid gap-0">
              {column.items.map((item) => (
                <li key={item} className="border-t border-rule py-4 text-lg leading-snug md:text-xl">
                  {item}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
