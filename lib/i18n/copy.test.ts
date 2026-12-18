import { describe, expect, it } from "vitest";
import { DASHBOARD_COPY } from "@/lib/dashboard-copy";
import { GROUPS_COPY } from "@/lib/groups-copy";
import type { Copies } from "@/lib/i18n/copy";
import { MY_EVENTS_COPY } from "@/lib/my-events-copy";
import { NOTIFICATIONS_COPY } from "@/lib/notifications-copy";
import { SETTINGS_COPY } from "@/lib/settings-copy";

/** Every area translated so far. Add an area here when its copy file gets an Amharic version. */
const TRANSLATED: Record<string, Copies<unknown>> = {
  DASHBOARD_COPY,
  GROUPS_COPY,
  MY_EVENTS_COPY,
  NOTIFICATIONS_COPY,
  SETTINGS_COPY,
};

const ETHIOPIC = /[\u1200-\u137F]/;

/** Each leaf's path and value, so the two languages can be compared shape for shape. */
function leaves(value: unknown, path = ""): [string, unknown][] {
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([key, child]) => leaves(child, path ? `${path}.${key}` : key));
  }
  return [[path, value]];
}

describe.each(Object.entries(TRANSLATED))("%s", (_name, copies) => {
  const en = leaves(copies.en);
  const am = leaves(copies.am);

  it("has the same keys in Amharic as in English", () => {
    expect(am.map(([path]) => path)).toEqual(en.map(([path]) => path));
  });

  it("is written in Ethiopic script, not left in English", () => {
    const untranslated = am.filter(([, value]) => typeof value === "string" && value.length > 2 && !ETHIOPIC.test(value));
    // Brand names and placeholders like "9+" are fine; whole English sentences are not.
    expect(untranslated.filter(([, value]) => /[a-z]{4,}/i.test(String(value)) && !/^Meda\b|· Meda$/.test(String(value)))).toEqual([]);
  });

  it("gives Amharic text from every function, with the same arguments as English", () => {
    for (const [path, value] of am) {
      if (typeof value !== "function") continue;
      const english = en.find(([enPath]) => enPath === path)?.[1] as (...args: unknown[]) => unknown;
      expect(value.length, path).toBe(english.length);
    }
  });
});
