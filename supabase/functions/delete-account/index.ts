import { createClient } from "jsr:@supabase/supabase-js@2";

import { USER_PURGE_TABLES, confirmationMatches } from "./purge.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const header = request.headers.get("Authorization");
  if (!header?.startsWith("Bearer ")) return json({ error: "Sign in again before deleting this account." }, 401);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const confirmation = body && typeof body === "object" ? Reflect.get(body, "confirmation") : undefined;
  if (!confirmationMatches(confirmation)) return json({ error: "Confirmation phrase did not match." }, 400);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) return json({ error: "Account deletion is not configured." }, 500);

  const caller = createClient(url, anonKey, { global: { headers: { Authorization: header } } });
  const { data, error } = await caller.auth.getUser();
  if (error || !data.user) return json({ error: "Sign in again before deleting this account." }, 401);

  const admin = createClient(url, serviceKey);
  const userId = data.user.id;
  for (const entry of USER_PURGE_TABLES) {
    const { error: deleteError } = await admin.from(entry.table).delete().eq(entry.column, userId);
    if (deleteError) return json({ error: `Could not delete ${entry.table}.` }, 500);
  }

  const removed = await admin.auth.admin.deleteUser(userId);
  if (removed.error) return json({ error: "Could not remove the sign-in." }, 500);
  return json({ deleted: true }, 200);
});

function json(payload: unknown, status: number): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}
