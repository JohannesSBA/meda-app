import { defineCopies } from "@/lib/i18n/copy";
import type { LegalSlug } from "@/lib/legal/types";

/**
 * Words around the policy pages: the footer on every screen and the frame of each page. The pages'
 * own text (lib/legal/) is English only until a translator and a lawyer have reviewed it; a
 * machine-drafted Amharic contract could promise something the English doesn't. Labels that sit
 * inside that English text (LEGAL_BODY_LABELS in lib/legal/documents.ts) stay English with it.
 */
const en = {
  footer: {
    label: "Meda policies and contact",
    line: "Meda. Events in Ethiopia.",
    time: "Times shown in East Africa Time (UTC+3).",
    links: {
      "how-meda-works": "How Meda works",
      "buyer-guarantee": "Buyer guarantee",
      terms: "Terms",
      privacy: "Privacy",
      security: "Security",
      contact: "Contact",
    } satisfies Record<LegalSlug, string>,
  },
  page: {
    metaTitle: (title: string) => `${title} · Meda`,
    updated: (date: string) => `Last updated ${date}`,
    contents: "On this page",
    englishOnly: "This page is in English only for now.",
  },
  contact: {
    emailHeading: "Email us",
    emailIntro: "Write to us and we'll reply by email.",
  },
};

const am = {
  footer: {
    label: "የMeda ደንቦች እና መገኛ",
    line: "Meda። በኢትዮጵያ ውስጥ ያሉ ዝግጅቶች።",
    time: "ሰዓቶች በምሥራቅ አፍሪካ ሰዓት (UTC+3) ይታያሉ።",
    links: {
      "how-meda-works": "Meda እንዴት እንደሚሠራ",
      "buyer-guarantee": "የገዢ ዋስትና",
      terms: "ውሎች",
      privacy: "ግላዊነት",
      security: "ደህንነት",
      contact: "ያግኙን",
    },
  },
  page: {
    metaTitle: (title: string) => `${title} · Meda`,
    updated: (date: string) => `ለመጨረሻ ጊዜ የተሻሻለው ${date}`,
    contents: "በዚህ ገጽ ላይ",
    englishOnly: "ይህ ገጽ ለጊዜው በእንግሊዝኛ ብቻ ነው።",
  },
  contact: {
    emailHeading: "ኢሜይል ይላኩልን",
    emailIntro: "ይጻፉልን፣ በኢሜይል እንመልሳለን።",
  },
};

export const LEGAL_COPY = defineCopies(en, am);
