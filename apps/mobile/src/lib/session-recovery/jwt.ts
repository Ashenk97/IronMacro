/** Reads the `exp` claim. The signature is not checked; expiry is a local clock comparison. */
export function readJwtExp(token: string): number | null {
  const payload = token.split(".")[1];
  if (!payload) return null;
  try {
    const parsed = JSON.parse(decodeBase64Url(payload)) as { exp?: unknown };
    return typeof parsed.exp === "number" && Number.isFinite(parsed.exp) ? parsed.exp : null;
  } catch {
    return null;
  }
}

export function accessTokenExpired(token: string, nowMs: number): boolean {
  const exp = readJwtExp(token);
  if (exp == null) return false;
  return exp * 1000 <= nowMs;
}

export function isExpiredJwtMessage(value: string): boolean {
  return /jwt expired|invalid jwt|malformed jwt|bad_jwt|pgrst301/i.test(value);
}

function decodeBase64Url(value: string): string {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4);
  return globalThis.atob(padded);
}
