import {
  onboardingProfileWrite,
  type OnboardingInput,
} from "@ironmacro/db";

import { deviceIsOnlineNow } from "@/lib/session-recovery/network";
import { OFFLINE_SAVED } from "@/lib/session-recovery/policy";
import { readPersistedAuthSession } from "@/lib/session-recovery/persist";
import { readProfilePreferences, rememberProfilePreferences } from "@/lib/session-recovery/preferences";
import { supabase } from "@/lib/supabase";

export { OFFLINE_SAVED };

export async function saveOnboarding(input: OnboardingInput): Promise<string | null> {
  if (!supabase) return "Supabase is not configured on this device.";
  const userId = await localUserId();
  if (!userId) return "Sign in to save your profile.";
  const profiles = profileTable(supabase);
  const existing = await profiles.from("profiles").select("preferences").eq("id", userId).maybeSingle();
  let preferences = existing.data?.preferences;
  if (!existing.error) {
    await rememberProfilePreferences(userId, preferences);
  } else if (await deviceIsOnlineNow()) {
    return existing.error.message;
  } else {
    preferences = await readProfilePreferences(userId);
  }
  const write = onboardingProfileWrite(preferences, input);
  if ("error" in write) return write.error;
  const offline = !(await deviceIsOnlineNow());
  const updated = await profiles.from("profiles").update(write.value).eq("id", userId).select("id");
  if (updated.error) return updated.error.message;
  if (updated.data && updated.data.length > 0) return offline ? OFFLINE_SAVED : null;
  const inserted = await profiles.from("profiles").insert({ id: userId, ...write.value });
  if (inserted.error) return inserted.error.message;
  return offline ? OFFLINE_SAVED : null;
}

interface ProfileGateway {
  from(table: "profiles"): {
    select(columns: "preferences"): {
      eq(column: "id", value: string): {
        maybeSingle(): Promise<{ data: { preferences: unknown } | null; error: { message: string } | null }>;
      };
    };
    update(values: object): {
      eq(column: "id", value: string): {
        select(columns: "id"): Promise<{ data: { id: string }[] | null; error: { message: string } | null }>;
      };
    };
    insert(values: object): Promise<{ error: { message: string } | null }>;
  };
}

function profileTable(client: unknown): ProfileGateway {
  return client as ProfileGateway;
}

async function localUserId(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  if (data.session?.user.id) return data.session.user.id;
  const persisted = await readPersistedAuthSession();
  return persisted?.userId ?? null;
}
