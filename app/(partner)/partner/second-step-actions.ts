"use server";

import { cookies } from "next/headers";
import { ASK_LATER_COOKIE, ASK_LATER_SECONDS } from "@/lib/auth/second-step-ask";
import { withErrorReporting } from "@/lib/errors";

/** Hides the question about the second step in this browser for a month. */
export const askSecondStepLaterAction = withErrorReporting({ operation: "auth.ask_second_step_later" }, async (): Promise<void> => {
  (await cookies()).set(ASK_LATER_COOKIE, "1", { path: "/", maxAge: ASK_LATER_SECONDS, sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" });
});
