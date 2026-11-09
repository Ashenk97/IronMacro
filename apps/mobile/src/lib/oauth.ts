import * as AuthSession from "expo-auth-session";
import * as ExpoCrypto from "expo-crypto";
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";

import { authorizeUrlForBrowser, readOAuthReturn } from "@/lib/oauth-return";
import { installPkceCrypto, type PkceTarget } from "@/lib/pkce";
import { supabase } from "@/lib/supabase";

if (typeof window !== "undefined") WebBrowser.maybeCompleteAuthSession();

export type OAuthProvider = "google" | "apple";

const NATIVE_REDIRECT = "ironmacro://auth/callback";
const inFlight = new Map<string, Promise<string | null>>();

export function oauthRedirectUri(): string {
  if (Platform.OS === "web") return AuthSession.makeRedirectUri({ path: "auth/callback" });
  return AuthSession.makeRedirectUri({
    scheme: "ironmacro",
    path: "auth/callback",
    native: NATIVE_REDIRECT,
  });
}

export async function startOAuthSignIn(provider: OAuthProvider): Promise<string | null> {
  if (!supabase) return "Supabase is not configured on this device.";
  if (!ensurePkceCrypto()) return "This device cannot start a secure sign-in.";

  const redirectTo = oauthRedirectUri();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo,
      skipBrowserRedirect: true,
      scopes: provider === "apple" ? "name email" : undefined,
    },
  });
  if (error || !data.url) return providerStartMessage(error?.message);

  const authorizeUrl = authorizeUrlForBrowser(data.url);
  if (Platform.OS === "web" && typeof window !== "undefined") {
    window.location.assign(authorizeUrl);
    return null;
  }

  try {
    const result = await WebBrowser.openAuthSessionAsync(authorizeUrl, redirectTo);
    if (result.type !== "success") return null;
    return await completeOAuthRedirect(result.url);
  } catch {
    return "That sign-in could not start. Try again.";
  }
}

export async function completeOAuthRedirect(url: string): Promise<string | null> {
  const parsed = readOAuthReturn(url);
  if (parsed.kind === "empty") return null;
  if (parsed.kind === "error") return parsed.message;
  if (!supabase) return "Supabase is not configured on this device.";

  const client = supabase;
  if (parsed.kind === "code") {
    const flowId = parsed.flowId;
    return once(parsed.code, async () => {
      const { error } = await client.auth.exchangeCodeForSession(parsed.code, flowId ? { flowId } : undefined);
      return error ? "That sign-in link is invalid or expired." : null;
    });
  }

  return once(parsed.accessToken, async () => {
    const { error } = await client.auth.setSession({
      access_token: parsed.accessToken,
      refresh_token: parsed.refreshToken,
    });
    return error ? "That sign-in link is invalid or expired." : null;
  });
}

function once(key: string, run: () => Promise<string | null>): Promise<string | null> {
  const existing = inFlight.get(key);
  if (existing) return existing;
  const promise = run();
  inFlight.set(key, promise);
  return promise;
}

function ensurePkceCrypto(): boolean {
  const root = globalThis as { crypto?: PkceTarget };
  if (!root.crypto) root.crypto = {};
  return installPkceCrypto(root.crypto, {
    randomBytes: (length) => ExpoCrypto.getRandomBytes(length),
    sha256: (data) =>
      ExpoCrypto.digest(ExpoCrypto.CryptoDigestAlgorithm.SHA256, bytesOf(data) as BufferSource),
  });
}

function bytesOf(data: ArrayBuffer | ArrayBufferView): Uint8Array {
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  const copy = new Uint8Array(data.byteLength);
  copy.set(new Uint8Array(data.buffer as ArrayBuffer, data.byteOffset, data.byteLength));
  return copy;
}

function providerStartMessage(message: string | undefined): string {
  if (message && /not enabled|unsupported provider|validation_failed/i.test(message)) {
    return "That sign-in method is not enabled yet.";
  }
  return "That sign-in could not start. Try again.";
}
