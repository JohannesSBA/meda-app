"use client";

import { createContext, use, useCallback, useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { useLocale } from "@/lib/i18n/locale-context";
import { TOAST_COPY } from "@/lib/toast-copy";
import { addToast, removeToast, TOAST_DURATION_MS, toastFromState, type Toast, type ToastInput } from "@/lib/toasts/queue";

type Show = (toast: ToastInput) => void;

/** Outside a Toaster (a component rendered on its own in a test) messages go nowhere. */
const ToastContext = createContext<Show>(() => {});

/**
 * The shared toasts (issue #102, AGENTS.md §17 "Messages and toasts"), mounted once per frame by
 * LocaleFrame. Visible toasts stack bottom center on phones and bottom right from `sm`; two
 * visually hidden live regions announce each one (`role="status"`, or `role="alert"` for errors),
 * so focus never moves.
 */
export function Toaster({ children }: { children: ReactNode }) {
  const copy = TOAST_COPY[useLocale()];
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const show = useCallback<Show>((toast) => {
    const id = nextId.current++;
    setToasts((queue) => addToast(queue, { ...toast, id }));
  }, []);
  const dismiss = useCallback((id: number) => setToasts((queue) => removeToast(queue, id)), []);

  // An open sheet is in the browser's top layer, over any z-index, so the toasts join it there.
  const region = useRef<HTMLElement>(null);
  useEffect(() => {
    const section = region.current;
    if (!section?.showPopover) return;
    if (toasts.length === 0) {
      section.removeAttribute("popover");
    } else if (document.querySelector("[popover=auto]:popover-open")) {
      section.setAttribute("popover", "manual");
      if (!section.matches(":popover-open")) section.showPopover();
    }
  }, [toasts]);

  const latest = toasts[0];
  return (
    <ToastContext value={show}>
      {children}
      <p role="status" className="sr-only">
        {latest && latest.kind !== "error" ? <span key={latest.id}>{latest.text}</span> : null}
      </p>
      <p role="alert" className="sr-only">
        {latest && latest.kind === "error" ? <span key={latest.id}>{latest.text}</span> : null}
      </p>
      <section
        ref={region}
        aria-label={copy.region}
        className="pointer-events-none fixed inset-x-0 top-auto z-50 flex w-full flex-col overflow-visible bg-transparent text-ink items-center gap-2 px-4 sm:inset-x-auto sm:right-6 sm:w-96 sm:items-stretch sm:px-0 bottom-[calc(1rem+var(--tab-bar)+var(--dock))] md:bottom-6"
      >
        {toasts.length > 0 ? (
          <ol className="grid w-full max-w-sm gap-2 sm:max-w-none">
            {toasts.map((toast) => (
              <ToastItem key={toast.id} toast={toast} closeLabel={copy.close} onClose={dismiss} />
            ))}
          </ol>
        ) : null}
      </section>
    </ToastContext>
  );
}

function ToastItem({ toast, closeLabel, onClose }: { toast: Toast; closeLabel: string; onClose: (id: number) => void }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const remaining = useRef(TOAST_DURATION_MS[toast.kind]);
  const paused = hovered || focused;

  // Counts down only while nobody is reading it: hovering or focusing it stops the clock.
  useEffect(() => {
    if (paused) return;
    const started = Date.now();
    const timer = setTimeout(() => onClose(toast.id), remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current -= Date.now() - started;
    };
  }, [paused, onClose, toast.id]);

  const isError = toast.kind === "error";
  return (
    <li
      data-kind={toast.kind}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose(toast.id);
      }}
      className="pointer-events-auto flex items-start gap-3 rounded-lg border bg-paper py-3 pr-2 pl-4 text-base shadow-[0_12px_32px_-16px_rgb(0_0_0/0.45)] motion-safe:animate-[toast-in_180ms_ease-out]"
    >
      <ToastIcon error={isError} />
      <p className="min-w-0 flex-1 py-0.5 font-medium">{toast.text}</p>
      <button
        type="button"
        onClick={() => onClose(toast.id)}
        aria-label={closeLabel}
        className="-my-1 grid size-9 shrink-0 place-items-center rounded-md text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
          <path d="M4 4l8 8M12 4l-8 8" />
        </svg>
      </button>
    </li>
  );
}

/** One-colour mark in the text's colour: a circled "!" for errors, a tick otherwise. */
function ToastIcon({ error }: { error: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="mt-0.5 size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      {error ? (
        <>
          <circle cx="10" cy="10" r="7.25" />
          <path d="M10 6.5v4" />
          <path d="M10 13.5h.01" />
        </>
      ) : (
        <path d="M5 10.5l3.25 3.25L15 7" />
      )}
    </svg>
  );
}

/** Shows a toast from a client component: `const toast = useToast(); toast({ kind: "success", text })`. */
export function useToast(): Show {
  return use(ToastContext);
}

/**
 * Results already shown, page-wide. A result is a new object each time an action answers, so
 * this shows each one once even when the part showing it moves or mounts again (a form that
 * swaps branches when it worked), and never shows an old one twice.
 */
const shownResults = new WeakSet<object>();

/**
 * Turns each new result of a server action (`useActionState`) into a toast. Reads Meda's usual
 * shapes (`{ error } | { notice }`, `{ tone, message }`) unless `read` says otherwise. A form's
 * starting state (`null`, or `tone: "idle"`) reads as nothing, so it never shows.
 */
export function useActionToast<S>(state: S, read: (state: S) => ToastInput | null = toastFromState): void {
  const show = useToast();
  // `read` is often an inline arrow: reading it through an effect event keeps a new one each
  // render from counting as a new result.
  const announce = useEffectEvent((next: S) => {
    const toast = read(next);
    if (toast) show(toast);
  });
  useEffect(() => {
    if (typeof state !== "object" || state === null || shownResults.has(state)) return;
    shownResults.add(state);
    announce(state);
  }, [state]);
}

/** `useActionToast` as an element, for a form that already renders its parts: `<ActionToast state={state} />`. */
export function ActionToast<S>({ state, read }: { state: S; read?: (state: S) => ToastInput | null }) {
  useActionToast(state, read);
  return null;
}

/**
 * A message the server put in the URL after a redirect (an admin's "Refunded", "password changed"):
 * shows it once as a toast, then takes the parameter out of the address so a reload doesn't repeat it.
 */
export function UrlToast({ kind, text, param }: ToastInput & { param: string }) {
  const show = useToast();
  // No dependency list on purpose: the same action twice lands on the same props, so the URL
  // itself says whether this message is new. Taking the param away makes it show only once.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has(param)) return;
    url.searchParams.delete(param);
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    show({ kind, text });
  });
  return null;
}
