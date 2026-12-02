export default function Loading() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-6 py-16">
      <div className="h-3 w-24 animate-pulse rounded bg-muted" />
      <div className="h-10 w-56 animate-pulse rounded bg-muted" />
      <div className="h-40 w-full animate-pulse rounded-3xl bg-muted" />
    </main>
  );
}
