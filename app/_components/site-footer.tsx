import { LANDING_COPY } from "@/lib/landing-copy";

export function SiteFooter() {
  return (
    <footer className="mx-auto flex w-full max-w-[110rem] flex-wrap justify-between gap-3 border-t border-rule px-[clamp(1.25rem,4vw,6rem)] py-8 text-muted">
      <p>{LANDING_COPY.footer.line}</p>
      <p>{LANDING_COPY.footer.time}</p>
    </footer>
  );
}
