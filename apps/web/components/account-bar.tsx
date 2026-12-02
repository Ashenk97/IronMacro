import { isSupabaseConfigured } from "@ironmacro/db";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";

import { CommandPaletteTrigger } from "@/components/command-palette-trigger";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { buttonVariants } from "@/components/ui/button-variants";
import { signOut } from "@/lib/supabase/auth-actions";
import { createClient } from "@/lib/supabase/server";

export function AccountBar() {
  return (
    <header className="flex h-14 items-center justify-between gap-4 border-b px-6">
      <Link href="/" className="text-sm font-semibold tracking-tight">
        IronMacro
      </Link>
      <div className="flex items-center gap-3">
        <CommandPaletteTrigger />
        <ThemeSwitcher />
        <Suspense fallback={<span className="h-8 w-24" />}>
          <AccountActions />
        </Suspense>
      </div>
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
