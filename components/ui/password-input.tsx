"use client";

import { useState, type ComponentProps } from "react";
import { EyeIcon, EyeOffIcon } from "@/app/(app)/_components/icons";
import { FIELD } from "@/app/auth/_components/field-styles";
import { AUTH_COPY } from "@/lib/auth/copy";
import { useLocale } from "@/lib/i18n/locale-context";

/** A password field with a button that shows what was typed. Takes any input's props but the type. */
export function PasswordInput({ className = "", ...props }: Omit<ComponentProps<"input">, "type">) {
  const copy = AUTH_COPY[useLocale()].fields;
  const [isShown, setIsShown] = useState(false);
  return (
    <span className="relative block">
      <input {...props} type={isShown ? "text" : "password"} autoCapitalize="none" spellCheck={false} className={`${FIELD} pr-13 ${className}`} />
      <button
        type="button"
        aria-pressed={isShown}
        aria-label={copy.showPassword}
        onClick={() => setIsShown((shown) => !shown)}
        className="absolute inset-y-0 right-0.5 my-auto grid size-11 place-items-center rounded-lg text-muted hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink"
      >
        {isShown ? <EyeOffIcon /> : <EyeIcon />}
      </button>
    </span>
  );
}
