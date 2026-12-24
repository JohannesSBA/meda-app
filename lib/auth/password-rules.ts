import "server-only";
import { eq } from "drizzle-orm";
import { isCommonPassword } from "@/lib/auth/common-passwords";
import { AUTH_COPY } from "@/lib/auth/copy";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth/forms";
import { getDb } from "@/lib/db/client";
import { organizationMembers, users } from "@/lib/db/schema";
import type { Locale } from "@/lib/i18n/locales";

/** Admins and people in a partner can do more harm with an account, so theirs need a longer one. */
export const LONG_PASSWORD_MIN_LENGTH = 12;

type PasswordOwner = { name: string; email: string; minLength: number };

/** Letters and digits only, in lower case, so "Abebe Bikila" and "abebe.bikila" are the same. */
const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** Whether the password is the person's own name, or their email or the part before the @, with nothing but digits added. */
function isOwnName(password: string, { name, email }: Pick<PasswordOwner, "name" | "email">): boolean {
  const withoutDigits = (text: string) => plain(text).replace(/\d+$/, "");
  const guess = withoutDigits(password);
  return guess !== "" && [name, ...name.split(/\s+/), email, email.split("@")[0]].some((own) => withoutDigits(own) === guess);
}

/**
 * Why `password` can't be the owner's new one, in words, or null (MED-46). Checked here on Meda's
 * own server: nothing about a password goes to another service.
 */
export function passwordProblem(password: string, owner: PasswordOwner, locale: Locale): string | null {
  const errors = AUTH_COPY[locale].errors;
  if (password.length < owner.minLength) return errors.passwordTooShortFor(owner.minLength);
  if (isCommonPassword(password)) return errors.passwordCommon;
  if (isOwnName(password, owner)) return errors.passwordOwnName;
  return null;
}

/** What the rules need to know about the account with this email, or null when there is none. */
export async function findPasswordOwner(email: string): Promise<PasswordOwner | null> {
  const [person] = await getDb()
    .select({ name: users.name, email: users.email, role: users.role, member: organizationMembers.userId })
    .from(users)
    .leftJoin(organizationMembers, eq(organizationMembers.userId, users.id))
    .where(eq(users.email, email.trim().toLowerCase()))
    .limit(1);
  if (!person) return null;
  const needsLong = person.role === "admin" || person.member !== null;
  return { name: person.name, email: person.email, minLength: needsLong ? LONG_PASSWORD_MIN_LENGTH : PASSWORD_MIN_LENGTH };
}
