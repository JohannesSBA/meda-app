/**
 * Who is a Meda admin (issue #58): the Neon Auth user ids listed in ADMIN_USER_IDS, separated by
 * commas or spaces. Nobody is an admin when it is unset. Pure, so it is tested without a server.
 */
type Env = Record<string, string | undefined>;

export function readAdminIds(env: Env = process.env): ReadonlySet<string> {
  return new Set((env.ADMIN_USER_IDS ?? "").split(/[\s,]+/).filter(Boolean));
}

export function isAdmin(userId: string | null | undefined, env: Env = process.env): boolean {
  return Boolean(userId) && readAdminIds(env).has(userId as string);
}
