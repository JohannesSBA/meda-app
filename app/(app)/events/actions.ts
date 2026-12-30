"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { withErrorReporting } from "@/lib/errors";
import { CITY_COOKIE, CITY_COOKIE_MAX_AGE, parseCity } from "@/lib/events/cities";
import { AFTER_PARAM } from "@/lib/events/cursor";
import { FILTER_PARAMS } from "@/lib/events/filters";
import { EVENT_SEARCH_PATH } from "@/lib/routes";

/** The form field with the rest of the search ("q=run&when=today"), so choosing a city keeps it. */
const SEARCH_FIELD = "search";

/** Remembers the city someone browses, or forgets it for "All of Ethiopia", and returns to their search. */
export const setCityAction = withErrorReporting(
  { operation: "events.set_city" },
  async (formData: FormData): Promise<void> => {
    const city = parseCity(formData.get("city"));
    const store = await cookies();
    if (city) {
      store.set(CITY_COOKIE, city, { path: "/", maxAge: CITY_COOKIE_MAX_AGE, sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" });
    } else {
      store.delete(CITY_COOKIE);
    }
    const params = new URLSearchParams(String(formData.get(SEARCH_FIELD) ?? ""));
    params.delete(FILTER_PARAMS.city);
    params.delete(AFTER_PARAM);
    redirect(params.size > 0 ? `${EVENT_SEARCH_PATH}?${params}` : EVENT_SEARCH_PATH);
  },
);
