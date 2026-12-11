import type { HTMLAttributes } from "react";

export function Skeleton({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`skeleton-shimmer ${className}`} {...props} />;
}

export function SkeletonText({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return <Skeleton className={`h-3.5 rounded-md ${className}`} {...props} />;
}

export function SkeletonCircle({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return <Skeleton className={`aspect-square rounded-full ${className}`} {...props} />;
}

export function CatalogListSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div role="status">
      <span className="sr-only">Searching the catalog</span>
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          className="flex h-16 items-center gap-3 border-b border-border px-4"
          aria-hidden
        >
          <SkeletonCircle className="size-10 shrink-0" />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <SkeletonText className="w-2/5" />
            <SkeletonText className="h-3 w-3/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function AnalyticsSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-8">
      <span className="sr-only">Loading training volume</span>
      <section className="grid gap-3 sm:grid-cols-3">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="rounded-xl border border-border bg-card px-4 py-3" aria-hidden>
            <SkeletonText className="h-5 w-24" />
            <SkeletonText className="mt-2 h-8 w-32" />
          </div>
        ))}
      </section>
      <section className="flex flex-col gap-4 rounded-xl border border-border p-4" aria-hidden>
        <SkeletonText className="h-6 w-56" />
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-8 w-28 rounded-full" />
          ))}
        </div>
        <Skeleton className="h-80 w-full rounded-xl" />
        <SkeletonText className="h-4 w-2/3" />
      </section>
    </div>
  );
}

export function CorrelationCanvasSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-4">
      <span className="sr-only">Loading correlation</span>
      <SkeletonText className="h-4 w-40" />
      <Skeleton className="h-64 w-full border border-border bg-card" />
    </div>
  );
}

export function ConsistencyMatrixSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-4">
      <span className="sr-only">Loading consistency</span>
      <SkeletonText className="h-3 w-48" />
      <div className="flex gap-1" aria-hidden>
        {Array.from({ length: 16 }, (_, column) => (
          <div key={column} className="flex flex-col gap-1">
            {Array.from({ length: 7 }, (_, row) => (
              <Skeleton key={row} className="size-3 rounded-[2px] border border-border bg-card" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function BarbellLoaderSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-6">
      <span className="sr-only">Loading the barbell</span>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end" aria-hidden>
        <div className="flex flex-col gap-1">
          <SkeletonText className="h-4 w-24" />
          <Skeleton className="h-10 w-32 border border-border bg-card" />
        </div>
        <div className="flex gap-2">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-8 w-24 rounded-full border border-border bg-card" />
          ))}
        </div>
      </div>
      <Skeleton className="h-40 w-full border border-border bg-card" />
    </div>
  );
}

export function HeatmapSkeleton() {
  return (
    <div role="status" className="flex flex-col items-center gap-6 sm:flex-row sm:justify-center">
      <span className="sr-only">Loading the past 7 days</span>
      {["Front", "Back"].map((title) => (
        <div key={title} className="flex flex-col items-center gap-2" aria-hidden>
          <SkeletonText className="h-5 w-14" />
          <Skeleton className="h-80 w-40 rounded-3xl border border-border bg-card" />
        </div>
      ))}
    </div>
  );
}

export function SetBlockSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <span className="sr-only">Loading the set blocks</span>
      <div className="flex h-12 min-w-0 flex-1 flex-col justify-end" aria-hidden>
        <SkeletonText className="mb-2 h-3 w-20" />
        <Skeleton className="h-0.5 w-full rounded-full" />
      </div>
      <Skeleton className="h-10 w-full rounded-lg sm:w-40" aria-hidden />
    </div>
  );
}
