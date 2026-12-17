"use server";

import { redirect } from "next/navigation";
import { messageForAuthError, parseSignIn, parseSignUp, type AuthFormState } from "@/lib/auth/forms";
import { AFTER_SIGN_IN_PATH, getAuth } from "@/lib/auth/server";

function typed(formData: FormData, key: string): string | undefined {
  const value = formData.get(key);
  return typeof value === "string" ? value : undefined;
}

export async function signInAction(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const values = { email: typed(formData, "email") };
  const parsed = parseSignIn(formData);
  if (!parsed.ok) return { error: parsed.error, values };

  const { error } = await getAuth().signIn.email(parsed.input);
  if (error) return { error: messageForAuthError(error.code), values };

  redirect(AFTER_SIGN_IN_PATH);
}

export async function signUpAction(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const values = { name: typed(formData, "name"), email: typed(formData, "email") };
  const parsed = parseSignUp(formData);
  if (!parsed.ok) return { error: parsed.error, values };

  const { error } = await getAuth().signUp.email(parsed.input);
  if (error) return { error: messageForAuthError(error.code), values };

  redirect(AFTER_SIGN_IN_PATH);
}

export async function signOutAction(): Promise<void> {
  await getAuth().signOut();
  redirect("/");
}
