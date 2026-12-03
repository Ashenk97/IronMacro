"use client";

import type { CorrelationPoint } from "@ironmacro/db";
import { memo, useEffect, useMemo, useState, type PointerEvent } from "react";
import { Bar, ComposedChart, Line, ResponsiveContainer, XAxis, YAxis } from "recharts";

import { DASHBOARD_REFRESH_EVENT } from "@/lib/dashboard-refresh";
import { loadCorrelationCanvas, type CorrelationCanvasResult } from "@/lib/correlation-canvas";

const PLOT_MARGIN = 8;

export function CorrelationCanvas() {
  const [data, setData] = useState<CorrelationCanvasResult | null>(null);
  const [scrub, setScrub] = useState<{ x: number; index: number } | null>(null);

  useEffect(() => {
    let generation = 0;

    function load() {
      const current = ++generation;
      void loadCorrelationCanvas().then((result) => {
        if (current === generation) setData(result);
      });
    }

    load();
    window.addEventListener(DASHBOARD_REFRESH_EVENT, load);
    return () => {
      generation += 1;
      window.removeEventListener(DASHBOARD_REFRESH_EVENT, load);
    };
  }, []);

  const points = data?.points ?? [];
  const active = scrub ? points[scrub.index] : points.at(-1);

  if (!data || !active) {
    return <p className="text-sm text-muted-foreground">Loading correlation…</p>;
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const plot = Math.max(rect.width - PLOT_MARGIN * 2, 1);
    const band = plot / points.length;
    const index = Math.max(0, Math.min(points.length - 1, Math.floor((x - PLOT_MARGIN) / band)));
    const hairline = Math.max(PLOT_MARGIN, Math.min(rect.width - PLOT_MARGIN, x));
    setScrub({ x: hairline, index });
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Readout point={active} />
      <div
        className="relative h-64"
        onPointerMove={onPointerMove}
        onPointerLeave={() => setScrub(null)}
      >
        <Series points={points} />
        {scrub ? (
          <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
            <line
              x1={scrub.x}
              x2={scrub.x}
              y1={0}
              y2="100%"
              stroke="#3F3F46"
              strokeWidth={1}
              strokeDasharray="3 3"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        ) : null}
      </div>
      {data.notice ? <p className="text-sm text-muted-foreground">{data.notice}</p> : null}
    </div>
  );
}

function Readout({ point }: { point: CorrelationPoint }) {
  const weight = point.weightKg ?? point.carriedWeightKg;
  return (
    <table className="font-mono text-[11px] tabular-nums">
      <caption className="mb-1 text-left text-[10px] tracking-[0.16em] text-zinc-500 uppercase">
        {formatDate(point.date)}
      </caption>
      <thead>
        <tr className="text-left text-[10px] tracking-[0.16em] text-zinc-600 uppercase">
          <th className="pr-5 pb-1 font-normal">Weight</th>
          <th className="pr-5 pb-1 font-normal">7-day</th>
          <th className="pr-5 pb-1 font-normal">Calories</th>
          <th className="pb-1 font-normal">Volume</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td className="pr-5 text-[#FAFAFA]">{formatWeight(weight)} kg</td>
          <td className="pr-5 text-zinc-300">{formatDelta(point.delta7Kg)} kg</td>
          <td className="pr-5 text-zinc-400">{formatCount(point.calories)} kcal</td>
          <td className="text-accent">{formatCount(point.volumeKg)} kg</td>
        </tr>
      </tbody>
    </table>
  );
}

const Series = memo(function Series({ points }: { points: readonly CorrelationPoint[] }) {
  const calories = useMemo(() => magnitudeDomain(points.map((point) => point.calories)), [points]);
  const volume = useMemo(() => magnitudeDomain(points.map((point) => point.volumeKg)), [points]);
  const weight = useMemo(
    () => paddedDomain(points.map((point) => point.emaKg)),
    [points],
  );

  return (
    <div className="h-full w-full" role="img" aria-label="Daily calories, 7-day bodyweight average, and rolling weekly tonnage">
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 720, height: 256 }}>
        <ComposedChart
          data={[...points]}
          margin={{ top: PLOT_MARGIN, right: PLOT_MARGIN, bottom: PLOT_MARGIN, left: PLOT_MARGIN }}
          barCategoryGap={1}
        >
          <XAxis dataKey="date" hide height={0} />
          <YAxis yAxisId="calories" hide width={0} domain={calories} />
          <YAxis yAxisId="volume" hide width={0} domain={volume} />
          <YAxis yAxisId="weight" hide width={0} domain={weight} />
          <Bar
            yAxisId="calories"
            dataKey="calories"
            fill="#18181b"
            fillOpacity={0.85}
            stroke="none"
            isAnimationActive={false}
          />
          <Line
            yAxisId="weight"
            type="linear"
            dataKey="emaKg"
            stroke="#FAFAFA"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            dot={false}
            connectNulls={false}
            isAnimationActive={false}
            style={{ shapeRendering: "geometricPrecision" }}
          />
          <Line
            yAxisId="volume"
            type="linear"
            dataKey="volumeKg"
            stroke="var(--accent)"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            dot={false}
            isAnimationActive={false}
            style={{ shapeRendering: "geometricPrecision" }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
});

function magnitudeDomain(values: readonly number[]): [number, number] {
  const max = values.reduce((peak, value) => (value > peak ? value : peak), 0);
  return [0, max > 0 ? max : 1];
}

function paddedDomain(values: readonly (number | null)[]): [number, number] {
  const finite = values.filter((value): value is number => value != null && Number.isFinite(value));
  if (finite.length === 0) return [0, 1];
  const min = Math.min(...finite);
  const max = Math.max(...finite);
  const pad = min === max ? Math.max(Math.abs(min) * 0.02, 0.5) : (max - min) * 0.18;
  return [min - pad, max + pad];
}

function formatDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(year!, (month ?? 1) - 1, day ?? 1);
  return date
    .toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })
    .replace(",", "")
    .toUpperCase();
}

function formatWeight(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return value.toFixed(1);
}

function formatDelta(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const rounded = Math.round(value * 10) / 10;
  if (rounded === 0) return "0.0";
  const sign = rounded > 0 ? "+" : "−";
  return `${sign}${Math.abs(rounded).toFixed(1)}`;
}

function formatCount(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);
}
