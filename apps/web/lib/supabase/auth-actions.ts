"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { safeNextPath } from "@/lib/auth-redirect";
import { createClient } from "@/lib/supabase/server";

export interface AuthFormState {
  error?: string;
  message?: string;
}

export async function signIn(_state: AuthFormState | null, formData: FormData): Promise<AuthFormState> {
  const email = readEmail(formData);
  const password = readPassword(formData);
  if (!email || !password) return { error: "Enter your email and password." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: signInMessage(error.message) };

  redirect(safeNextPath(readField(formData, "next")));
}

export async function signUp(_state: AuthFormState | null, formData: FormData): Promise<AuthFormState> {
  const email = readEmail(formData);
  const password = readPassword(formData);
  const confirm = readField(formData, "confirm");
  const fullName = readField(formData, "fullName");
  if (!email || !password) return { error: "Enter your email and a password." };
  if (password.length < 8) return { error: "Use at least 8 characters." };
  if (password !== confirm) return { error: "Those passwords do not match." };

  const supabase = await createClient();
  const origin = await requestOrigin();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${origin}/auth/callback`,
      data: fullName ? { full_name: fullName } : undefined,
    },
  });
  if (error) return { error: signUpMessage(error.message) };
  if (!data.session) {
    return { message: "Check your email and confirm the account, then sign in." };
  }

  redirect("/");
}

export async function requestPasswordReset(
  _state: AuthFormState | null,
  formData: FormData,
): Promise<AuthFormState> {
  const email = readEmail(formData);
  if (!email) return { error: "Enter the email on your account." };

  const supabase = await createClient();
  const origin = await requestOrigin();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/callback?next=/reset-password/update`,
  });
  if (error && /rate limit/i.test(error.message)) {
    return { error: "Wait a minute before requesting another reset email." };
  }

  return {
    message: "If an account exists for that email, a reset link is on the way.",
  };
}

export async function updatePassword(
  _state: AuthFormState | null,
  formData: FormData,
): Promise<AuthFormState> {
  const password = readPassword(formData);
  const confirm = readField(formData, "confirm");
  if (!password) return { error: "Enter a new password." };
  if (password.length < 8) return { error: "Use at least 8 characters." };
  if (password !== confirm) return { error: "Those passwords do not match." };

  const supabase = await createClient();
  const { data, error: userError } = await supabase.auth.getUser();
  if (userError || !data.user) return { error: "Open the reset link from your email, then choose a new password." };

  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: "That password was not accepted. Try a different one." };

  redirect("/");
}

export async function signInWithOAuth(
  _state: AuthFormState | null,
  formData: FormData,
): Promise<AuthFormState> {
  const provider = readField(formData, "provider");
  if (provider !== "google" && provider !== "apple") return { error: "Choose Google or Apple to continue." };

  const supabase = await createClient();
  const origin = await requestOrigin();
  const next = safeNextPath(readField(formData, "next"));
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
      skipBrowserRedirect: true,
      scopes: provider === "apple" ? "name email" : undefined,
    },
  });
  if (error || !data.url) return { error: oauthStartMessage(error?.message) };
  redirect(authorizeUrlForBrowser(data.url));
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

async function requestOrigin(): Promise<string> {
  const headerStore = await headers();
  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host");
  if (!host) throw new Error("Missing request host.");
  const proto = headerStore.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}

function readField(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function readEmail(formData: FormData): string {
  const email = readField(formData, "email").toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "";
}

function readPassword(formData: FormData): string {
  const value = formData.get("password");
  return typeof value === "string" ? value : "";
}

function signInMessage(message: string): string {
  if (/invalid login credentials/i.test(message)) return "That email and password do not match.";
  if (/email not confirmed/i.test(message)) return "Confirm your email before signing in.";
  return "Sign-in failed. Check the email and password, then try again.";
}

function authorizeUrlForBrowser(url: string): string {
  const parsed = new URL(url);
  parsed.searchParams.delete("skip_http_redirect");
  return parsed.toString();
}

function oauthStartMessage(message: string | undefined): string {
  if (message && /not enabled|unsupported provider|validation_failed/i.test(message)) {
    return "That sign-in method is not enabled yet.";
  }
  return "That sign-in could not start. Try again.";
}

function signUpMessage(message: string): string {
  if (/already registered|already been registered|user already exists/i.test(message)) {
    return "An account with that email already exists. Sign in instead.";
  }
  if (/password/i.test(message)) return "Use a longer password.";
  return "The account could not be created. Try again.";
}
