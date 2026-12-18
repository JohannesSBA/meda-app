import type { ReactNode } from "react";
import { formatLongDate } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { LEGAL_COPY } from "@/lib/legal-copy";
import { LEGAL_BODY_LABELS, LEGAL_UPDATED } from "@/lib/legal/documents";
import type { LegalBlock, LegalDocument, LegalSection } from "@/lib/legal/types";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

function Block({ block }: { block: LegalBlock }) {
  switch (block.kind) {
    case "p":
      return <p>{block.text}</p>;
    case "list":
      return (
        <ul className="grid list-disc gap-2 pl-5 marker:text-muted">
          {block.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      );
    case "pending":
      return (
        <p className="border-l-2 border-clay pl-4">
          <strong className="font-semibold">{LEGAL_BODY_LABELS.pending}:</strong> {block.text}
        </p>
      );
  }
}

function Section({ section }: { section: LegalSection }) {
  const headingId = `${section.id}-heading`;
  return (
    <section id={section.id} aria-labelledby={headingId} className="grid scroll-mt-24 gap-4">
      <div className="grid gap-1">
        <h2 id={headingId} className="font-title text-2xl md:text-3xl">
          {section.heading}
        </h2>
        {section.status === "building" && <p className="text-sm text-muted">{LEGAL_BODY_LABELS.building}</p>}
      </div>
      {section.blocks.map((block, index) => (
        <Block key={index} block={block} />
      ))}
    </section>
  );
}

/**
 * One policy page (lib/legal): title, date, a list of its sections, then the sections. The text is
 * English only for now (see lib/legal-copy.ts), so it carries `lang="en"` and Amharic readers get a
 * note saying so. `lead` goes before the first section (the contact page's address).
 */
export function LegalPage({ doc, locale, lead }: { doc: LegalDocument; locale: Locale; lead?: ReactNode }) {
  const copy = LEGAL_COPY[locale].page;
  return (
    <main className="mx-auto grid w-full max-w-6xl flex-1 content-start gap-10 px-4 py-8 md:px-8 md:py-12">
      <header className="grid max-w-3xl gap-3">
        <h1 lang="en" className="font-title text-4xl text-balance md:text-6xl">
          {doc.title}
        </h1>
        <p lang="en" className="text-lg leading-snug text-muted">
          {doc.summary}
        </p>
        <p className="text-sm text-muted">
          {copy.updated(formatLongDate(`${LEGAL_UPDATED}T12:00:00+03:00`, locale))}
          {locale !== "en" && <span className="block">{copy.englishOnly}</span>}
        </p>
      </header>
      <div className="grid gap-10 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-16">
        <nav aria-label={copy.contents} className="lg:sticky lg:top-24 lg:self-start">
          <h2 className="mb-3 text-sm font-semibold text-muted">{copy.contents}</h2>
          <ol lang="en" className="grid gap-2 border-l border-rule pl-4 text-base">
            {doc.sections.map((section) => (
              <li key={section.id}>
                <a href={`#${section.id}`} className={`rounded-sm underline-offset-4 hover:underline ${FOCUS}`}>
                  {section.heading}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <article lang="en" className="grid max-w-[68ch] gap-12 text-base leading-relaxed md:text-lg">
          {lead}
          {doc.sections.map((section) => (
            <Section key={section.id} section={section} />
          ))}
        </article>
      </div>
    </main>
  );
}
