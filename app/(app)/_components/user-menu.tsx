"use client";

import Link from "next/link";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { ChevronDownIcon } from "@/app/(app)/_components/icons";
import { UserAvatar, type AvatarUser } from "@/app/(app)/_components/user-avatar";
import { signOutAction } from "@/app/auth/actions";
import { DASHBOARD_COPY } from "@/lib/dashboard-copy";
import { ADMIN_ROUTES, PARTNER_ROUTES, SIGNED_IN_ROUTES } from "@/lib/routes";
import { useLocale } from "@/lib/i18n/locale-context";
import { forgetSaved } from "@/lib/tickets/door-store";
import { ActionToast } from "@/components/ui/toaster";

type MenuLink = { href: string; name: "workspace" | "hostEvent" | "myEvents" | "myGroups" | "profile" | "settings" | "admin" };

const HOST_LINK: MenuLink = { href: SIGNED_IN_ROUTES.newEvent, name: "hostEvent" };

const MENU_LINKS: readonly MenuLink[] = [
  { href: SIGNED_IN_ROUTES.myEvents, name: "myEvents" },
  { href: SIGNED_IN_ROUTES.myGroups, name: "myGroups" },
  { href: SIGNED_IN_ROUTES.profile, name: "profile" },
  { href: SIGNED_IN_ROUTES.settings, name: "settings" },
];

/** Partner accounts work in their own screens, so the regular ones aren't offered (MED-18). */
const PARTNER_LINKS: readonly MenuLink[] = [
  { href: PARTNER_ROUTES.calendar, name: "workspace" },
  { href: PARTNER_ROUTES.settings, name: "settings" },
];

/** Only admins see it (issue #80); the admin page itself 404s for everyone else anyway. */
const ADMIN_LINK: MenuLink = { href: ADMIN_ROUTES.home, name: "admin" };

const ITEM =
  "flex min-h-11 w-full items-center rounded-md px-3 text-left text-base transition-colors hover:bg-ink/6 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink";

/**
 * The profile picture and chevron at the right of the header. Opens a disclosure panel of
 * account links and the log-out button. Closes on Escape (returning focus to the button),
 * on a click outside, and when a link is followed. `canHost` is false while only partners add events (MED-59).
 */
export function UserMenu({ user, isAdmin = false, isPartner = false, canHost = true }: { user: AvatarUser; isAdmin?: boolean; isPartner?: boolean; canHost?: boolean }) {
  const links = isPartner ? PARTNER_LINKS : canHost ? [HOST_LINK, ...MENU_LINKS] : MENU_LINKS;
  const copy = DASHBOARD_COPY[useLocale()];
  const [isOpen, setIsOpen] = useState(false);
  const [signOutState, signOut, isSigningOut] = useActionState(signOutAction, null);
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    function closeOnOutsidePointer(event: PointerEvent) {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setIsOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setIsOpen(false);
      buttonRef.current?.focus();
    }

    document.addEventListener("pointerdown", closeOnOutsidePointer);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isOpen]);

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        aria-label={isOpen ? copy.header.closeMenu : copy.header.openMenu}
        onClick={() => setIsOpen((open) => !open)}
        className="flex min-h-11 items-center gap-1 rounded-full p-1 transition-colors hover:bg-ink/6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        <UserAvatar user={user} />
        <ChevronDownIcon
          className={`size-5 text-muted transition-transform motion-reduce:transition-none ${isOpen ? "rotate-180" : ""}`}
        />
      </button>

      <div
        id={panelId}
        hidden={!isOpen}
        className="absolute right-0 top-full z-20 mt-2 w-[min(18rem,calc(100vw-2rem))] rounded-xl bg-paper p-2 shadow-lg shadow-ink/10 ring-1 ring-rule"
      >
        <div className="grid gap-0.5 px-3 pt-2 pb-3">
          <p className="truncate font-semibold">{user.name}</p>
          <p className="truncate text-sm text-muted">{user.email}</p>
        </div>
        <nav aria-label={copy.header.menuLabel} className="border-t border-rule pt-2">
          <ul className="grid gap-0.5">
            {(isAdmin ? [...links, ADMIN_LINK] : links).map(({ href, name }) => (
              <li key={href}>
                <Link href={href} onClick={() => setIsOpen(false)} className={ITEM}>
                  {copy.menu[name]}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <form action={signOut} onSubmit={forgetSaved} className="mt-2 border-t border-rule pt-2">
          <button type="submit" disabled={isSigningOut} className={`${ITEM} text-clay disabled:cursor-wait disabled:opacity-70`}>
            {isSigningOut ? copy.menu.signingOut : copy.menu.signOut}
          </button>
          <ActionToast state={signOutState} />
        </form>
      </div>
    </div>
  );
}
