import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

import {
  PRODUCTION_ENV_FILES,
  PRODUCTION_KEYS,
  RELEASE_BUILD_COMMANDS,
  findProhibitedDependencies,
  packageManifests,
  productionEnvProblems,
} from "./preflight-release.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const LIVE = {
  NEXT_PUBLIC_SUPABASE_URL: "https://sqwvqzplupxdvfybqnbq.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_web",
  EXPO_PUBLIC_SUPABASE_URL: "https://sqwvqzplupxdvfybqnbq.supabase.co",
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_mobile",
  SUPABASE_URL: "https://sqwvqzplupxdvfybqnbq.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "service-role-secret",
};

function filesFor(values: Record<string, string>): Record<string, string> {
  const files: Record<string, string> = {};
  files[PRODUCTION_ENV_FILES.web[0]] = `${PRODUCTION_KEYS.web[0]}=${values.NEXT_PUBLIC_SUPABASE_URL}\n${PRODUCTION_KEYS.web[1]}=${values.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY}\n`;
  files[PRODUCTION_ENV_FILES.mobile[0]] = `${PRODUCTION_KEYS.mobile[0]}=${values.EXPO_PUBLIC_SUPABASE_URL}\n${PRODUCTION_KEYS.mobile[1]}=${values.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY}\n`;
  files[PRODUCTION_ENV_FILES.server[0]] = `${PRODUCTION_KEYS.server[0]}=${values.SUPABASE_URL}\n${PRODUCTION_KEYS.server[1]}=${values.SUPABASE_SERVICE_ROLE_KEY}\n`;
  return files;
}

test("production env rejects missing, placeholder, local, and publishable service keys", () => {
  assert.deepEqual(productionEnvProblems(filesFor(LIVE)), []);
  const missing = filesFor(LIVE);
  delete missing[PRODUCTION_ENV_FILES.server[0]];
  assert.match(productionEnvProblems(missing).join("\n"), /SUPABASE_URL is missing/);
  assert.match(productionEnvProblems(missing, { SUPABASE_URL: LIVE.SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: LIVE.SUPABASE_SERVICE_ROLE_KEY }).join("\n"), /^$/);

  const placeholder = filesFor({ ...LIVE, NEXT_PUBLIC_SUPABASE_URL: "https://your-project-ref.supabase.co" });
  assert.match(productionEnvProblems(placeholder).join("\n"), /NEXT_PUBLIC_SUPABASE_URL is still a placeholder/);

  const local = filesFor({ ...LIVE, EXPO_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321" });
  assert.match(productionEnvProblems(local).join("\n"), /EXPO_PUBLIC_SUPABASE_URL/);

  const publishable = filesFor({ ...LIVE, SUPABASE_SERVICE_ROLE_KEY: "sb_publishable_secret" });
  assert.match(productionEnvProblems(publishable).join("\n"), /publishable key/);
});

test("package manifests have no AI SDK or wearable dependency", () => {
  assert.deepEqual(findProhibitedDependencies(packageManifests(ROOT)), []);
  const hits = findProhibitedDependencies([
    { file: "apps/web/package.json", names: ["next", "openai"] },
    { file: "apps/mobile/package.json", names: ["expo", "react-native-health"] },
  ]);
  assert.deepEqual(
    hits.map((hit) => hit.name),
    ["openai", "react-native-health"],
  );
});

test("the release script prints the Vercel and EAS commands", () => {
  assert.deepEqual(RELEASE_BUILD_COMMANDS, [
    "vercel --prod",
    "eas build --platform android --profile production",
  ]);
});
