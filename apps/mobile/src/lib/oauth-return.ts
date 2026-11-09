const FLOW_ID = /^[a-zA-Z0-9_-]{8,64}$/;

export type OAuthReturn =
  | { kind: "code"; code: string; flowId: string | null }
  | { kind: "session"; accessToken: string; refreshToken: string }
  | { kind: "error"; message: string }
  | { kind: "empty" };

export function readOAuthReturn(url: string): OAuthReturn {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { kind: "empty" };
  }

  const query = parsed.searchParams;
  const hash = new URLSearchParams(parsed.hash.startsWith("#") ? parsed.hash.slice(1) : parsed.hash);
  const error =
    readParam(query, "error_description") ||
    readParam(query, "error") ||
    readParam(hash, "error_description") ||
    readParam(hash, "error");
  if (error) return { kind: "error", message: oauthErrorMessage(error) };

  const code = readParam(query, "code") || readParam(hash, "code");
  if (code) {
    const flowId = readParam(query, "sb_flow_id") || readParam(hash, "sb_flow_id");
    return { kind: "code", code, flowId: flowId && FLOW_ID.test(flowId) ? flowId : null };
  }

  const accessToken = readParam(query, "access_token") || readParam(hash, "access_token");
  const refreshToken = readParam(query, "refresh_token") || readParam(hash, "refresh_token");
  if (accessToken && refreshToken) return { kind: "session", accessToken, refreshToken };
  return { kind: "empty" };
}

export function oauthErrorMessage(value: string): string {
  const text = value.replace(/\+/g, " ");
  let decoded = text;
  try {
    decoded = decodeURIComponent(text);
  } catch {
    decoded = text;
  }
  if (/access_denied|cancel/i.test(decoded)) return "Sign-in was cancelled.";
  return "Sign-in did not finish. Try again.";
}

/**
 * signInWithOAuth adds skip_http_redirect so the client can read the URL.
 * The browser must follow the provider redirect, so that flag is removed
 * before the page is opened.
 */
export function authorizeUrlForBrowser(url: string): string {
  const parsed = new URL(url);
  parsed.searchParams.delete("skip_http_redirect");
  return parsed.toString();
}

function readParam(params: URLSearchParams, key: string): string | null {
  const value = params.get(key);
  return value && value.length > 0 ? value : null;
}
