import type { PartnerNotice } from "@/lib/admin-partners-copy";
import type { GroupVerifyNotice } from "@/lib/admin-groups-copy";
import type { PayoutReviewNotice } from "@/lib/admin-payouts-copy";
import type { RefundNotice } from "@/lib/payments/rules";
import type { ReportNotice } from "@/lib/report-copy";
import type { ReviewNotice } from "@/lib/review-copy";
import type { ToastKind } from "@/lib/toasts/queue";

/*
 * How each admin page's `?notice=` shows (issue #102): "success" when what the admin asked for was
 * done, "info" when nothing needed doing (someone got there first), and "error" when it failed or
 * the admin has more to do, so failures are announced as alerts and stay longer.
 */

export const REFUND_NOTICE_KINDS = {
  sent: "success",
  refunded: "success",
  waiting: "info",
  "owed-again": "info",
  "not-owed": "info",
  "no-reference": "error",
  "chapa-refused": "error",
  unconfirmed: "error",
  "retry-refused": "error",
  "payments-off": "error",
} as const satisfies Record<RefundNotice, ToastKind>;

export const PARTNER_NOTICE_KINDS = {
  created: "success",
  "created-no-email": "error",
  saved: "success",
  paid: "success",
  paused: "success",
  resumed: "success",
  invited: "success",
  "invited-no-email": "error",
  changed: "error",
  "no-partner": "error",
} as const satisfies Record<PartnerNotice, ToastKind>;

export const PAYOUT_NOTICE_KINDS = {
  released: "success",
  stopped: "success",
  "not-in-review": "info",
} as const satisfies Record<PayoutReviewNotice, ToastKind>;

export const GROUP_NOTICE_KINDS = {
  verified: "success",
  unverified: "success",
  "no-group": "error",
  renamed: "error",
} as const satisfies Record<GroupVerifyNotice, ToastKind>;

export const REPORT_NOTICE_KINDS = {
  dismissed: "success",
  "no-event": "error",
  "no-reports": "info",
} as const satisfies Record<ReportNotice, ToastKind>;

export const REVIEW_NOTICE_KINDS = {
  cleared: "success",
  "no-event": "error",
  "not-held": "info",
} as const satisfies Record<ReviewNotice, ToastKind>;
