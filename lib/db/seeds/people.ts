import { randomUUID } from "node:crypto";
import { eq, inArray, like } from "drizzle-orm";
import { hashPassword, symmetricEncrypt } from "better-auth/crypto";
import { codeIdentifier } from "@/lib/auth/codes";
import { accountBans, accounts, hostLimits, hostPayoutAccounts, limitCounts, securityEvents, sessions, twoFactors, userProfiles, users, verifications } from "@/lib/db/schema";
import { daysFrom, isSeededPerson, minutesFrom, personId, type SeedArea } from "@/lib/db/seeds/shared";
import { HOST_TERMS_VERSION } from "@/lib/hosts/terms";
import { hourOf, SECURITY_EVENTS } from "@/lib/security-log/rules";

/** Everyone in the test data. None of them is real; example.com never delivers mail. */
export const PEOPLE = {
  /** Approved host: her payments split straight to her. */
  selam: { id: personId("selam"), name: "Selam Tesfaye", daysOnMeda: 210 },
  /** Host waiting for approval: Meda holds her money until after each event. */
  hanna: { id: personId("hanna"), name: "Hanna Girma", daysOnMeda: 95 },
  /** Banned host: his events are hidden. */
  robel: { id: personId("robel"), name: "Robel Desta", daysOnMeda: 40 },
  yonas: { id: personId("yonas"), name: "Yonas Alemu", daysOnMeda: 120 },
  liya: { id: personId("liya"), name: "Liya Mekonnen", daysOnMeda: 75 },
  abel: { id: personId("abel"), name: "Abel Haile", daysOnMeda: 33 },
  marta: { id: personId("marta"), name: "Marta Assefa", daysOnMeda: 12 },
  /** Partner accounts (partners.ts): three owners, and a manager, a receptionist and an accountant. */
  tigist: { id: personId("tigist"), name: "Tigist Worku", daysOnMeda: 58 },
  samuel: { id: personId("samuel"), name: "Samuel Kebede", daysOnMeda: 45 },
  rahel: { id: personId("rahel"), name: "Rahel Mulugeta", daysOnMeda: 30 },
  dawit: { id: personId("dawit"), name: "Dawit Bekele", daysOnMeda: 28 },
  bereket: { id: personId("bereket"), name: "Bereket Tadesse", daysOnMeda: 380 },
  /** Halfway through setting up her venue. */
  meron: { id: personId("meron"), name: "Meron Abebe", daysOnMeda: 1 },
  admin: { id: personId("admin"), name: "Test Admin", daysOnMeda: 300 },
} as const;

export type PersonKey = keyof typeof PEOPLE;

export function emailOf(person: PersonKey): string {
  return `${person}@example.com`;
}

/** Signs in as anyone in the test data, for example selam@example.com or admin@example.com. */
export const TEST_PASSWORD = "meda-test-password";

/** What admin@example.com's app makes its codes from, and what signs them in without an app. Only in local test data. */
const TEST_SECOND_STEP_SECRET = "meda-local-test-data-second-step";
export const TEST_BACKUP_CODES = ["admin-local", "local-admin"];

const SEEDED_COUNT = "seed-limit-count";
/** Records about nobody, so deleting the people doesn't take them along. */
const SEEDED_ATTACK = { refused: "5eed0000-0000-4000-8000-0000000000a1", alerted: "5eed0000-0000-4000-8000-0000000000a2" };

const HOSTS: readonly PersonKey[] = ["selam", "hanna", "robel"];

export const people: SeedArea = {
  name: "people",
  async clear(db) {
    await db.delete(accountBans).where(isSeededPerson(accountBans.userId));
    await db.delete(hostLimits).where(isSeededPerson(hostLimits.userId));
    await db.delete(hostPayoutAccounts).where(isSeededPerson(hostPayoutAccounts.userId));
    await db.delete(limitCounts).where(eq(limitCounts.key, SEEDED_COUNT));
    await db.delete(securityEvents).where(inArray(securityEvents.id, Object.values(SEEDED_ATTACK)));
    await db.delete(verifications).where(like(verifications.identifier, "%@example.com"));
    // Takes their passwords and sessions with it.
    await db.delete(users).where(isSeededPerson(users.id));
    await db.delete(userProfiles).where(isSeededPerson(userProfiles.userId));
  },
  async fill(db, now) {
    const everyone = Object.keys(PEOPLE) as PersonKey[];
    await db.insert(users).values(
      everyone.map((key) => {
        const joined = daysFrom(now, -PEOPLE[key].daysOnMeda);
        return { id: PEOPLE[key].id, name: PEOPLE[key].name, email: emailOf(key), emailVerified: true, role: key === "admin" ? ("admin" as const) : ("user" as const), twoFactorEnabled: key === "admin", createdAt: joined, updatedAt: joined };
      }),
    );
    const password = await hashPassword(TEST_PASSWORD);
    await db.insert(accounts).values(everyone.map((key) => ({ id: PEOPLE[key].id, userId: PEOPLE[key].id, providerId: "credential", accountId: PEOPLE[key].id, password })));
    // Someone signed in on a phone, and the admin viewing Meda as someone. Nobody has these tokens' cookies.
    await db.insert(sessions).values([
      { id: "seed-session-selam", token: randomUUID(), userId: PEOPLE.selam.id, passwordConfirmedAt: minutesFrom(now, -5), device: "phone-chrome", lastSeenAt: minutesFrom(now, -5), expiresAt: daysFrom(now, 6) },
      { id: "seed-session-viewing", token: randomUUID(), userId: PEOPLE.yonas.id, impersonatedBy: PEOPLE.admin.id, expiresAt: minutesFrom(now, 60) },
    ]);
    // The admin's second step, with a known secret so an app keeps working after a reseed. Without the
    // app's own secret nobody can use these rows.
    const authSecret = process.env.BETTER_AUTH_SECRET?.trim() || randomUUID();
    const encrypt = (data: string) => symmetricEncrypt({ key: authSecret, data });
    await db.insert(twoFactors).values({ id: "seed-two-factor-admin", userId: PEOPLE.admin.id, secret: await encrypt(TEST_SECOND_STEP_SECRET), backupCodes: await encrypt(JSON.stringify(TEST_BACKUP_CODES)), verified: true });
    // Someone who started setting up the second step and never typed a code. Nothing can read this secret.
    await db.insert(twoFactors).values({ id: "seed-two-factor-selam", userId: PEOPLE.selam.id, secret: "no-secret", backupCodes: "no-codes", failedVerificationCount: 2, lockedUntil: daysFrom(now, -1) });
    // A password reset nobody finished. No code matches this value.
    await db.insert(verifications).values({ id: "seed-verification", identifier: codeIdentifier("forget-password", emailOf("liya")), value: "no-code:1", expiresAt: minutesFrom(now, 5) });

    // Someone tried a few times. Real keys are hashes, so this one never limits anybody.
    await db.insert(limitCounts).values({ key: SEEDED_COUNT, tries: 3, resetsAt: minutesFrom(now, 15) });

    // Last week's security records: people who tried too often, an attack Meda emailed about, and one of every change.
    const hoursAgo = (hours: number) => hourOf(minutesFrom(now, -60 * hours));
    await db.insert(securityEvents).values([
      { id: SEEDED_ATTACK.refused, kind: "refused", limit: "signIn", hour: hoursAgo(30), times: 62 },
      { id: SEEDED_ATTACK.alerted, kind: "alerted", limit: "signIn", hour: hoursAgo(30) },
      { kind: "refused", limit: "signIn", userId: PEOPLE.selam.id, hour: hoursAgo(30), times: 4 },
      { kind: "refused", limit: "book", userId: PEOPLE.yonas.id, hour: hoursAgo(3), times: 2 },
      ...SECURITY_EVENTS.filter((kind) => kind !== "refused" && kind !== "alerted").map((kind, index) => ({ kind, userId: PEOPLE.tigist.id, hour: hoursAgo(5 + index) })),
      // Someone trying out the app may have records for the same hour.
    ]).onConflictDoNothing();

    await db.insert(userProfiles).values(HOSTS.map((key) => ({ userId: PEOPLE[key].id, hostTermsVersion: HOST_TERMS_VERSION, hostTermsAcceptedAt: daysFrom(now, -PEOPLE[key].daysOnMeda) })));

    await db.insert(hostPayoutAccounts).values(
      HOSTS.map((key, index) => ({
        userId: PEOPLE[key].id,
        chapaSubaccountId: `seed-subaccount-${key}`,
        bankCode: "946",
        bankName: "Commercial Bank of Ethiopia (CBE)",
        accountName: PEOPLE[key].name,
        accountLast4: `000${index + 1}`,
        // Hanna just swapped her bank account, so nothing goes to it yet.
        ...(key === "hanna" ? { replacedAt: daysFrom(now, -1) } : {}),
        ...(key === "selam" ? { splitApprovedAt: daysFrom(now, -180), splitApprovedBy: PEOPLE.admin.id } : {}),
      })),
    );

    await db.insert(hostLimits).values({ userId: PEOPLE.hanna.id, capsLiftedAt: daysFrom(now, -20), capsLiftedBy: PEOPLE.admin.id });

    await db.insert(accountBans).values({
      userId: PEOPLE.robel.id,
      reason: "Sold tickets for a venue that was never booked.",
      bannedBy: PEOPLE.admin.id,
      bannedAt: daysFrom(now, -3),
    });
  },
};
