"use client";

import {
  consistencyCellPaint,
  consistencyGridSize,
  consistencyMonthLabels,
  CONSISTENCY_WEEKDAY_LABELS,
  type AdherenceScore,
  type ConsistencyDay,
  useSandbox,
} from "@ironmacro/db";
import { useEffect, useMemo, useState } from "react";

import { loadConsistencyMatrix, type ConsistencyMatrixResult } from "@/lib/consistency-matrix";
import { formatAmount } from "@/lib/nutrition";
import { cn } from "cn";

const SCORES: AdherenceScore[] = [0, 1, 2, 3, 4];

export function ConsistencyMatrix() {
  const sandbox = useSandbox((state) => state.isSandboxMode);
  const [data, setData] = useState<ConsistencyMatrixResult | null>(null);
  const [tip, setTip] = useState<{ day: ConsistencyDay; left: number; top: number; below: boolean } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadConsistencyMatrix().then((result) => {
      if (!cancelled) setData(result);
    });
    return () => {
      cancelled = true;
    };
  }, [sandbox]);

  useEffect(() => {
    if (!tip) return;
    const clear = () => setTip(null);
    window.addEventListener("scroll", clear, true);
    window.addEventListener("resize", clear);
    return () => {
      window.removeEventListener("scroll", clear, true);
      window.removeEventListener("resize", clear);
    };
  }, [tip]);

  if (!data) {
    return <p className="text-sm text-muted-foreground">Loading consistency…</p>;
  }

  return (
    <div className="flex min-w-0 flex-col gap-4" onPointerLeave={() => setTip(null)}>
      <MatrixHeader data={data} />
      <div className="overflow-x-auto">
        <MatrixGrid data={data} onHover={setTip} />
      </div>
      <ScoreLegend />
      {data.notice ? <p className="text-sm text-muted-foreground">{data.notice}</p> : null}
      {tip ? <MatrixTooltip tip={tip} /> : null}
    </div>
  );
}

function MatrixHeader({ data }: { data: ConsistencyMatrixResult }) {
  const protocolDays = data.days.filter((day) => day.score === 4).length;
  return (
    <p className="font-mono text-[10px] tracking-[0.14em] text-zinc-500 uppercase tabular-nums">
      {data.signedIn ? `${protocolDays} protocol days · 52 weeks` : "52 weeks · not scored"}
    </p>
  );
}

function MatrixGrid({
  data,
  onHover,
}: {
  data: ConsistencyMatrixResult;
  onHover: (tip: { day: ConsistencyDay; left: number; top: number; below: boolean } | null) => void;
}) {
  const size = consistencyGridSize();
  const pad = 1;
  const labels = useMemo(() => consistencyMonthLabels(data.columns), [data.columns]);
  const byDate = useMemo(() => new Map(data.days.map((day) => [day.date, day])), [data.days]);

  return (
    <div className="flex w-max items-start gap-2">
      <div className="flex w-7 shrink-0 flex-col pt-[21px]" style={{ gap: size.gap }} aria-hidden>
        {CONSISTENCY_WEEKDAY_LABELS.map((label, index) => (
          <span
            key={`${label}-${index}`}
            className="flex items-center font-mono text-[9px] leading-none tracking-wide text-zinc-600 uppercase"
            style={{ height: size.cell }}
          >
            {label}
          </span>
        ))}
      </div>
      <div>
        <div className="relative mb-1 h-4" style={{ width: size.width + 28 }}>
          {labels.map((label, index) =>
            label ? (
              <span
                key={`${label}-${index}`}
                className="absolute font-mono text-[10px] tracking-wide text-zinc-500 uppercase"
                style={{ left: pad + index * size.step }}
              >
                {label}
              </span>
            ) : null,
          )}
        </div>
        <svg
          width={size.width + pad * 2}
          height={size.height + pad * 2}
          role="img"
          aria-label="52-week consistency matrix"
          className="block"
        >
          {data.columns.map((column, columnIndex) =>
            column.map((date, row) => {
              const day = byDate.get(date);
              if (!day) return null;
              const paint = consistencyCellPaint(day.score);
              return (
                <rect
                  key={date}
                  x={pad + columnIndex * size.step}
                  y={pad + row * size.step}
                  width={size.cell}
                  height={size.cell}
                  rx={size.rx}
                  fill={paint.fill}
                  stroke={paint.stroke}
                  strokeWidth={paint.strokeWidth}
                  data-date={date}
                  data-score={day.score}
                  aria-label={`${date}, score ${day.score} of 4`}
                  className="cursor-crosshair"
                  onPointerEnter={(event) => {
                    const bounds = event.currentTarget.getBoundingClientRect();
                    const left = Math.min(
                      window.innerWidth - 132,
                      Math.max(132, bounds.left + bounds.width / 2),
                    );
                    onHover({
                      day,
                      left,
                      top: bounds.top,
                      below: bounds.top < 168,
                    });
                  }}
                />
              );
            }),
          )}
        </svg>
      </div>
    </div>
  );
}

function ScoreLegend() {
  const size = consistencyGridSize();
  return (
    <div className="flex items-center justify-end gap-1.5">
      <span className="font-mono text-[10px] tracking-[0.14em] text-zinc-500 uppercase">Miss</span>
      {SCORES.map((score) => {
        const paint = consistencyCellPaint(score);
        return (
          <svg key={score} width={size.cell + 2} height={size.cell + 2} aria-hidden className="block">
            <rect
              x={1}
              y={1}
              width={size.cell}
              height={size.cell}
              rx={size.rx}
              fill={paint.fill}
              stroke={paint.stroke}
              strokeWidth={paint.strokeWidth}
            />
          </svg>
        );
      })}
      <span className="font-mono text-[10px] tracking-[0.14em] text-zinc-500 uppercase">100% protocol</span>
    </div>
  );
}

function MatrixTooltip({
  tip,
}: {
  tip: { day: ConsistencyDay; left: number; top: number; below: boolean };
}) {
  const { day } = tip;
  return (
    <div
      role="tooltip"
      className={cn(
        "pointer-events-none fixed z-50 w-max -translate-x-1/2 rounded-lg border border-zinc-800 bg-zinc-950/90 px-3 py-2 font-mono text-[11px] leading-relaxed text-zinc-100 tabular-nums backdrop-blur-md",
        tip.below ? "translate-y-2" : "-translate-y-full",
      )}
      style={{ left: tip.left, top: tip.below ? tip.top + 16 : tip.top - 8 }}
    >
      <p>{formatExactDate(day.date)}</p>
      <p className={day.score === 4 ? "text-accent" : "text-zinc-500"}>
        {day.score === 4 ? "100% Protocol Day" : `${day.score} / 4`}
      </p>
      <p>
        <span className="text-zinc-500">tonnage </span>
        {formatAmount(day.tonnageKg)} kg
      </p>
      <p>
        <span className="text-zinc-500">kcal </span>
        {formatAmount(day.calories)} / {formatAmount(day.calorieTarget)}
      </p>
      <p>
        <span className="text-zinc-500">protein </span>
        {formatAmount(day.protein)} / {formatAmount(day.proteinTarget)} g
      </p>
      <p>
        <span className="text-zinc-500">carbs </span>
        {formatAmount(day.carbs)} g
      </p>
      <p>
        <span className="text-zinc-500">fat </span>
        {formatAmount(day.fat)} g
      </p>
    </div>
  );
}

function formatExactDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day) return isoDate;
  return new Intl.DateTimeFormat("en", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(year, month - 1, day));
}
