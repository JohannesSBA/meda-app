/** Phone numbers as people in Ethiopia write them. Pure. */

const ETHIOPIA = "+251";

/**
 * A typed number with its country code and no spaces, or null when it can't be one. A number
 * without a country code is Ethiopian: "0911 23 45 67", "911234567" and "+251 911 234 567" are the same.
 */
export function parsePhone(typed: string): string | null {
  const compact = typed.replace(/[\s().-]/g, "").replace(/^00/, "+");
  const local = /^(?:\+?251)?0?([1-9]\d{8})$/.exec(compact);
  if (local) return `${ETHIOPIA}${local[1]}`;
  // A wrong length for Ethiopia is a typo, not a foreign number.
  return /^\+[1-9]\d{7,14}$/.test(compact) && !compact.startsWith(ETHIOPIA) ? compact : null;
}

/** A stored number the way it's written locally: "0911 234 567". Foreign ones stay as they are. */
export function formatPhone(phone: string): string {
  const local = /^\+251(\d{3})(\d{3})(\d{3})$/.exec(phone);
  return local ? `0${local[1]} ${local[2]} ${local[3]}` : phone;
}
