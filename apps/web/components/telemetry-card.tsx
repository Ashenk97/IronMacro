"use client";

import { brand } from "@ironmacro/config";
import {
  BACK_FIGURE,
  FRONT_FIGURE,
  TELEMETRY_CARD_HEIGHT,
  TELEMETRY_CARD_WIDTH,
  buildTelemetryCard,
  formatTelemetryNumber,
  regionHeat,
  type MuscleFigure,
  type TelemetryCardModel,
  type TelemetryCardSet,
  type WeeklyMuscleHeat,
} from "@ironmacro/db";
import { useEffect, useRef, useState } from "react";

import { enrichTelemetrySets } from "@/lib/session-telemetry";

const ACCENT = brand.color.accent;
const HAIRLINE = brand.color.hairlineStrong;
const IDLE = "#18181B";

export function TelemetryCard({
  sets,
  badges = [],
}: {
  sets: readonly TelemetryCardSet[];
  badges?: readonly string[];
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const capture = useRef<(() => void) | null>(null);
  const capturing = useRef(false);
  const signature = useRef("");
  const [model, setModel] = useState<TelemetryCardModel>(() => buildTelemetryCard(sets, new Date(), badges));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (capturing.current) return;
    const nextSignature = telemetrySignature(sets, badges);
    if (signature.current === nextSignature) return;
    signature.current = nextSignature;
    setModel(buildTelemetryCard(sets, new Date(), badges));
  }, [sets, badges]);

  useEffect(() => {
    const run = capture.current;
    capture.current = null;
    run?.();
  }, [model]);

  if (model.workingSets === 0) return null;

  async function exportPng() {
    setBusy(true);
    setMessage(null);
    capturing.current = true;
    try {
      const enriched = await enrichTelemetrySets(sets);
      const next = buildTelemetryCard(enriched, new Date(), badges);
      await new Promise<void>((resolve) => {
        capture.current = resolve;
        setModel(next);
      });
      const node = cardRef.current;
      if (!node) throw new Error("The export card is not ready.");
      await document.fonts.ready;
      const { toPng } = await import("html-to-image");
      const dataUrl = await toPng(node, {
        width: TELEMETRY_CARD_WIDTH,
        height: TELEMETRY_CARD_HEIGHT,
        pixelRatio: 1,
        cacheBust: true,
        backgroundColor: "#000000",
        style: { left: "0", top: "0", position: "relative" },
      });
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = `ironmacro-${next.dateLabel.toLowerCase().replace(/\s+/g, "-")}.png`;
      link.click();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not export the card.");
    } finally {
      capturing.current = false;
      signature.current = telemetrySignature(sets, badges);
      setModel(buildTelemetryCard(sets, new Date(), badges));
      setBusy(false);
    }
  }

  return (
    <section className="flex items-center justify-between gap-4 border border-zinc-800 bg-black px-4 py-3">
      <div>
        <p className="font-mono text-[10px] tracking-[0.16em] text-zinc-500 uppercase">Session</p>
        <p className="font-mono text-sm text-zinc-100 tabular-nums">
          {formatTelemetryNumber(model.tonnageKg)} kg · {model.workingSets}{" "}
          {model.workingSets === 1 ? "set" : "sets"}
        </p>
        {message ? <p className="mt-1 text-xs text-zinc-400">{message}</p> : null}
      </div>
      <button
        type="button"
        id="telemetry-export"
        aria-label="Export PNG"
        disabled={busy}
        onClick={() => void exportPng()}
        className="inline-flex size-9 items-center justify-center rounded-full border border-zinc-800 text-zinc-300 hover:text-white disabled:opacity-40"
      >
        <ExportIcon />
      </button>
      <div
        ref={cardRef}
        aria-hidden
        data-testid="telemetry-card"
        style={{
          position: "fixed",
          left: -16000,
          top: 0,
          width: TELEMETRY_CARD_WIDTH,
          height: TELEMETRY_CARD_HEIGHT,
          background: "#000000",
          color: "#FFFFFF",
          fontFamily: "var(--font-jetbrains-mono), ui-monospace, monospace",
          fontVariantNumeric: "tabular-nums",
          overflow: "hidden",
          boxSizing: "border-box",
          padding: 80,
          display: "flex",
          flexDirection: "column",
          gap: 36,
        }}
      >
        <CardPoster model={model} />
      </div>
    </section>
  );
}

function CardPoster({ model }: { model: TelemetryCardModel }) {
  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <span style={{ fontSize: 28, letterSpacing: "0.22em" }}>IRONMACRO</span>
        <span style={{ fontSize: 22, letterSpacing: "0.18em", color: "#A1A1AA" }}>SESSION</span>
      </div>
      <Hairline />
      <span style={{ fontSize: 28, letterSpacing: "0.16em", color: "#A1A1AA" }}>{model.dateLabel}</span>
      <div style={{ display: "flex", gap: 48 }}>
        <FigureStat value={formatTelemetryNumber(model.tonnageKg)} unit="KG TONNAGE" />
        <FigureStat value={formatTelemetryNumber(model.workingSets)} unit="WORKING SETS" />
      </div>
      <Hairline />
      <div style={{ display: "flex", justifyContent: "center", gap: 64, flex: 1 }}>
        <MiniFigure title="Front" figure={FRONT_FIGURE} heat={model.heat} />
        <MiniFigure title="Back" figure={BACK_FIGURE} heat={model.heat} />
      </div>
      <Hairline />
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <span style={{ fontSize: 18, letterSpacing: "0.18em", color: "#A1A1AA" }}>PERSONAL RECORDS</span>
        {model.badges.length > 0 ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            {model.badges.map((badge) => (
              <span
                key={badge}
                style={{
                  border: `1px solid ${ACCENT}`,
                  color: ACCENT,
                  padding: "10px 16px",
                  fontSize: 22,
                  letterSpacing: "0.14em",
                  textTransform: "uppercase",
                }}
              >
                {badge}
              </span>
            ))}
          </div>
        ) : (
          <span style={{ fontSize: 22, color: "#A1A1AA" }}>None this session</span>
        )}
      </div>
    </>
  );
}

function FigureStat({ value, unit }: { value: string; unit: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <span style={{ fontSize: 92, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>{value}</span>
      <span style={{ fontSize: 18, letterSpacing: "0.18em", color: "#A1A1AA" }}>{unit}</span>
    </div>
  );
}

function Hairline() {
  return <div style={{ height: 1, background: HAIRLINE, flexShrink: 0 }} />;
}

function MiniFigure({
  title,
  figure,
  heat,
}: {
  title: string;
  figure: MuscleFigure;
  heat: WeeklyMuscleHeat;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
      <span style={{ fontSize: 16, letterSpacing: "0.18em", color: "#A1A1AA" }}>{title.toUpperCase()}</span>
      <svg viewBox={figure.viewBox} width={240} height={480} role="presentation">
        <path d={figure.outline} fill="#000000" stroke={HAIRLINE} strokeWidth={2} />
        {figure.regions.map((region) => {
          const tracked = regionHeat(heat, region.id);
          const fill = tracked && tracked.volume > 0 ? tracked.fill : IDLE;
          return region.paths.map((d, index) => (
            <path key={`${region.id}-${index}`} d={d} fill={fill} stroke={HAIRLINE} strokeWidth={1.2} />
          ));
        })}
      </svg>
    </div>
  );
}

function telemetrySignature(sets: readonly TelemetryCardSet[], badges: readonly string[]): string {
  const rows = sets
    .map((set) => `${set.exerciseId ?? ""}:${set.weightKg}:${set.reps}:${set.setKind}:${set.prBadge ?? ""}`)
    .join(";");
  return `${badges.join("|")}::${rows}`;
}

function ExportIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="2.5" y="2.5" width="11" height="11" stroke="currentColor" strokeWidth="1" />
      <path d="M8 4.5 V9.5" stroke="currentColor" strokeWidth="1" />
      <path d="M6 7.5 L8 9.5 L10 7.5" stroke="currentColor" strokeWidth="1" />
    </svg>
  );
}
