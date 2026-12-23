import { inArray } from "drizzle-orm";
import { events, organizationContacts, organizationInvites, organizationMembers, organizations, organizationSpaces, type OrganizationRow } from "@/lib/db/schema";
import { PEOPLE, type PersonKey } from "@/lib/db/seeds/people";
import { daysFrom, isSeeded, seedId, type SeedArea } from "@/lib/db/seeds/shared";
import { hashInviteCode } from "@/lib/organizations/invite-code";
import type { OrganizationRole } from "@/lib/organizations/rules";
import { addisAbabaDate } from "@/lib/time";

/** Guests a partner added by hand. `null` where they gave no number. */
/** `name: null` is a guest whose details the partner erased. */
type SeedContact = { name: string | null; phone: string | null; email?: string; notes?: string };

type SeedPartner = {
  name: string;
  deal: Pick<OrganizationRow, "dealAmountSantim" | "dealPeriod">;
  /** Days from today their payments reach (past when overdue); null when they never paid. */
  paidUntil: number | null;
  daysOnMeda: number;
  notes?: string;
  paused?: true;
  people: Partial<Record<OrganizationRole, PersonKey>>;
  /** `code` opens the invite at /partner-invite/<code>. */
  invite?: { email: string; role: OrganizationRole; code: string };
  contacts?: Record<string, SeedContact>;
  /** Its pitches and rooms; `retired` ones are no longer used. */
  spaces?: Record<string, { name: string; retired?: true }>;
};

export const PARTNERS = {
  arena: {
    name: "Bole Sports Arena",
    deal: { dealAmountSantim: 500_000, dealPeriod: "month" },
    paidUntil: 18,
    daysOnMeda: 60,
    notes: "Two pitches. Pays by bank transfer on the first of the month.",
    people: { owner: "tigist", staff: "samuel" },
    invite: { email: "new-staff@example.com", role: "staff", code: "seed-staff-invite" },
    contacts: {
      kebede: { name: "Kebede Worku", phone: "+251911000101", notes: "Books for his office team. Prefers the far pitch." },
      almaz: { name: "Almaz Girma", phone: "+251911000102", email: "almaz@example.com" },
      erased: { name: null, phone: null },
      walkIn: { name: "Dereje (walk-in)", phone: null },
    },
    spaces: { near: { name: "Near pitch" }, far: { name: "Far pitch" }, gravel: { name: "Old gravel pitch", retired: true } },
  },
  paused: { name: "Sarbet Futsal Hall", deal: { dealAmountSantim: 4_800_000, dealPeriod: "year" }, paidUntil: -25, daysOnMeda: 390, paused: true, people: { owner: "bereket" } },
  invited: {
    name: "Entoto Running School",
    deal: { dealAmountSantim: 300_000, dealPeriod: "month" },
    paidUntil: null,
    daysOnMeda: 2,
    people: {},
    invite: { email: "new-owner@example.com", role: "owner", code: "seed-owner-invite" },
  },
} as const satisfies Record<string, SeedPartner>;

export type PartnerKey = keyof typeof PARTNERS;

export function partnerId(key: PartnerKey): string {
  return seedId(`partner:${key}`);
}

/** Guests Bole Sports Arena added by hand. */
export type ContactKey = keyof (typeof PARTNERS)["arena"]["contacts"];

export function contactId(key: string): string {
  return seedId(`partner-contact:${key}`);
}

/** Bole Sports Arena's pitches. */
export type SpaceKey = keyof (typeof PARTNERS)["arena"]["spaces"];

export function spaceId(key: string): string {
  return seedId(`partner-space:${key}`);
}

const INVITE_DAYS_LEFT = 12;

export const partners: SeedArea = {
  name: "partners",
  async clear(db) {
    // Events someone added to a seeded partner while testing would keep it from being deleted. Members, invites and pitches go with it.
    const seeded = db.select({ id: organizations.id }).from(organizations).where(isSeeded(organizations.id));
    await db.delete(events).where(inArray(events.organizationId, seeded));
    await db.delete(organizations).where(isSeeded(organizations.id));
  },
  async fill(db, now) {
    const all = Object.entries(PARTNERS) as [PartnerKey, SeedPartner][];
    await db.insert(organizations).values(
      all.map(([key, partner]) => {
        const createdAt = daysFrom(now, -partner.daysOnMeda);
        return {
          id: partnerId(key),
          name: partner.name,
          ...partner.deal,
          paidUntil: partner.paidUntil === null ? null : addisAbabaDate(daysFrom(now, partner.paidUntil)),
          notes: partner.notes ?? null,
          pausedAt: partner.paused ? daysFrom(now, -5) : null,
          createdAt,
          updatedAt: createdAt,
        };
      }),
    );
    await db.insert(organizationMembers).values(
      all.flatMap(([key, partner]) =>
        (Object.entries(partner.people) as [OrganizationRole, PersonKey][]).map(([role, person]) => ({
          userId: PEOPLE[person].id,
          organizationId: partnerId(key),
          role,
          joinedAt: daysFrom(now, -PEOPLE[person].daysOnMeda),
        })),
      ),
    );
    await db.insert(organizationContacts).values(
      all.flatMap(([key, { contacts, daysOnMeda }]) =>
        Object.entries(contacts ?? {}).map(([contact, details]) => {
          const createdAt = daysFrom(now, -Math.min(daysOnMeda, 30));
          return { id: contactId(contact), organizationId: partnerId(key), ...details, createdAt, updatedAt: createdAt };
        }),
      ),
    );
    await db.insert(organizationSpaces).values(
      all.flatMap(([key, { spaces, daysOnMeda }]) =>
        Object.entries(spaces ?? {}).map(([space, { name, retired }]) => ({ id: spaceId(space), organizationId: partnerId(key), name, retiredAt: retired ? daysFrom(now, -10) : null, createdAt: daysFrom(now, -daysOnMeda) })),
      ),
    );
    await db.insert(organizationInvites).values(
      all.flatMap(([key, { invite }]) =>
        invite
          ? [{ id: seedId(`partner-invite:${key}`), organizationId: partnerId(key), email: invite.email, role: invite.role, codeHash: hashInviteCode(invite.code), createdAt: daysFrom(now, -2), expiresAt: daysFrom(now, INVITE_DAYS_LEFT) }]
          : [],
      ),
    );
  },
};
