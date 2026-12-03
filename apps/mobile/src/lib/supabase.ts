import { createSandboxFetch, createSupabaseClient, type IronMacroClient } from "@ironmacro/db";
import { Platform } from "react-native";
import "react-native-url-polyfill/auto";

import { authStorage } from "@/lib/auth-storage";
import { createSessionFetch } from "@/lib/session-recovery/fetch";
import { deviceIsOnlineNow } from "@/lib/session-recovery/network";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const webServer = Platform.OS === "web" && typeof window === "undefined";

export const supabase: IronMacroClient | null =
  url && publishableKey && !webServer
    ? createSupabaseClient(url, publishableKey, {
        global: {
          fetch: createSandboxFetch(
            createSessionFetch({
            fetchImpl: globalThis.fetch.bind(globalThis),
            isOnline: deviceIsOnlineNow,
            enqueue: async (write) => {
              const { openSqliteOutbox } = await import("@/lib/session-recovery/sqlite");
              const store = await openSqliteOutbox();
              await store.enqueue(write);
            },
          }),
          ),
        },
        auth: {
          storage: authStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: Platform.OS === "web",
          flowType: "pkce",
        },
      })
    : null;
