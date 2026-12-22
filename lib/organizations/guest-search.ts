import { searchWords } from "@/lib/events/search";

/** What a partner's team typed to find a guest (MED-36). Pure. */
export type GuestSearch = {
  /** Every one must be in the guest's name. */
  words: string[];
  /** Part of a phone number, without the country code or the 0 in front, or null when it can't be one. */
  phoneDigits: string | null;
};

const MIN_PHONE_DIGITS = 3;

/** Reads a query from `parseSearchQuery`. "0911 23", "+251 911 23" and "91123" find the same numbers. */
export function guestSearch(query: string): GuestSearch {
  const words = searchWords(query);
  if (!/^[+\d\s().-]+$/.test(query)) return { words, phoneDigits: null };
  const digits = query.replace(/\D/g, "").replace(/^(?:00)?251/, "").replace(/^0+/, "");
  return { words, phoneDigits: digits.length >= MIN_PHONE_DIGITS ? digits : null };
}
