"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { MouseEvent } from "react";
import { signInPathFor } from "@/lib/auth/return-path";

/**
 * The header's "Sign in" link, set to bring the visitor back to the page they are on (issue #46),
 * query string included (a search, a page number, a payment's tx_ref). The query is read from the
 * address bar when the link is pressed: reading it while rendering would need `useSearchParams`,
 * which turns the shared header dynamic on every page.
 */
export function SignInLink({ signInPath, label }: { signInPath: string; label: string }) {
  const pathname = usePathname();
  const router = useRouter();

  function withQuery(event: MouseEvent<HTMLAnchorElement>) {
    const query = window.location.search;
    if (!query || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    router.push(signInPathFor(signInPath, `${pathname}${query}`));
  }

  return (
    <Link
      href={signInPathFor(signInPath, pathname)}
      onClick={withQuery}
      className="flex min-h-11 items-center rounded-full px-4 text-base font-semibold text-ink ring-[1.5px] ring-ink ring-inset transition-colors hover:bg-ink/6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
    >
      {label}
    </Link>
  );
}
