"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signInPathFor } from "@/lib/auth/return-path";

/** The header's "Sign in" link, set to bring the visitor back to the page they are on (issue #46). */
export function SignInLink({ signInPath, label }: { signInPath: string; label: string }) {
  const pathname = usePathname();
  return (
    <Link
      href={signInPathFor(signInPath, pathname)}
      className="flex min-h-11 items-center rounded-full px-4 text-base font-semibold text-ink ring-[1.5px] ring-ink ring-inset transition-colors hover:bg-ink/6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
    >
      {label}
    </Link>
  );
}
