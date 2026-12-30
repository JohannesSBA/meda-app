import { GlobeIcon } from "@/app/(app)/_components/icons";
import { setLocaleAction } from "@/lib/i18n/actions";
import { LOCALE_NAMES, LOCALE_SHORT_NAMES, LOCALE_TAGS, LOCALES, type Locale } from "@/lib/i18n/locales";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

/**
 * The header's language button: names the other language in its own script ("አማርኛ" on English
 * pages, "English" on Amharic ones), so a reader who can't read the current page still finds it.
 * A globe says what it is. Phones get the short form ("አማ", "EN") so the header stays on one row.
 */
export function LanguageToggle({ locale, label }: { locale: Locale; label: (language: string) => string }) {
  const other = LOCALES.find((candidate) => candidate !== locale) ?? locale;
  return (
    <form action={setLocaleAction}>
      <input type="hidden" name="locale" value={other} />
      <button
        type="submit"
        lang={LOCALE_TAGS[other]}
        aria-label={label(LOCALE_NAMES[other])}
        className={`flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-2 font-language text-sm font-semibold text-ink transition-colors hover:bg-ink/6 md:px-3 ${FOCUS}`}
      >
        <GlobeIcon className="size-5" />
        <span aria-hidden="true" className="md:hidden">
          {LOCALE_SHORT_NAMES[other]}
        </span>
        <span aria-hidden="true" className="hidden md:inline">
          {LOCALE_NAMES[other]}
        </span>
      </button>
    </form>
  );
}

/** Settings' language choice: one button per language, the current one marked as pressed. */
export function LanguageChoice({ locale, label }: { locale: Locale; label: string }) {
  return (
    <form action={setLocaleAction} aria-label={label} className="flex flex-wrap gap-2">
      {LOCALES.map((option) => {
        const current = option === locale;
        return (
          <button
            key={option}
            type="submit"
            name="locale"
            value={option}
            lang={LOCALE_TAGS[option]}
            aria-pressed={current}
            className={`flex min-h-11 items-center rounded-full px-5 font-language text-base font-semibold ring-[1.5px] ring-inset transition-colors ${FOCUS} ${
              current ? "bg-ink text-paper ring-ink" : "text-ink ring-rule hover:bg-ink/6"
            }`}
          >
            {LOCALE_NAMES[option]}
          </button>
        );
      })}
    </form>
  );
}
