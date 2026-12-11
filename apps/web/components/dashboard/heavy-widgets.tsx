"use client";

import dynamic from "next/dynamic";

import {
  ConsistencyMatrixSkeleton,
  CorrelationCanvasSkeleton,
  HeatmapSkeleton,
} from "@/components/skeleton";

export const ConsistencyMatrix = dynamic(
  () => import("@/components/dashboard/widgets/consistency-matrix").then((mod) => mod.ConsistencyMatrix),
  { ssr: false, loading: () => <ConsistencyMatrixSkeleton /> },
);

export const CorrelationCanvas = dynamic(
  () => import("@/components/dashboard/widgets/correlation-canvas").then((mod) => mod.CorrelationCanvas),
  { ssr: false, loading: () => <CorrelationCanvasSkeleton /> },
);

export const MuscleHeatmapWidget = dynamic(
  () => import("@/components/dashboard/widgets/muscle-heatmap-widget").then((mod) => mod.MuscleHeatmapWidget),
  { ssr: false, loading: () => <HeatmapSkeleton /> },
);
