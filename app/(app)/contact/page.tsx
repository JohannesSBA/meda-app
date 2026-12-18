import type { Metadata } from "next";
import { LegalPage } from "@/app/_components/legal-page";
import { LOCALE_TAGS, type Locale } from "@/lib/i18n/locales";
import { getLocale } from "@/lib/i18n/server";
import { LEGAL_COPY } from "@/lib/legal-copy";
import { LEGAL_BODY_LABELS, LEGAL_DOCUMENTS, readContactEmail } from "@/lib/legal/documents";

const doc = LEGAL_DOCUMENTS.contact;

export async function generateMetadata(): Promise<Metadata> {
  return { title: LEGAL_COPY[await getLocale()].page.metaTitle(doc.title), description: doc.summary };
}

function ContactEmail({ email, locale }: { email: string | null; locale: Locale }) {
  const copy = LEGAL_COPY[locale].contact;
  return (
    <section lang={LOCALE_TAGS[locale]} aria-labelledby="email-heading" className="grid gap-2 border-y border-rule py-6">
      <h2 id="email-heading" className="font-title text-2xl md:text-3xl">
        {copy.emailHeading}
      </h2>
      {email ? (
        <>
          <p className="text-muted">{copy.emailIntro}</p>
          <a
            href={`mailto:${email}`}
            className="justify-self-start rounded-sm text-xl font-semibold break-all text-ink underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink md:text-2xl"
          >
            {email}
          </a>
        </>
      ) : (
        <p>{LEGAL_BODY_LABELS.noContactEmail}</p>
      )}
    </section>
  );
}

/** How to reach Meda, linked from every footer. The address is MEDA_CONTACT_EMAIL. Public. */
export default async function ContactPage() {
  const locale = await getLocale();
  return <LegalPage doc={doc} locale={locale} lead={<ContactEmail email={readContactEmail()} locale={locale} />} />;
}
