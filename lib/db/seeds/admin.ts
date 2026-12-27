import { eq, inArray } from "drizzle-orm";
import type { AdminAction, AdminTarget } from "@/lib/admin/rules";
import { adminActions, featureFlagChanges, featureFlags } from "@/lib/db/schema";
import { EVENTS, eventId } from "@/lib/db/seeds/events";
import { GROUPS } from "@/lib/db/seeds/groups";
import { PARTNERS, partnerId, type PartnerKey } from "@/lib/db/seeds/partners";
import { PEOPLE, type PersonKey } from "@/lib/db/seeds/people";
import { daysFrom, isSeeded, minutesFrom, seedId, type SeedArea } from "@/lib/db/seeds/shared";
import type { FeatureKey } from "@/lib/feature-flags/rules";

type Target = { targetKind: AdminTarget; targetId: string; targetLabel: string };

function account(person: PersonKey): Target {
  return { targetKind: "account", targetId: PEOPLE[person].id, targetLabel: PEOPLE[person].name };
}
function event(key: keyof typeof EVENTS): Target {
  return { targetKind: "event", targetId: eventId(key), targetLabel: EVENTS[key].title };
}
function group(key: keyof typeof GROUPS): Target {
  return { targetKind: "group", targetId: GROUPS[key].id, targetLabel: GROUPS[key].name };
}

function partner(key: PartnerKey): Target {
  return { targetKind: "organization", targetId: partnerId(key), targetLabel: PARTNERS[key].name };
}

/** One entry of every kind in the admin log. */
const LOG: Record<AdminAction, Target & { reason?: string }> = {
  ban: { ...account("robel"), reason: "Sold tickets for a venue that was never booked." },
  unban: account("marta"),
  delete_account: { targetKind: "account", targetId: "seed-deleted-account", targetLabel: "Deleted account", reason: "Asked by email." },
  delete_event: { ...event("cancelledConcert"), reason: "Duplicate listing." },
  verify_group: group("runners"),
  unverify_group: group("football"),
  impersonate_start: account("yonas"),
  impersonate_stop: account("yonas"),
  release_payout: event("payoutPaid"),
  stop_payout: { ...event("payoutCancelled"), reason: "The event never took place." },
  lift_host_caps: account("hanna"),
  restore_host_caps: account("selam"),
  approve_split_payouts: account("selam"),
  revoke_split_payouts: account("robel"),
  dismiss_reports: event("parkYoga"),
  clear_review: event("danceWorkshop"),
  create_partner: partner("invited"),
  invite_partner_owner: partner("invited"),
  edit_partner: partner("arena"),
  record_partner_payment: partner("arena"),
  pause_partner: partner("paused"),
  resume_partner: partner("arena"),
};

/** Payments, partner accounts, their setup and the public side are on, so all can be tried; the demo flag was turned on and off again. */
const FLAGS: Record<FeatureKey, readonly boolean[]> = { chapa_payments: [true], feature_flags_demo: [true, false], partner_workspace: [true], recurring_events: [true], public_marketplace: [true], partner_onboarding: [true] };
const FLAG_KEYS = Object.keys(FLAGS) as FeatureKey[];

export const admin: SeedArea = {
  name: "admin",
  async clear(db) {
    await db.delete(adminActions).where(isSeeded(adminActions.id));
    // Versions count up from zero, so the whole history of a seeded flag starts again.
    await db.delete(featureFlagChanges).where(inArray(featureFlagChanges.key, FLAG_KEYS));
  },
  async fill(db, now) {
    await db.insert(adminActions).values(
      (Object.keys(LOG) as AdminAction[]).map((action, index) => ({
        id: seedId(`admin-action:${action}`),
        adminId: PEOPLE.admin.id,
        action,
        ...LOG[action],
        createdAt: minutesFrom(now, -45 * (index + 1)),
      })),
    );
    for (const key of FLAG_KEYS) {
      const history = FLAGS[key];
      await db.update(featureFlags).set({ enabled: history[history.length - 1], version: history.length, updatedAt: now }).where(eq(featureFlags.key, key));
      await db.insert(featureFlagChanges).values(
        history.map((newEnabled, index) => ({
          id: seedId(`flag-change:${key}:${index}`),
          key,
          actorId: PEOPLE.admin.id,
          oldEnabled: index === 0 ? false : history[index - 1],
          newEnabled,
          version: index + 1,
          createdAt: daysFrom(now, index - history.length),
        })),
      );
    }
  },
};
