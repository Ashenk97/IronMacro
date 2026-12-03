"use client";

import { BAR_OPTIONS, formatKg, loadBarbell, type SleevePlate } from "@ironmacro/db";

import { PressScale } from "@/components/press-scale";
import { useState } from "react";

export function BarbellLoader() {
  const [target, setTarget] = useState("100");
  const [barKg, setBarKg] = useState<number>(20);
  const parsed = target.trim() === "" ? null : Number(target);
  const load = parsed == null || Number.isNaN(parsed) ? null : loadBarbell(parsed, barKg);
  const message = load?.message ?? "Enter a target weight.";

  return (
    <div className="flex flex-col gap-6">
      <form className="flex flex-col gap-4 sm:flex-row sm:items-end" onSubmit={(event) => event.preventDefault()}>
        <label id="barbell-target" className="flex flex-col gap-1 text-sm">
          Target weight
          <span className="flex items-center gap-2">
            <input
              aria-label="Target weight in kilograms"
              inputMode="decimal"
              min={0}
              step={1.25}
              value={target}
              onChange={(event) => setTarget(event.target.value)}
              className="w-32 rounded-lg border border-border bg-background px-3 py-2 text-base tabular-nums"
            />
            <span className="text-muted-foreground">kg</span>
          </span>
        </label>
        <fieldset id="barbell-bar" className="flex flex-wrap gap-2">
          <legend className="mb-1 text-sm">Bar</legend>
          {BAR_OPTIONS.map((option) => (
            <label
              key={option.kg}
              className={`cursor-pointer rounded-full border px-3 py-1 text-sm ${barKg === option.kg ? "border-foreground bg-foreground text-background" : "border-border"}`}
            >
              <input
                type="radio"
                name="bar-weight"
                className="sr-only"
                checked={barKg === option.kg}
                onChange={() => setBarKg(option.kg)}
              />
              {option.kg} kg {option.name}
            </label>
          ))}
        </fieldset>
      </form>

      <PressScale>
      <section id="barbell-sleeve" className="rounded-xl border border-border p-4">
        <h2 className="text-section-title">Sleeve</h2>
        <p className="mt-1 text-sm text-muted-foreground">{message}</p>
        <div className="mt-4 overflow-x-auto">
          <BarbellSleeve plates={load?.perSide ?? []} />
        </div>
        {load && load.perSide.length > 0 ? (
          <ol className="mt-4 flex flex-col gap-1 text-sm">
            {load.perSide.map((plate) => (
              <li key={plate.order}>
                <PressScale>
                {plate.order}. {formatKg(plate.kg)} kg
                {plate.order === 1 ? " — against the collar" : ""}
                </PressScale>
              </li>
            ))}
          </ol>
        ) : null}
        {load && load.targetKg != null && load.barKg != null && load.targetKg >= load.barKg ? (
          <p className="mt-3 text-sm tabular-nums" data-numeric>
            Loaded weight {formatKg(load.loadedKg)} kg
            {load.remainderKg > 0 ? ` · ${formatKg(load.remainderKg)} kg left over` : ""}
          </p>
        ) : null}
      </section>
      </PressScale>
    </div>
  );
}

export function BarbellSleeve({ plates }: { plates: readonly SleevePlate[] }) {
  const gap = 4;
  const sizes = plates.map((plate) => ({
    height: 48 + plate.diameter * 1.55,
    width: 12 + plate.thickness * 4,
  }));
  const sideWidth = sizes.reduce((sum, size) => sum + size.width + gap, plates.length === 0 ? 32 : 0);
  const collar = 16;
  const shaft = 210;
  const pad = 16;
  const width = pad * 2 + sideWidth * 2 + collar * 2 + shaft;
  const height = 250;
  const center = height / 2;
  const collarLeft = pad + sideWidth;
  const shaftStart = collarLeft + collar;
  const shaftEnd = shaftStart + shaft;
  const collarRight = shaftEnd + collar;

  const left = sizes.reduce<Array<(typeof sizes)[number] & { x: number; plate: (typeof plates)[number] }>>(
    (acc, size, index) => {
      const previous = acc.at(-1)?.x ?? collarLeft;
      const x = previous - size.width - gap;
      acc.push({ ...size, x, plate: plates[index]! });
      return acc;
    },
    [],
  );
  const right = sizes.reduce<Array<(typeof sizes)[number] & { x: number; plate: (typeof plates)[number] }>>(
    (acc, size, index) => {
      const previousEnd = acc.at(-1) ? acc.at(-1)!.x + acc.at(-1)!.width : collarRight;
      const x = previousEnd + gap;
      acc.push({ ...size, x, plate: plates[index]! });
      return acc;
    },
    [],
  );
  const sleeveStart = left.at(-1)?.x ?? collarLeft - 28;
  const sleeveEnd = right.at(-1) ? right.at(-1)!.x + right.at(-1)!.width : collarRight + 28;
  const label = plates.length
    ? `Each side, from the collar outward: ${plates.map((plate) => `${formatKg(plate.kg)} kg`).join(", ")}.`
    : "Empty sleeve.";

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${width} ${height}`}
      className="h-56 min-w-full"
      style={{ minWidth: width }}
    >
      <title>{label}</title>
      {[...left, ...right].map((plate) => (
        <g key={`${plate.x}-${plate.plate.order}`}>
          <rect
            x={plate.x}
            y={center - plate.height / 2}
            width={plate.width}
            height={plate.height}
            rx={4}
            fill={plate.plate.color}
            stroke={plate.plate.ink}
            strokeOpacity={0.35}
          />
          {plate.width >= 26 ? (
            <text
              x={plate.x + plate.width / 2}
              y={center - 18}
              textAnchor="middle"
              fill={plate.plate.ink}
              fontSize={12}
              fontWeight={600}
            >
              {formatKg(plate.plate.kg)}
            </text>
          ) : null}
        </g>
      ))}
      <rect x={sleeveStart} y={center - 5} width={sleeveEnd - sleeveStart} height={10} rx={2} fill="#78716c" />
      <rect x={shaftStart} y={center - 12} width={shaft} height={24} rx={3} fill="#44403c" />
      <g stroke="#a8a29e" strokeWidth={1}>
        {Array.from({ length: 14 }, (_, index) => {
          const x = shaftStart + 12 + index * 13;
          return <line key={x} x1={x} y1={center - 8} x2={x - 6} y2={center + 8} />;
        })}
      </g>
      <rect x={collarLeft} y={center - 20} width={collar} height={40} rx={2} fill="#292524" />
      <rect x={shaftEnd} y={center - 20} width={collar} height={40} rx={2} fill="#292524" />
    </svg>
  );
}
