/** The account fields the app reads from a session. */
export type SessionUser = {
  id: string;
  name: string;
  email: string;
  image?: string | null;
  createdAt: Date;
};

/** Who is signed in and, while a Meda admin views Meda as them (issue #80), the admin's id. */
export type SignedInSession = {
  id: string;
  user: SessionUser;
  impersonatedBy: string | null;
  /** When they last typed their password here: signing in, or confirming it since (MED-45). */
  passwordTypedAt: Date;
};
