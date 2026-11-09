"use client";

import dynamic from "next/dynamic";

import { SetBlockSkeleton } from "@/components/skeleton";

export const SetBlockLoggerLoader = dynamic(
  () => import("@/components/set-block-logger").then((mod) => mod.SetBlockLogger),
  { ssr: false, loading: () => <SetBlockSkeleton /> },
);
