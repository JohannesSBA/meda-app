import { inArray } from "drizzle-orm";
import { events, organizationContacts, organizationInvites, organizationMembers, organizations, organizationSetups, organizationSpaces, spaceClosures, spaceHours, type OrganizationRow } from "@/lib/db/schema";
import { PEOPLE, type PersonKey } from "@/lib/db/seeds/people";
import { daysFrom, isSeeded, seedId, type SeedArea } from "@/lib/db/seeds/shared";
import { hashInviteCode } from "@/lib/organizations/invite-code";
import type { OrganizationRole } from "@/lib/organizations/rules";
import type { PartnerOffer, SetupStep } from "@/lib/organizations/setup-rules";
import { addisAbabaDate } from "@/lib/time";

/** Guests a partner added by hand. `null` where they gave no number. */
/** `name: null` is a guest whose details the partner erased. */
type SeedContact = { name: string | null; phone: string | null; email?: string; notes?: string };

type SeedAccess = { role: OrganizationRole; /** Only for managers. */ seesReports?: true };

type SeedPartner = {
  name: string;
  deal: Pick<OrganizationRow, "dealAmountSantim" | "dealPeriod">;
  /** Days from today their payments reach (past when overdue); null when they never paid. */
  paidUntil: number | null;
  daysOnMeda: number;
  notes?: string;
  paused?: true;
  team: readonly (SeedAccess & { person: PersonKey })[];
  /** Each `code` opens an invite at /partner-invite/<code>. */
  invites?: readonly (SeedAccess & { email: string; code: string })[];
  contacts?: Record<string, SeedContact>;
  /** Its pitches and rooms; `retired` ones are no longer used. */
  spaces?: Record<string, { name: string; retired?: true; hourlyRateSantim?: number; /** Open from 6 AM until midnight, and closed on Mondays. */ hasHours?: true; /** Closed for a morning this many days from now. */ closure?: { reason: string; inDays: number } }>;
  /** Where the venue is. */
  place?: Pick<OrganizationRow, "area" | "latitude" | "longitude">;
  /** What its owner answered and skipped in the setup wizard, and whether they are through with it. */
  setup?: { offers: PartnerOffer; skipped?: readonly SetupStep[]; closed?: true; /** Hid the list of what's left from the calendar. */ listHidden?: true };
};

export const PARTNERS = {
  arena: {
    name: "Bole Sports Arena",
    deal: { dealAmountSantim: 500_000, dealPeriod: "month" },
    paidUntil: 18,
    daysOnMeda: 60,
    notes: "Two pitches. Pays by bank transfer on the first of the month.",
    team: [
      { person: "tigist", role: "owner" },
      { person: "samuel", role: "manager", seesReports: true },
      { person: "rahel", role: "receptionist" },
      { person: "dawit", role: "accountant" },
    ],
    invites: [
      { email: "new-manager@example.com", role: "manager", seesReports: true, code: "seed-manager-invite" },
      { email: "new-receptionist@example.com", role: "receptionist", code: "seed-receptionist-invite" },
      { email: "new-accountant@example.com", role: "accountant", code: "seed-accountant-invite" },
    ],
    contacts: {
      kebede: { name: "Kebede Worku", phone: "+251911000101", notes: "Books for his office team. Prefers the far pitch." },
      almaz: { name: "Almaz Girma", phone: "+251911000102", email: "almaz@example.com" },
      erased: { name: null, phone: null },
      walkIn: { name: "Dereje (walk-in)", phone: null },
    },
    spaces: {
      near: { name: "Near pitch", hourlyRateSantim: 150_000, hasHours: true },
      far: { name: "Far pitch", hourlyRateSantim: 120_000, hasHours: true, closure: { reason: "Repairing the lights", inDays: 20 } },
      gravel: { name: "Old gravel pitch", retired: true },
    },
    place: { area: "Bole", latitude: 8.9956, longitude: 38.7869 },
    setup: { offers: "both", closed: true },
  },
  paused: { name: "Sarbet Futsal Hall", deal: { dealAmountSantim: 4_800_000, dealPeriod: "year" }, paidUntil: -25, daysOnMeda: 390, paused: true, team: [{ person: "bereket", role: "owner" }], setup: { offers: "events", skipped: ["place", "team"], closed: true, listHidden: true } },
  /** Signing in as its owner opens the setup wizard at the third step. */
  settingUp: {
    name: "Gerji Football Ground",
    deal: { dealAmountSantim: 300_000, dealPeriod: "month" },
    paidUntil: 29,
    daysOnMeda: 3,
    team: [{ person: "meron", role: "owner" }],
    setup: { offers: "pitches", skipped: ["pitches"] },
  },
  invited: {
    name: "Entoto Running School",
    deal: { dealAmountSantim: 300_000, dealPeriod: "month" },
    paidUntil: null,
    daysOnMeda: 2,
    team: [],
    invites: [{ email: "new-owner@example.com", role: "owner", code: "seed-owner-invite" }],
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
          ...partner.place,
          notes: partner.notes ?? null,
          pausedAt: partner.paused ? daysFrom(now, -5) : null,
          createdAt,
          updatedAt: createdAt,
        };
      }),
    );
    await db.insert(organizationSetups).values(
      all.flatMap(([key, { setup, daysOnMeda }]) => (setup ? [{ organizationId: partnerId(key), offers: setup.offers, skippedSteps: [...(setup.skipped ?? [])], closedAt: setup.closed ? daysFrom(now, -daysOnMeda + 1) : null, listHiddenAt: setup.listHidden ? daysFrom(now, -daysOnMeda + 2) : null }] : [])),
    );
    await db.insert(organizationMembers).values(
      all.flatMap(([key, partner]) =>
        partner.team.map(({ person, ...access }) => ({
          userId: PEOPLE[person].id,
          organizationId: partnerId(key),
          ...access,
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
        Object.entries(spaces ?? {}).map(([space, { name, retired, hourlyRateSantim }]) => ({ id: spaceId(space), organizationId: partnerId(key), name, hourlyRateSantim: hourlyRateSantim ?? null, retiredAt: retired ? daysFrom(now, -10) : null, createdAt: daysFrom(now, -daysOnMeda) })),
      ),
    );
    const pitches = all.flatMap(([, { spaces }]) => Object.entries(spaces ?? {}));
    await db.insert(spaceHours).values(pitches.flatMap(([space, { hasHours }]) => (hasHours ? [2, 3, 4, 5, 6, 7].map((weekday) => ({ spaceId: spaceId(space), weekday, opensMinute: 6 * 60, closesMinute: 24 * 60 })) : [])));
    await db.insert(spaceClosures).values(
      pitches.flatMap(([space, { closure }]) => {
        if (!closure) return [];
        const day = addisAbabaDate(daysFrom(now, closure.inDays));
        return [{ id: seedId(`partner-closure:${space}`), spaceId: spaceId(space), reason: closure.reason, startsAt: new Date(`${day}T04:00:00Z`), endsAt: new Date(`${day}T08:00:00Z`), createdAt: daysFrom(now, -1) }];
      }),
    );
    await db.insert(organizationInvites).values(
      all.flatMap(([key, { invites }]) =>
        (invites ?? []).map(({ code, ...invite }) => ({ id: seedId(`partner-invite:${code}`), organizationId: partnerId(key), ...invite, codeHash: hashInviteCode(code), createdAt: daysFrom(now, -2), expiresAt: daysFrom(now, INVITE_DAYS_LEFT) })),
      ),
    );
  },
};
