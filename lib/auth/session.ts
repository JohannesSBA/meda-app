/** The account fields the app reads from a session. */
export type SessionUser = {
  id: string;
  name: string;
  email: string;
  image?: string | null;
  createdAt: Date;
};

/** Who is signed in and, while a Meda admin views Meda as them (issue #80), the admin's id. */
export type SignedInSession = { user: SessionUser; impersonatedBy: string | null };
