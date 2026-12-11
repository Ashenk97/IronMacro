export interface HeaderOptions {
  supabaseUrl?: string;
  production: boolean;
}

interface SupabaseConnect {
  http: string;
  ws: string;
}

const LOCAL_HTTP = ["http://127.0.0.1:54321", "http://localhost:54321"];
const LOCAL_WS = ["ws://127.0.0.1:54321", "ws://localhost:54321"];

export function securityHeaders(options: HeaderOptions): { key: string; value: string }[] {
  const supabase = supabaseConnect(options.supabaseUrl);
  const connect = ["'self'", supabase.http, supabase.ws];
  if (!options.production) connect.push(...LOCAL_HTTP, ...LOCAL_WS);
  const script = options.production ? ["'self'", "'unsafe-inline'"] : ["'self'", "'unsafe-inline'", "'unsafe-eval'"];
  const csp = [
    "default-src 'self'",
    `script-src ${script.join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${supabase.http}`,
    "font-src 'self' data:",
    `connect-src ${unique(connect).join(" ")}`,
    `media-src 'self' ${supabase.http}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "frame-src 'none'",
  ].join("; ");

  return [
    { key: "Content-Security-Policy", value: csp },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  ];
}

function supabaseConnect(raw: string | undefined): SupabaseConnect {
  const fallback: SupabaseConnect = { http: "https://*.supabase.co", ws: "wss://*.supabase.co" };
  if (!raw) return fallback;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return fallback;
    const ws = url.protocol === "https:" ? "wss:" : "ws:";
    return { http: url.origin, ws: `${ws}//${url.host}` };
  } catch {
    return fallback;
  }
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}
