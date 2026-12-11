import { isSupabaseConfigured } from "@ironmacro/db";
import { Suspense } from "react";

import { PwaShortcutLaunch } from "@/components/pwa-shortcut-launch";
import { IconRail } from "@/components/shell/icon-rail";
import { TelemetryBar } from "@/components/telemetry-bar";
import { createClient } from "@/lib/supabase/server";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-svh flex-1">
      <Suspense fallback={<IconRail email={null} />}>
        <RailAccount />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-12 shrink-0 items-center border-b border-zinc-900 bg-black px-3 sm:px-4">
          <TelemetryBar />
        </header>
        <Suspense fallback={null}>
          <PwaShortcutLaunch />
        </Suspense>
        <div className="flex min-w-0 flex-1 flex-col">{children}</div>
      </div>
    </div>
  );
}

async function RailAccount() {
  return <IconRail email={await currentEmail()} />;
}

async function currentEmail(): Promise<string | null> {
  if (
    !isSupabaseConfigured(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    )
  ) {
    return null;
  }
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    return data.user?.email ?? null;
  } catch {
    return null;
  }
}
