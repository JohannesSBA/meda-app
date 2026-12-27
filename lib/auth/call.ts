import "server-only";
import { isAPIError } from "better-auth/api";

/** What a sign-in or account call came to: its answer, or Better Auth's error code and HTTP status, or how long to wait after too many tries. */
export type AuthCall<T = unknown> = { ok: true; data: T } | { ok: false; code?: string; status?: number; waitMinutes?: number };

/** Runs a Better Auth call. A refusal becomes a value; anything else, such as the database being down, is thrown. */
export async function callAuth<T>(call: Promise<T>): Promise<AuthCall<T>> {
  try {
    return { ok: true, data: await call };
  } catch (error) {
    if (!isAPIError(error)) throw error;
    return { ok: false, code: error.body?.code, status: error.statusCode };
  }
}
