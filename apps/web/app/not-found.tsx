import { brand } from "@ironmacro/config";
import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-start justify-center gap-4 px-6 py-16">
      <p className="text-meta text-muted-foreground">{brand.name}</p>
      <h1 className="text-page-title">Page not found</h1>
      <p className="text-muted-foreground">That route is not part of the app.</p>
      <Link href="/" className="text-sm underline-offset-4 hover:underline">
        Back to dashboard
      </Link>
    </main>
  );
}
