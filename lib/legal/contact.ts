import type { LegalDocument } from "@/lib/legal/types";

/**
 * What to include when contacting Meda. The address itself comes from MEDA_CONTACT_EMAIL
 * (readContactEmail in lib/legal/documents.ts), so it can change without a code change.
 */
export const CONTACT: LegalDocument = {
  slug: "contact",
  title: "Contact Meda",
  summary: "Questions about a booking, a payment, a refund or your account, a report about an event, or a security problem.",
  sections: [
    {
      id: "what-to-include",
      heading: "What to include",
      status: "live",
      blocks: [
        {
          kind: "list",
          items: [
            "A payment or refund: the event's name, the date you paid, and the payment reference from your receipt (it starts with \"meda-\").",
            "A booking or ticket: the event's name and the email on your account.",
            "A fake or unsafe event: a link to the event and what's wrong.",
            "Your information: what you'd like a copy of, corrected or removed.",
            "A security problem: what you found and how to see it.",
          ],
        },
        { kind: "p", text: "Never send us your password or a sign-in code. Meda will never ask for them." },
      ],
    },
    {
      id: "hosts",
      heading: "Questions for a host",
      status: "live",
      blocks: [
        {
          kind: "p",
          text: "Questions about what happens at an event (where to meet, what to bring) are best answered by its host. Their name is on the event's page.",
        },
      ],
    },
  ],
};
