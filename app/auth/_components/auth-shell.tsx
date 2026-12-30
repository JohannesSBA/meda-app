import Link from "next/link";
import type { ReactNode } from "react";
import { LanguageToggle } from "@/app/_components/language-switch";
import { Brand } from "@/components/ui/brand";
import { DASHBOARD_COPY } from "@/lib/dashboard-copy";
import type { Locale } from "@/lib/i18n/locales";

type AuthShellProps = {
  /** Above the title: where the reader is on a longer way. */
  steps?: ReactNode;
  title: string;
  intro?: string;
  children: ReactNode;
  footer?: ReactNode;
  locale: Locale;
};

function HomeLink() {
  return (
    <Link
      href="/"
      rel="home"
      className="tap-area font-title self-start rounded-sm text-3xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink md:text-4xl"
    >
      <Brand />
    </Link>
  );
}

/** The frame shared by the sign-in, sign-up and account screens, with a way to switch language. */
export function AuthShell({ steps, title, intro, children, footer, locale }: AuthShellProps) {
  return (
    <div className="flex flex-1 flex-col px-[clamp(1.25rem,3.8vw,6rem)] py-4 md:py-[clamp(1.25rem,3.8vw,6rem)]">
      <header className="flex items-center justify-between gap-4">
        <HomeLink />
        <LanguageToggle locale={locale} label={DASHBOARD_COPY[locale].header.language} />
      </header>
      <main className="mx-auto grid w-full max-w-md flex-1 content-start gap-6 pt-8 pb-10 md:content-center md:gap-8 md:py-12">
        {steps}
        <div className="grid gap-2">
          <h1 className="font-title text-[clamp(2.5rem,8vw,4rem)] text-balance">{title}</h1>
          {intro && <p className="text-lg leading-snug text-muted">{intro}</p>}
        </div>
        {children}
        {footer && <div className="text-base">{footer}</div>}
      </main>
    </div>
  );
}

/** What shows while the reader's language is read: the brand alone, where the screen's frame will be. */
export function AuthShellFrame() {
  return (
    <div className="flex flex-1 flex-col p-[clamp(1.25rem,3.8vw,6rem)]">
      <HomeLink />
    </div>
  );
}
