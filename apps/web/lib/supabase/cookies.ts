import type { CookieOptionsWithName } from "@supabase/ssr";

/**
 * Session cookies are read by the server on the first render and by the
 * browser client when it calls Supabase. SameSite=Lax blocks cross-site
 * requests. Secure is on for production HTTPS. HttpOnly stays off because
 * the Supabase browser client has to read this cookie to authorize requests.
 */
export const authCookieOptions: CookieOptionsWithName = {
  path: "/",
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  maxAge: 400 * 24 * 60 * 60,
};
