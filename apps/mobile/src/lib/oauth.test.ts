import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";

import { authorizeUrlForBrowser, readOAuthReturn } from "./oauth-return.ts";
import { installPkceCrypto, type PkceTarget } from "./pkce.ts";

const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
const challenge = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";

test("a sha256 digest becomes the S256 PKCE challenge", async () => {
  const target: PkceTarget = {};
  assert.equal(
    installPkceCrypto(target, {
      randomBytes: (length) => new Uint8Array(length).fill(7),
      sha256: nodeSha256,
    }),
    true,
  );
  const digest = await target.subtle?.digest("SHA-256", new TextEncoder().encode(verifier));
  assert.ok(digest);
  assert.equal(base64Url(digest), challenge);

  const filled = new Uint8Array(4);
  target.getRandomValues?.(filled);
  assert.deepEqual(Array.from(filled), [7, 7, 7, 7]);
});

test("an existing WebCrypto digest is left in place", async () => {
  let calls = 0;
  const target: PkceTarget = {
    getRandomValues: (array) => array,
    subtle: {
      digest: async () => {
        calls += 1;
        return new ArrayBuffer(0);
      },
    },
  };
  assert.equal(installPkceCrypto(target, { randomBytes: () => new Uint8Array(), sha256: nodeSha256 }), true);
  await target.subtle?.digest("SHA-256", new Uint8Array());
  assert.equal(calls, 1);
});

test("the browser authorize URL follows the provider redirect", () => {
  const opened = authorizeUrlForBrowser(
    "https://example.supabase.co/auth/v1/authorize?provider=apple&redirect_to=ironmacro%3A%2F%2Fauth%2Fcallback&code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM&code_challenge_method=s256&scopes=name+email&skip_http_redirect=true",
  );
  const params = new URL(opened).searchParams;
  assert.equal(params.get("skip_http_redirect"), null);
  assert.equal(params.get("provider"), "apple");
  assert.equal(params.get("redirect_to"), "ironmacro://auth/callback");
  assert.equal(params.get("code_challenge"), challenge);
  assert.equal(params.get("code_challenge_method"), "s256");
  assert.equal(params.get("scopes"), "name email");
});

test("an OAuth return carries a code, a session, or a cancellation", () => {
  assert.deepEqual(readOAuthReturn("ironmacro://auth/callback?code=auth-code"), {
    kind: "code",
    code: "auth-code",
    flowId: null,
  });
  assert.deepEqual(readOAuthReturn("ironmacro://auth/callback?code=auth-code&sb_flow_id=abc_def-12"), {
    kind: "code",
    code: "auth-code",
    flowId: "abc_def-12",
  });
  assert.deepEqual(readOAuthReturn("ironmacro://auth/callback?code=auth-code&sb_flow_id=short"), {
    kind: "code",
    code: "auth-code",
    flowId: null,
  });
  assert.deepEqual(readOAuthReturn("ironmacro://auth/callback#access_token=access&refresh_token=refresh"), {
    kind: "session",
    accessToken: "access",
    refreshToken: "refresh",
  });
  assert.deepEqual(readOAuthReturn("ironmacro://auth/callback?access_token=access&refresh_token=refresh"), {
    kind: "session",
    accessToken: "access",
    refreshToken: "refresh",
  });
  assert.deepEqual(readOAuthReturn("ironmacro://auth/callback?error=access_denied"), {
    kind: "error",
    message: "Sign-in was cancelled.",
  });
  assert.deepEqual(readOAuthReturn("ironmacro://auth/callback#error_description=The+user+cancelled"), {
    kind: "error",
    message: "Sign-in was cancelled.",
  });
  assert.deepEqual(readOAuthReturn("ironmacro://auth/callback?error=server_error"), {
    kind: "error",
    message: "Sign-in did not finish. Try again.",
  });
  assert.deepEqual(readOAuthReturn("ironmacro://reset-password"), { kind: "empty" });
  assert.deepEqual(readOAuthReturn("not a url"), { kind: "empty" });
});

function nodeSha256(data: ArrayBuffer | ArrayBufferView): Promise<ArrayBuffer> {
  const bytes =
    data instanceof ArrayBuffer ? Buffer.from(data) : Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  const hash = createHash("sha256").update(bytes).digest();
  return Promise.resolve(hash.buffer.slice(hash.byteOffset, hash.byteOffset + hash.byteLength));
}

function base64Url(buffer: ArrayBuffer): string {
  return Buffer.from(buffer).toString("base64url");
}
