import assert from "node:assert/strict";
import test from "node:test";

import { securityHeaders } from "./security-headers.ts";

test("production headers pin the Supabase project and deny framing", () => {
  const headers = Object.fromEntries(
    securityHeaders({
      supabaseUrl: "https://ironmacro.supabase.co",
      production: true,
    }).map((header) => [header.key, header.value]),
  );

  assert.equal(headers["X-Frame-Options"], "DENY");
  assert.equal(headers["X-Content-Type-Options"], "nosniff");
  assert.equal(headers["Referrer-Policy"], "strict-origin-when-cross-origin");
  assert.match(headers["Content-Security-Policy"], /connect-src[^;]*https:\/\/ironmacro\.supabase\.co/);
  assert.match(headers["Content-Security-Policy"], /connect-src[^;]*wss:\/\/ironmacro\.supabase\.co/);
  assert.match(headers["Content-Security-Policy"], /img-src[^;]*https:\/\/ironmacro\.supabase\.co/);
  assert.match(headers["Content-Security-Policy"], /frame-ancestors 'none'/);
  assert.doesNotMatch(headers["Content-Security-Policy"], /unsafe-eval/);
  assert.doesNotMatch(headers["Content-Security-Policy"], /127\.0\.0\.1/);
});

test("a missing project URL stays on the supabase.co wildcard", () => {
  const csp = securityHeaders({ production: true }).find((header) => header.key === "Content-Security-Policy");
  assert.match(csp?.value ?? "", /https:\/\/\*\.supabase\.co/);
  assert.match(csp?.value ?? "", /wss:\/\/\*\.supabase\.co/);
});
