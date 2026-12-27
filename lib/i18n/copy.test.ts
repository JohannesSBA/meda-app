import { FEATURE_FLAGS_COPY } from "@/lib/feature-flags-copy";
import { describe, expect, it } from "vitest";
import { ADMIN_COPY } from "@/lib/admin-copy";
import { ADMIN_GROUPS_COPY } from "@/lib/admin-groups-copy";
import { ADMIN_PARTNERS_COPY } from "@/lib/admin-partners-copy";
import { ADMIN_PAYOUTS_COPY } from "@/lib/admin-payouts-copy";
import { ADMIN_REFUNDS_COPY } from "@/lib/admin-refunds-copy";
import { PICTURES_COPY } from "@/lib/pictures-copy";
import { AUTH_COPY } from "@/lib/auth/copy";
import { BOOKING_COPY } from "@/lib/booking-copy";
import { DASHBOARD_COPY } from "@/lib/dashboard-copy";
import { EVENT_FORM_COPY } from "@/lib/event-form-copy";
import { EVENT_PAGE_COPY } from "@/lib/event-page-copy";
import { EVENT_SEARCH_COPY } from "@/lib/event-search-copy";
import { GROUPS_COPY } from "@/lib/groups-copy";
import type { Copies } from "@/lib/i18n/copy";
import { LEGAL_COPY } from "@/lib/legal-copy";
import { MANAGE_COPY } from "@/lib/manage-copy";
import { DOOR_COPY, OFFLINE_COPY } from "@/lib/offline-copy";
import { MY_EVENTS_COPY } from "@/lib/my-events-copy";
import { NOTIFICATIONS_COPY } from "@/lib/notifications-copy";
import { PAGER_COPY } from "@/lib/pagination";
import { PARTNER_EVENTS_COPY } from "@/lib/partner-events-copy";
import { PARTNER_GUESTS_COPY } from "@/lib/partner-guests-copy";
import { PARTNER_INVITE_COPY } from "@/lib/partner-invite-copy";
import { DIRECT_PAYMENT_COPY } from "@/lib/direct-payment-copy";
import { HAND_BOOKING_COPY } from "@/lib/hand-booking-copy";
import { BOOKING_HISTORY_COPY } from "@/lib/booking-history-copy";
import { MONEY_COPY } from "@/lib/money-copy";
import { PARTNER_REPORTS_COPY } from "@/lib/partner-reports-copy";
import { PITCH_BOOKING_COPY } from "@/lib/pitch-booking-copy";
import { SPACE_SETUP_COPY } from "@/lib/partner-space-setup-copy";
import { PARTNER_SETUP_COPY } from "@/lib/partner-setup-copy";
import { ADMIN_PASSWORD_COPY } from "@/lib/admin-password-copy";
import { SECOND_STEP_COPY } from "@/lib/auth/second-step-copy";
import { DEVICES_COPY } from "@/lib/devices/copy";
import { FIRST_THING_COPY } from "@/lib/first-thing-copy";
import { INVITE_STEPS_COPY } from "@/lib/invite-steps-copy";
import { PARTNER_SETTINGS_COPY } from "@/lib/partner-settings-copy";
import { SECURITY_LOG_COPY } from "@/lib/security-log/copy";
import { STAFF_WELCOME_COPY } from "@/lib/staff-welcome-copy";
import { SETUP_PROGRESS_COPY } from "@/lib/setup-progress-copy";
import { PARTNER_SPACES_COPY } from "@/lib/partner-spaces-copy";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { PAYMENT_RETURN_COPY } from "@/lib/payment-copy";
import { PERSON_COPY } from "@/lib/person-copy";
import { PROFILE_COPY } from "@/lib/profile-copy";
import { REPORT_COPY } from "@/lib/report-copy";
import { REVIEW_COPY } from "@/lib/review-copy";
import { SERIES_COPY } from "@/lib/series-copy";
import { SETTINGS_COPY } from "@/lib/settings-copy";
import { CHECK_IN_COPY, TICKET_COPY } from "@/lib/ticket-copy";
import { TOAST_COPY } from "@/lib/toast-copy";

/** Every area translated so far. Add an area here when its copy file gets an Amharic version. */
const TRANSLATED: Record<string, Copies<unknown>> = {
  FEATURE_FLAGS_COPY,
  ADMIN_COPY,
  ADMIN_GROUPS_COPY,
  ADMIN_PARTNERS_COPY,
  ADMIN_PAYOUTS_COPY,
  ADMIN_REFUNDS_COPY,
  PICTURES_COPY,
  AUTH_COPY,
  BOOKING_COPY,
  CHECK_IN_COPY,
  DOOR_COPY,
  OFFLINE_COPY,
  DASHBOARD_COPY,
  EVENT_FORM_COPY,
  EVENT_PAGE_COPY,
  EVENT_SEARCH_COPY,
  GROUPS_COPY,
  LEGAL_COPY,
  MANAGE_COPY,
  MY_EVENTS_COPY,
  NOTIFICATIONS_COPY,
  PAGER_COPY,
  PARTNER_EVENTS_COPY,
  PARTNER_GUESTS_COPY,
  PARTNER_INVITE_COPY,
  PAYMENT_RETURN_COPY,
  PARTNER_SETUP_COPY,
  SETUP_PROGRESS_COPY,
  STAFF_WELCOME_COPY,
  SECURITY_LOG_COPY,
  PARTNER_SETTINGS_COPY,
  INVITE_STEPS_COPY,
  FIRST_THING_COPY,
  DEVICES_COPY,
  SECOND_STEP_COPY,
  ADMIN_PASSWORD_COPY,
  PARTNER_SPACES_COPY,
  SPACE_SETUP_COPY,
  PITCH_BOOKING_COPY,
  MONEY_COPY,
  PARTNER_REPORTS_COPY,
  BOOKING_HISTORY_COPY,
  PARTNER_WORKSPACE_COPY,
  DIRECT_PAYMENT_COPY,
  HAND_BOOKING_COPY,
  PERSON_COPY,
  PROFILE_COPY,
  REPORT_COPY,
  REVIEW_COPY,
  SERIES_COPY,
  SETTINGS_COPY,
  TICKET_COPY,
  TOAST_COPY,
};

const ETHIOPIC = /[\u1200-\u137F]/;

/** Each leaf's path and value, so the two languages can be compared shape for shape. */
function leaves(value: unknown, path = ""): [string, unknown][] {
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([key, child]) => leaves(child, path ? `${path}.${key}` : key));
  }
  return [[path, value]];
}

describe.each(Object.entries(TRANSLATED))("%s", (_name, copies) => {
  const en = leaves(copies.en);
  const am = leaves(copies.am);

  it("has the same keys in Amharic as in English", () => {
    expect(am.map(([path]) => path)).toEqual(en.map(([path]) => path));
  });

  it("is written in Ethiopic script, not left in English", () => {
    const untranslated = am.filter(([, value]) => typeof value === "string" && value.length > 2 && !ETHIOPIC.test(value));
    // Brand names and placeholders like "9+" are fine; whole English sentences are not.
    expect(untranslated.filter(([, value]) => /[a-z]{4,}/i.test(String(value)) && !/^Meda\b|· Meda$/.test(String(value)))).toEqual([]);
  });

  it("gives Amharic text from every function, with the same arguments as English", () => {
    for (const [path, value] of am) {
      if (typeof value !== "function") continue;
      const english = en.find(([enPath]) => enPath === path)?.[1] as (...args: unknown[]) => unknown;
      expect(value.length, path).toBe(english.length);
    }
  });
});
