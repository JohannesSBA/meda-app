import { createHash, randomBytes } from "node:crypto";

/** A new secret for an invite link. */
export function newInviteCode(): string {
  return randomBytes(24).toString("base64url");
}

/** What the database keeps of a code, so reading the table doesn't give anyone a working link. */
export function hashInviteCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}
