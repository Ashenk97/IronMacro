import { createServerClient } from "@supabase/ssr";
import type { Database } from "@ironmacro/db";
import { NextResponse, type NextRequest } from "next/server";

import { safeNextPath } from "@/lib/auth-redirect";
import { authCookieOptions } from "@/lib/supabase/cookies";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/macros",
  "/analytics",
  "/recipes",
  "/search",
  "/onboarding",
  "/reset-password/update",
  "/workout",
  "/grocery",
  "/loader",
];

const GUEST_PATHS = new Set(["/login", "/register", "/reset-password"]);

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) return response;

  const supabase = createServerClient<Database>(url, publishableKey, {
    cookieOptions: authCookieOptions,
    auth: { flowType: "pkce" },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const signedIn = await readSignedIn(supabase, request);
  const { pathname } = request.nextUrl;

  if (!signedIn && isProtected(pathname)) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/login";
    redirectUrl.search = "";
    const next = `${pathname}${request.nextUrl.search}`;
    redirectUrl.searchParams.set("next", next);
    return carryCookies(NextResponse.redirect(redirectUrl), response);
  }

  if (signedIn && GUEST_PATHS.has(pathname)) {
    const redirectUrl = request.nextUrl.clone();
    const next = safeNextPath(request.nextUrl.searchParams.get("next"));
    const destination = new URL(next, request.url);
    redirectUrl.pathname = destination.pathname;
    redirectUrl.search = destination.search;
    return carryCookies(NextResponse.redirect(redirectUrl), response);
  }

  return response;
}

async function readSignedIn(
  supabase: ReturnType<typeof createServerClient<Database>>,
  request: NextRequest,
): Promise<boolean> {
  try {
    const { data, error } = await supabase.auth.getUser();
    if (data.user) return true;
    if (!error) return false;
    const unreachable =
      error.name === "AuthRetryableFetchError" ||
      error.status === 0 ||
      /fetch failed|network request failed|econnrefused/i.test(error.message);
    return unreachable && hasSessionCookie(request);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return /fetch failed|network request failed|econnrefused/i.test(message) && hasSessionCookie(request);
  }
}

function hasSessionCookie(request: NextRequest): boolean {
  return request.cookies.getAll().some((cookie) => cookie.value && cookie.name.includes("-auth-token"));
}

function isProtected(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function carryCookies(redirect: NextResponse, session: NextResponse): NextResponse {
  session.cookies.getAll().forEach((cookie) => {
    redirect.cookies.set(cookie);
  });
  return redirect;
}
