import { render, waitFor, type RenderOptions } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { Toaster } from "@/components/ui/toaster";

/**
 * Renders inside the app's <Toaster> (issue #102), as LocaleFrame does, so an action's message
 * shows up. Keeps any wrapper the test passes, inside the Toaster.
 */
export function renderWithToaster(ui: ReactElement, options: RenderOptions = {}) {
  const Inner = options.wrapper;
  function Wrapper({ children }: { children: ReactNode }) {
    return <Toaster>{Inner ? <Inner>{children}</Inner> : children}</Toaster>;
  }
  return render(ui, { ...options, wrapper: Wrapper });
}

/** The visible toast whose text holds this (a string matches any part of it), or null. */
export function queryToast(text: string | RegExp): HTMLElement | null {
  const items = [...document.querySelectorAll<HTMLElement>("section > ol > li")];
  return items.find((item) => (typeof text === "string" ? item.textContent?.includes(text) : text.test(item.textContent ?? ""))) ?? null;
}

/** Waits for a visible toast whose text holds this, and returns it. */
export function findToast(text: string | RegExp) {
  return waitFor(() => {
    const toast = queryToast(text);
    if (!toast) throw new Error(`No toast says "${String(text)}". Toasts: ${[...document.querySelectorAll("section > ol > li")].map((item) => item.textContent).join(" | ") || "none"}`);
    return toast;
  });
}
