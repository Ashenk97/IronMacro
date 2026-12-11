import { createHmac } from "node:crypto";

export interface JwtClaims {
  sub?: string;
  role: "authenticated" | "service_role" | "anon";
  email?: string;
}

/** HS256 token accepted by a local or self-hosted Supabase project that shares this secret. */
export function signSupabaseJwt(claims: JwtClaims, secret: string, issuer = "supabase"): string {
  const header = base64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const now = Math.floor(Date.now() / 1000);
  const payload = base64Url(
    JSON.stringify({
      aud: claims.role === "authenticated" ? "authenticated" : claims.role,
      iss: issuer,
      iat: now,
      exp: now + 60 * 60,
      role: claims.role,
      ...(claims.sub ? { sub: claims.sub } : {}),
      ...(claims.email ? { email: claims.email } : {}),
    }),
  );
  const unsigned = `${header}.${payload}`;
  const signature = createHmac("sha256", secret).update(unsigned).digest("base64url");
  return `${unsigned}.${signature}`;
}

function base64Url(value: string): string {
  return Buffer.from(value).toString("base64url");
}
