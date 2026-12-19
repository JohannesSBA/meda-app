import type { Metadata } from "next";
import { LegalPage } from "@/app/_components/legal-page";
import { getLocale } from "@/lib/i18n/server";
import { LEGAL_COPY } from "@/lib/legal-copy";
import { LEGAL_DOCUMENTS } from "@/lib/legal/documents";

const doc = LEGAL_DOCUMENTS["buyer-guarantee"];

export async function generateMetadata(): Promise<Metadata> {
  return { title: LEGAL_COPY[await getLocale()].page.metaTitle(doc.title), description: doc.summary };
}

/** A policy page, linked from every footer (lib/legal). Public. */
export default async function BuyerGuaranteePage() {
  return <LegalPage doc={doc} locale={await getLocale()} />;
}
