import type { ReactNode } from "react";
import { formatLongDate } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { LEGAL_COPY } from "@/lib/legal-copy";
import { LEGAL_BODY_LABELS, LEGAL_UPDATED } from "@/lib/legal/documents";
import { MenuSection } from "@/components/ui/menu-section";
import { OpenAtHash } from "@/components/ui/open-at-hash";
import type { LegalBlock, LegalDocument, LegalSection } from "@/lib/legal/types";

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
        <p className="rounded-xl bg-raised p-4">
          <strong className="font-semibold">{LEGAL_BODY_LABELS.pending}:</strong> {block.text}
        </p>
      );
  }
}

function Section({ section }: { section: LegalSection }) {
  const headingId = `${section.id}-heading`;
  return (
    <div id={section.id} className="scroll-mt-20">
      <MenuSection id={headingId} title={section.heading} state={section.status === "building" ? LEGAL_BODY_LABELS.building : undefined}>
        {section.blocks.map((block, index) => (
          <Block key={index} block={block} />
        ))}
      </MenuSection>
    </div>
  );
}

/**
 * One policy page (lib/legal): title, date, then its sections as a short menu; a link to one opens it. The text is
 * English only for now (see lib/legal-copy.ts), so it carries `lang="en"` and Amharic readers get a
 * note saying so. `lead` goes before the first section (the contact page's address).
 */
export function LegalPage({ doc, locale, lead }: { doc: LegalDocument; locale: Locale; lead?: ReactNode }) {
  const copy = LEGAL_COPY[locale].page;
  return (
    <main className="mx-auto grid w-full max-w-6xl flex-1 content-start gap-6 px-4 py-5 md:px-8 md:py-10">
      <header className="grid max-w-3xl gap-3">
        <h1 lang="en" className="font-title text-4xl text-balance md:text-5xl">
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
      <OpenAtHash />
      <article lang="en" className="grid max-w-[68ch] gap-6 text-base leading-relaxed md:text-lg">
        {lead}
        <div className="border-t border-rule">
          {doc.sections.map((section) => (
            <Section key={section.id} section={section} />
          ))}
        </div>
      </article>
    </main>
  );
}
