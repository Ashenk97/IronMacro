import { brand, documentTitle } from "@ironmacro/config";
import type { Metadata } from "next";
import { Suspense } from "react";

import { LoginForm } from "@/components/auth/auth-form";
import { safeNextPath } from "@/lib/auth-redirect";

export const metadata: Metadata = {
  title: documentTitle("Sign in"),
  description: `Sign in to ${brand.name}.`,
};

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-16">
      <Suspense fallback={<div className="h-80 w-full max-w-md rounded-3xl border-0 bg-zinc-50 shadow-md dark:border dark:border-zinc-900 dark:bg-zinc-950 dark:shadow-none" />}>
        <LoginContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const initialError = params.error === "auth" ? "That sign-in link is invalid or expired." : undefined;
  return <LoginForm next={safeNextPath(params.next)} initialError={initialError} />;
}
