import { isSupabaseConfigured } from "@ironmacro/db";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";

import { TelemetryBar } from "@/components/telemetry-bar";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { buttonVariants } from "@/components/ui/button-variants";
import { signOut } from "@/lib/supabase/auth-actions";
import { createClient } from "@/lib/supabase/server";

export function AccountBar() {
  return (
    <header className="sticky top-0 z-40 flex h-12 items-center gap-3 border-b border-zinc-900 bg-black/80 px-4 backdrop-blur-md sm:px-6">
      <Link href="/" className="shrink-0 text-sm font-semibold tracking-tight">
        IronMacro
      </Link>
      <TelemetryBar />
      <div className="hidden shrink-0 xl:block">
        <ThemeSwitcher />
      </div>
      <Suspense fallback={<span className="h-7 w-16 shrink-0" />}>
        <AccountActions />
      </Suspense>
    </header>
  );
}

async function AccountActions() {
  await io();
  const configured = isSupabaseConfigured(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
  const email = configured ? await currentEmail() : null;

  if (!email) {
    return (
      <Link href="/login" className={buttonVariants({ size: "sm" })}>
        Sign in
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <span className="max-w-56 truncate text-sm text-muted-foreground">{email}</span>
      <Link href="/#tutorials" className="text-sm text-muted-foreground hover:text-foreground">
        Settings
      </Link>
      <form action={signOut}>
        <button type="submit" className={buttonVariants({ variant: "outline", size: "sm" })}>
          Sign out
        </button>
      </form>
    </div>
  );
}

async function currentEmail(): Promise<string | null> {
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    return data.user?.email ?? null;
  } catch {
    return null;
  }
}
