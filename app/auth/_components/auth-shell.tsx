import Link from "next/link";
import type { ReactNode } from "react";
import { LANDING_COPY } from "@/lib/landing-copy";

type AuthShellProps = {
  title: string;
  intro?: string;
  children: ReactNode;
  footer?: ReactNode;
};

/** The frame shared by the sign-in, sign-up and account screens. */
export function AuthShell({ title, intro, children, footer }: AuthShellProps) {
  return (
    <div className="flex flex-1 flex-col p-[clamp(1.25rem,3.8vw,6rem)]">
      <Link
        href="/"
        rel="home"
        className="font-title self-start rounded-sm text-3xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink md:text-4xl"
      >
        {LANDING_COPY.brand}
      </Link>
      <main className="mx-auto grid w-full max-w-md flex-1 content-center gap-8 py-12">
        <div className="grid gap-3">
          <h1 className="font-title text-[clamp(2.5rem,8vw,4rem)] text-balance">{title}</h1>
          {intro && <p className="text-lg leading-snug text-muted">{intro}</p>}
        </div>
        {children}
        {footer && <div className="border-t border-rule pt-5 text-base">{footer}</div>}
      </main>
    </div>
  );
}
