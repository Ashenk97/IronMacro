"use client";

import {
  formatMetricDelta,
  formatMetricValue,
  physiqueMetricViews,
  sparklinePath,
  type BodyMeasurementSample,
  type PhysiqueMetricView,
} from "@ironmacro/db";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Measure } from "@/components/measure";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { loadBodyMeasurements, upsertBodyMeasurement } from "@/lib/body-measurements-db";
import { localDateISO } from "@/lib/nutrition";
import { cn } from "cn";

const SPARK_WIDTH = 72;
const SPARK_HEIGHT = 24;
const SPARK_STROKE = 1.5;

export function PhysiqueMetricsCard({ className }: { className?: string }) {
  const [samples, setSamples] = useState<BodyMeasurementSample[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [bodyweight, setBodyweight] = useState("");
  const [waist, setWaist] = useState("");
  const [chest, setChest] = useState("");
  const [shoulders, setShoulders] = useState("");

  const refresh = useCallback(async () => {
    const result = await loadBodyMeasurements();
    setSamples(result.samples);
    setNotice(result.notice);
    setReady(true);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadBodyMeasurements().then((result) => {
      if (cancelled) return;
      setSamples(result.samples);
      setNotice(result.notice);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const metrics = useMemo(() => {
    const anchor = samples.reduce((latest, sample) => (sample.measuredOn > latest ? sample.measuredOn : latest), "");
    return physiqueMetricViews(samples, 30, anchor || undefined);
  }, [samples]);
  const hasAny = metrics.some((metric) => metric.value != null);

  async function saveCheckIn(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    const result = await upsertBodyMeasurement({
      measuredOn: localDateISO(),
      bodyweight: numberOrNull(bodyweight),
      waist: numberOrNull(waist),
      chest: numberOrNull(chest),
      shoulders: numberOrNull(shoulders),
    });
    setSaving(false);
    if (result.notice) {
      setNotice(result.notice);
      return;
    }
    setBodyweight("");
    setWaist("");
    setChest("");
    setShoulders("");
    await refresh();
  }

  return (
    <Card id="physique" className={cn("h-full justify-between dark:border-zinc-800 dark:bg-black", className)}>
      <CardHeader>
        <p className="text-meta text-muted-foreground">Physique metrics</p>
        <CardTitle>Body composition</CardTitle>
        <CardDescription>
          {!ready
            ? "Loading check-ins…"
            : hasAny
              ? "Latest check-in with 30-day trend sparklines."
              : "Log a check-in to track weight, girths, and deltas."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-8">
        <ul className="grid grid-cols-2 gap-x-6 gap-y-7 sm:grid-cols-3 lg:grid-cols-4">
          {metrics.map((metric) => (
            <li key={metric.key}>
              <MetricCell metric={metric} />
            </li>
          ))}
        </ul>

        <form onSubmit={saveCheckIn} className="grid gap-3 border-t border-zinc-900 pt-6 sm:grid-cols-5">
          <Field label="Weight kg" value={bodyweight} onChange={setBodyweight} />
          <Field label="Waist cm" value={waist} onChange={setWaist} />
          <Field label="Chest cm" value={chest} onChange={setChest} />
          <Field label="Shoulders cm" value={shoulders} onChange={setShoulders} />
          <button
            type="submit"
            disabled={saving}
            className="self-end rounded-lg border border-border px-4 py-2 text-sm disabled:opacity-40"
          >
            {saving ? "Saving…" : "Save today"}
          </button>
        </form>
        {notice ? <p className="text-sm text-muted-foreground">{notice}</p> : null}
      </CardContent>
    </Card>
  );
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-unit text-muted-foreground">{label}</span>
      <input
        inputMode="decimal"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-9 rounded-lg border border-input bg-background px-3"
      />
    </label>
  );
}

function MetricCell({ metric }: { metric: PhysiqueMetricView }) {
  const path = sparklinePath(metric.series, SPARK_WIDTH, SPARK_HEIGHT, SPARK_STROKE);
  const delta = formatMetricDelta(metric.delta, metric.unit);
  const rising = (metric.delta ?? 0) > 0;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <span className="text-unit text-muted-foreground">{metric.label}</span>
        {delta ? (
          <span
            className={cn(
              "rounded border border-zinc-800 px-1.5 py-0.5 font-mono text-[10px] tracking-wide text-muted-foreground tabular-nums",
              rising ? "text-zinc-400" : "text-zinc-500",
            )}
          >
            {delta}
          </span>
        ) : null}
      </div>
      <Measure
        value={metric.value == null ? "—" : formatMetricValue(metric.value)}
        unit={metric.unit}
        size="md"
      />
      <Sparkline path={path} label={`${metric.label} 30-day trend`} />
    </div>
  );
}

function Sparkline({ path, label }: { path: string; label: string }) {
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${SPARK_WIDTH} ${SPARK_HEIGHT}`}
      className="h-6 w-[4.5rem] overflow-visible text-zinc-500"
      fill="none"
    >
      <title>{label}</title>
      {path ? (
        <path
          d={path}
          stroke="currentColor"
          strokeWidth={SPARK_STROKE}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      ) : (
        <path
          d={`M${SPARK_STROKE} ${SPARK_HEIGHT / 2} H${SPARK_WIDTH - SPARK_STROKE}`}
          stroke="currentColor"
          strokeOpacity={0.35}
          strokeWidth={SPARK_STROKE}
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

function numberOrNull(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}
