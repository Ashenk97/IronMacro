import {
  createClient,
  type SupabaseClient,
  type SupabaseClientOptions,
} from "@supabase/supabase-js";

import type { Database } from "./database.types.ts";

export type IronMacroClient = SupabaseClient<Database>;

/**
 * Typed Supabase client for any JavaScript runtime.
 * Pass platform auth options from the app (cookies on web, AsyncStorage on native).
 * Use the publishable key. Never pass the secret or service-role key here.
 */
export function createSupabaseClient(
  url: string,
  publishableKey: string,
  options?: SupabaseClientOptions<"public">,
): IronMacroClient {
  return createClient<Database>(url, publishableKey, options);
}

export function isSupabaseConfigured(
  url: string | undefined,
  publishableKey: string | undefined,
): boolean {
  return Boolean(url && publishableKey);
}
