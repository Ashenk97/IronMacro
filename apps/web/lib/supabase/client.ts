"use client";

import { createBrowserClient } from "@supabase/ssr";
import { createSandboxFetch, type Database, type IronMacroClient } from "@ironmacro/db";

import { authCookieOptions } from "@/lib/supabase/cookies";

export function createClient(): IronMacroClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
    );
  }

  return createBrowserClient<Database>(url, publishableKey, {
    cookieOptions: authCookieOptions,
    auth: { flowType: "pkce" },
    global: {
      fetch: createSandboxFetch(globalThis.fetch.bind(globalThis)),
    },
  });
}
