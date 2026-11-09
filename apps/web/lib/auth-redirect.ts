const BLOCKED_PREFIXES = ["/login", "/register", "/auth"];

export function safeNextPath(value: string | null | undefined, fallback = "/"): string {
  if (!value) return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return fallback;
  if (value.includes("\n") || value.includes("\r")) return fallback;

  const path = value.split("?")[0] ?? "";
  if (path === "/reset-password") return fallback;
  if (BLOCKED_PREFIXES.some((entry) => path === entry || path.startsWith(`${entry}/`))) return fallback;
  return value;
}
