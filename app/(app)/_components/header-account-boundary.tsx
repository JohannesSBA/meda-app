"use client";

import { catchError, type ErrorInfo } from "next/error";
import { DASHBOARD_COPY } from "@/lib/dashboard-copy";
import { useLocale } from "@/lib/i18n/locale-context";

/**
 * Stands in for the account menu when the session lookup fails, so the rest of the header
 * (name, search, notifications) keeps working. The failure itself is already reported by
 * `onRequestError` in instrumentation.ts.
 */
function AccountLoadFailed(_props: object, { retry }: ErrorInfo) {
  const copy = DASHBOARD_COPY[useLocale()].header;
  return (
    <button
      type="button"
      onClick={() => retry()}
      aria-label={copy.accountFailedLabel}
      className="flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-clay ring-[1.5px] ring-current ring-inset transition-colors hover:bg-clay/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
    >
      {copy.accountFailedRetry}
    </button>
  );
}

/** Error boundary for the account corner of the header. */
export const HeaderAccountBoundary = catchError(AccountLoadFailed);
