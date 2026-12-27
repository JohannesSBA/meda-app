/** What Meda emails a code for. */
export const CODE_PURPOSES = ["email-verification", "forget-password"] as const;
export type CodePurpose = (typeof CODE_PURPOSES)[number];

/** How long an emailed code works. */
export const CODE_MINUTES = 5;

/** How Better Auth files a code in `verifications`. It has no link to the account, only the email. */
export function codeIdentifier(purpose: CodePurpose, email: string): string {
  return `${purpose}-otp-${email}`;
}
