"use client";

import {
  formatAdjustmentLabel,
  formatTrueTdee,
  formatWeeklyRateKg,
  isCheckInSunday,
  localDateISO,
  macrosForCalorieTarget,
  manualMacroTargets,
  MIN_LOGGED_DAYS,
  shouldSurfaceWeeklyCheckIn,
  type MacroTargets,
  type TrueTdee,
  type WeeklyCheckIn,
  type WeeklyCheckInSource,
} from "@ironmacro/db";
import { useEffect, useRef, useState } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { loadWeeklyCheckIn, saveWeeklyCheckIn, type WeeklyCheckInLoad } from "@/lib/weekly-check-in";

interface DraftTargets {
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
}

export function WeeklyCheckIn() {
  const [asOf, setAsOf] = useState<string | null>(null);

  useEffect(() => {
    setAsOf(localDateISO());
  }, []);

  if (asOf == null || !isCheckInSunday(asOf)) return null;
  return <WeeklyCheckInDialog asOf={asOf} />;
}

function WeeklyCheckInDialog({ asOf }: { asOf: string }) {
  const [load, setLoad] = useState<WeeklyCheckInLoad | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void loadWeeklyCheckIn(asOf).then((result) => {
      if (cancelled) return;
      setLoad(result);
      setOpen(shouldSurfaceWeeklyCheckIn(asOf, result.preferences));
    });
    return () => {
      cancelled = true;
    };
  }, [asOf]);

  if (!open || load == null) return null;

  return <WeeklyCheckInCard load={load} onClose={() => setOpen(false)} />;
}

function WeeklyCheckInCard({ load, onClose }: { load: WeeklyCheckInLoad; onClose: () => void }) {
  const checkIn = load.checkIn;
  const [mode, setMode] = useState<"review" | "override">("review");
  const [draft, setDraft] = useState<DraftTargets | null>(null);
  const [gramsTouched, setGramsTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(load.notice);
  const resolved = useRef(false);

  const proposed = checkIn.proposed;
  const draftCalories = Number(draft?.calories);
  const shown = shownTargets(proposed, mode, draft);
  const adjustmentLabel =
    mode === "override" && draft && Number.isFinite(draftCalories)
      ? formatAdjustmentLabel(draftCalories - checkIn.current.calories)
      : checkIn.adjustmentLabel;

  async function commit(source: WeeklyCheckInSource, targets?: MacroTargets) {
    if (resolved.current) return;
    if (!load.signedIn) {
      resolved.current = true;
      onClose();
      return;
    }
    setBusy(true);
    const result = await saveWeeklyCheckIn({
      weekOf: checkIn.weekOf,
      source,
      resolvedAt: new Date().toISOString(),
      trueTdee: checkIn.tdee.trueTdee,
      weeklyRateKg: checkIn.tdee.weeklyRateKg,
      targets,
    });
    setBusy(false);
    if (result.notice && source !== "dismiss") {
      setError(result.notice);
      return;
    }
    resolved.current = true;
    onClose();
  }

  function applyOverride() {
    if (!proposed || !draft) return;
    const calories = Number(draft.calories);
    const protein = Number(draft.protein);
    const parsedProtein = Number.isFinite(protein) ? protein : checkIn.current.protein;
    const targets = gramsTouched
      ? manualMacroTargets({
          calories,
          protein: parsedProtein,
          carbs: Number(draft.carbs),
          fat: Number(draft.fat),
        })
      : macrosForCalorieTarget({ ...checkIn.current, protein: parsedProtein }, calories);
    if (targets.calories <= 0) {
      setError("Enter a calorie target above zero.");
      return;
    }
    void commit("override", targets);
  }

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (next || busy || resolved.current) return;
        void commit("dismiss");
      }}
    >
      <DialogContent
        className="max-w-md overflow-hidden border-zinc-800 bg-black p-0 text-zinc-100 shadow-none"
        data-testid="weekly-check-in"
      >
        <DialogHeader className="border-b border-zinc-800 px-5 py-4">
          <DialogTitle className="font-mono text-[11px] font-medium tracking-[0.16em] text-zinc-500 uppercase">
            Weekly check-in
          </DialogTitle>
          <DialogDescription className="font-mono text-[11px] tracking-[0.14em] text-zinc-400 uppercase">
            {formatCivil(checkIn.asOf)} · goal {formatWeeklyRateKg(checkIn.goalKgPerWeek)} kg
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-6 px-5 py-5">
          <div className="grid grid-cols-2 gap-4">
            <Readout label="True TDEE" value={figureTdee(checkIn.tdee)} unit="kcal" />
            <Readout label="Weekly rate" value={figureRate(checkIn.tdee)} unit="kg" />
          </div>

          {proposed && checkIn.adjustmentLabel ? (
            <div className="flex flex-col gap-3 border-t border-zinc-900 pt-4">
              <p className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Adjustment</p>
              <p className="font-mono text-lg tracking-tight text-zinc-100">{adjustmentLabel}</p>
              <p className="font-mono text-[13px] text-zinc-400">
                {Math.round(checkIn.current.calories)} → {shown.calories} kcal
              </p>
              <div className="grid grid-cols-3 gap-3 font-mono text-[12px] text-zinc-300">
                <MacroLine label="Protein" from={checkIn.current.protein} to={shown.protein} />
                <MacroLine label="Carbs" from={checkIn.current.carbs} to={shown.carbs} />
                <MacroLine label="Fat" from={checkIn.current.fat} to={shown.fat} />
              </div>
            </div>
          ) : (
            <p className="border-t border-zinc-900 pt-4 text-sm text-zinc-400">{gapCopy(checkIn.tdee)}</p>
          )}

          {mode === "override" && draft ? (
            <div className="grid grid-cols-2 gap-3">
              <Field
                label="Calories"
                value={draft.calories}
                onChange={(value) => {
                  if (!draft) return;
                  if (gramsTouched) {
                    setDraft({ ...draft, calories: value });
                    return;
                  }
                  const calories = Number(value);
                  const protein = Number(draft.protein);
                  if (!Number.isFinite(calories)) {
                    setDraft({ ...draft, calories: value });
                    return;
                  }
                  const split = macrosForCalorieTarget(
                    {
                      ...checkIn.current,
                      protein: Number.isFinite(protein) ? protein : checkIn.current.protein,
                    },
                    calories,
                  );
                  setDraft({
                    calories: value,
                    protein: draft.protein,
                    carbs: String(split.carbs),
                    fat: String(split.fat),
                  });
                }}
              />
              <Field
                label="Protein"
                value={draft.protein}
                onChange={(value) => {
                  setGramsTouched(true);
                  setDraft((current) => (current ? { ...current, protein: value } : current));
                }}
              />
              <Field
                label="Carbs"
                value={draft.carbs}
                onChange={(value) => {
                  setGramsTouched(true);
                  setDraft((current) => (current ? { ...current, carbs: value } : current));
                }}
              />
              <Field
                label="Fat"
                value={draft.fat}
                onChange={(value) => {
                  setGramsTouched(true);
                  setDraft((current) => (current ? { ...current, fat: value } : current));
                }}
              />
            </div>
          ) : null}

          {error ? <p className="text-sm text-zinc-400">{error}</p> : null}

          <div className="flex flex-wrap gap-2">
            {proposed && mode === "review" ? (
              <>
                <CardButton disabled={busy || !load.signedIn} onClick={() => void commit("accept", proposed)}>
                  Accept
                </CardButton>
                <CardButton
                  tone="quiet"
                  disabled={busy || !load.signedIn}
                  onClick={() => {
                    setDraft(seed(proposed));
                    setGramsTouched(false);
                    setMode("override");
                  }}
                >
                  Override
                </CardButton>
              </>
            ) : null}
            {proposed && mode === "override" ? (
              <>
                <CardButton disabled={busy} onClick={applyOverride}>
                  Apply
                </CardButton>
                <CardButton tone="quiet" disabled={busy} onClick={() => setMode("review")}>
                  Back
                </CardButton>
              </>
            ) : null}
            {!proposed ? (
              <CardButton disabled={busy} onClick={() => void commit("dismiss")}>
                Dismiss
              </CardButton>
            ) : null}
          </div>
          <p className="font-mono text-[10px] tracking-[0.14em] text-zinc-600 uppercase">
            7-day weight trend · 14-day intake · 7,700 kcal/kg
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Readout({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <p className="flex flex-col gap-2">
      <span className="font-mono text-[10px] tracking-[0.16em] text-zinc-500 uppercase">{label}</span>
      <span className="inline-flex items-baseline gap-1.5">
        <span className="font-mono text-[1.75rem] font-bold tracking-tight text-zinc-100 tabular-nums">{value}</span>
        <span className="text-[10px] font-semibold tracking-[0.08em] text-zinc-500 uppercase">{unit}</span>
      </span>
    </p>
  );
}

function MacroLine({ label, from, to }: { label: string; from: number; to: number }) {
  const same = Math.round(from) === Math.round(to);
  return (
    <p className="flex flex-col gap-1">
      <span className="text-[10px] tracking-[0.14em] text-zinc-500 uppercase">{label}</span>
      <span className="text-zinc-200 tabular-nums">{same ? Math.round(to) : `${Math.round(from)} → ${Math.round(to)}`}</span>
    </p>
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
    <label className="flex flex-col gap-1 border-b border-zinc-800 pb-1">
      <span className="font-mono text-[10px] tracking-[0.14em] text-zinc-500 uppercase">{label}</span>
      <input
        inputMode="decimal"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="bg-transparent font-mono text-lg text-zinc-100 outline-none tabular-nums"
        aria-label={label}
      />
    </label>
  );
}

function CardButton({
  children,
  onClick,
  disabled,
  tone = "solid",
}: {
  children: string;
  onClick: () => void;
  disabled?: boolean;
  tone?: "solid" | "quiet";
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={
        tone === "solid"
          ? "rounded-full bg-zinc-100 px-4 py-2 font-mono text-[11px] tracking-[0.14em] text-black uppercase disabled:opacity-40"
          : "rounded-full border border-zinc-800 px-4 py-2 font-mono text-[11px] tracking-[0.14em] text-zinc-300 uppercase disabled:opacity-40"
      }
    >
      {children}
    </button>
  );
}

function shownTargets(
  proposed: MacroTargets | null,
  mode: "review" | "override",
  draft: DraftTargets | null,
): MacroTargets {
  if (proposed == null) return { calories: 0, protein: 0, carbs: 0, fat: 0 };
  if (mode !== "override" || draft == null) return proposed;
  const calories = Number(draft.calories);
  const protein = Number(draft.protein);
  const carbs = Number(draft.carbs);
  const fat = Number(draft.fat);
  return {
    calories: Number.isFinite(calories) ? calories : proposed.calories,
    protein: Number.isFinite(protein) ? protein : proposed.protein,
    carbs: Number.isFinite(carbs) ? carbs : proposed.carbs,
    fat: Number.isFinite(fat) ? fat : proposed.fat,
  };
}

function seed(proposed: MacroTargets): DraftTargets {
  return {
    calories: String(proposed.calories),
    protein: String(proposed.protein),
    carbs: String(proposed.carbs),
    fat: String(proposed.fat),
  };
}

function figureTdee(tdee: TrueTdee): string {
  return tdee.trueTdee == null ? "—" : formatTrueTdee(tdee.trueTdee);
}

function figureRate(tdee: TrueTdee): string {
  return tdee.weeklyRateKg == null ? "—" : formatWeeklyRateKg(tdee.weeklyRateKg);
}

function gapCopy(tdee: TrueTdee): string {
  const parts: string[] = [];
  if (tdee.weeklyRateKg == null) {
    parts.push("a weigh-in from last week and one this week");
  }
  if (tdee.loggedDays < MIN_LOGGED_DAYS) {
    const missing = MIN_LOGGED_DAYS - tdee.loggedDays;
    parts.push(`${missing} more logged day${missing === 1 ? "" : "s"} in the last 14`);
  }
  if (parts.length === 0) return "The trend is not ready yet.";
  return `Need ${parts.join(" and ")}.`;
}

function formatCivil(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year!, (month ?? 1) - 1, day ?? 1)));
}
