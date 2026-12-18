/**
 * Up to two letters that stand in for a profile picture: the first letters of the first
 * and last names, or of the email when there is no name. Handles any script, not only Latin.
 */
export function initialsFor(name: string | null | undefined, email: string): string {
  const words = (name ?? "").trim().split(/\s+/u).filter(Boolean);
  const source = words.length > 0 ? words : [email.trim()];
  if (!source[0]) throw new Error("initialsFor needs a name or an email.");

  const first = firstLetter(source[0]);
  const last = source.length > 1 ? firstLetter(source[source.length - 1]) : "";
  return (first + last).toLocaleUpperCase();
}

function firstLetter(word: string): string {
  // Spread by code point so letters outside the Basic Multilingual Plane aren't cut in half.
  return [...word][0] ?? "";
}
