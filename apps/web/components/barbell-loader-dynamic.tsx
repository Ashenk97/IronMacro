"use client";

import dynamic from "next/dynamic";

import { BarbellLoaderSkeleton } from "@/components/skeleton";

export const BarbellLoader = dynamic(
  () => import("@/components/barbell-loader").then((mod) => mod.BarbellLoader),
  { ssr: false, loading: () => <BarbellLoaderSkeleton /> },
);
