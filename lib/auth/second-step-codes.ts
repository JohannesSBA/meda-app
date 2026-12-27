import { randomInt } from "node:crypto";

export type SecondStepCode = { kind: "app" | "backup"; value: string };

const BACKUP_CODES = 10;
const HALF = 5;
/** No letters or digits that look alike on paper. */
const BACKUP_LETTERS = "abcdefghjkmnpqrstuvwxyz23456789";

/** Codes like "k7m2p-x9qrt". */
export function makeBackupCodes(): string[] {
  const half = () => Array.from({ length: HALF }, () => BACKUP_LETTERS[randomInt(BACKUP_LETTERS.length)]).join("");
  return Array.from({ length: BACKUP_CODES }, () => `${half()}-${half()}`);
}

/** Reads what was typed as one or the other, forgiving spaces, dashes and capitals. Null when it is neither. */
export function readSecondStepCode(typed: unknown): SecondStepCode | null {
  if (typeof typed !== "string") return null;
  const plain = typed.replace(/[\s-]/g, "").toLowerCase();
  if (/^\d{6}$/.test(plain)) return { kind: "app", value: plain };
  return /^[a-z0-9]{10}$/.test(plain) ? { kind: "backup", value: `${plain.slice(0, HALF)}-${plain.slice(HALF)}` } : null;
}
