"use client";

import {
  CUSTOM_EQUIPMENT,
  CUSTOM_MUSCLE_TARGETS,
  customExerciseSummary,
  parseCustomExerciseDraft,
  type CustomExercise,
} from "@ironmacro/db";
import { useEffect, useState } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { deleteCustomExercise, loadCustomExercises, saveCustomExerciseDraft } from "@/lib/custom-exercises";
import { cn } from "cn";

interface ShareDraft {
  muscleId: string;
  percent: string;
}

const EMPTY_SHARES: ShareDraft[] = [
  { muscleId: "upper-chest", percent: "" },
  { muscleId: "front-delts", percent: "" },
];

export function CustomExerciseCreator({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [equipment, setEquipment] = useState<string>("dumbbell");
  const [shares, setShares] = useState<ShareDraft[]>(EMPTY_SHARES);
  const [saved, setSaved] = useState<CustomExercise[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void loadCustomExercises().then((exercises) => {
      if (!cancelled) setSaved(exercises);
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const total = rounded(
    shares.reduce((sum, share) => sum + (Number(share.percent) || 0), 0),
  );

  async function save() {
    const draft = {
      name,
      equipment,
      shares: shares.map((share) => ({ muscleId: share.muscleId, percent: Number(share.percent) })),
    };
    const parsed = parseCustomExerciseDraft(draft);
    if (!parsed.ok) {
      setMessage(parsed.message);
      return;
    }
    setSaving(true);
    setMessage(null);
    const result = await saveCustomExerciseDraft(draft);
    setSaving(false);
    setSaved(result.exercises);
    if (result.message) {
      setMessage(result.message);
      return;
    }
    setName("");
    setShares(EMPTY_SHARES);
    setMessage(null);
  }

  async function remove(id: string) {
    const notice = await deleteCustomExercise(id);
    if (notice) {
      setMessage(notice);
      return;
    }
    setSaved((current) => current.filter((exercise) => exercise.id !== id));
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "self-start rounded-full border border-zinc-800 px-4 py-2 font-mono text-[11px] tracking-[0.14em] text-zinc-400 uppercase hover:text-zinc-200",
          className,
        )}
      >
        Custom exercise
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          data-testid="custom-exercise-creator"
          className="max-h-[85vh] overflow-y-auto border-zinc-800 bg-black text-zinc-100"
        >
          <DialogHeader>
            <DialogTitle>Custom exercise</DialogTitle>
            <DialogDescription className="text-zinc-400">
              Name the movement, pick the equipment, and split the muscle work so it totals 100%. Logged
              sets then paint the heatmap and count toward weekly volume landmarks by those percentages.
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-4 px-4 pb-4"
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <label className="flex flex-col gap-1 text-xs tracking-[0.12em] text-zinc-400 uppercase">
              Name
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Incline squeeze press"
                className="border border-zinc-800 bg-black px-3 py-2 text-base tracking-normal text-zinc-100 normal-case outline-none"
              />
            </label>
            <fieldset className="flex flex-col gap-2">
              <legend className="text-xs tracking-[0.12em] text-zinc-400 uppercase">Equipment</legend>
              <div className="flex flex-wrap gap-2">
                {CUSTOM_EQUIPMENT.map((item) => {
                  const selected = item.id === equipment;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setEquipment(item.id)}
                      className={cn(
                        "rounded-full border px-3 py-1 text-xs",
                        selected ? "border-white text-white" : "border-zinc-800 text-zinc-400",
                      )}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <div className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between">
                <p className="text-xs tracking-[0.12em] text-zinc-400 uppercase">Muscles</p>
                <p className={cn("font-mono text-xs", total === 100 ? "text-white" : "text-zinc-400")}>
                  {formatTotal(total)}%
                </p>
              </div>
              {shares.map((share, index) => (
                <div key={`${share.muscleId}-${index}`} className="flex gap-2">
                  <select
                    aria-label={`Muscle ${index + 1}`}
                    value={share.muscleId}
                    onChange={(event) => updateShare(index, { muscleId: event.target.value })}
                    className="min-w-0 flex-1 border border-zinc-800 bg-black px-2 py-2 text-sm text-zinc-100"
                  >
                    {CUSTOM_MUSCLE_TARGETS.map((muscle) => (
                      <option key={muscle.id} value={muscle.id}>
                        {muscle.label}
                      </option>
                    ))}
                  </select>
                  <input
                    aria-label={`Percent ${index + 1}`}
                    inputMode="decimal"
                    value={share.percent}
                    placeholder={index === 0 ? "70" : "30"}
                    onChange={(event) => updateShare(index, { percent: event.target.value })}
                    className="w-20 border border-zinc-800 bg-black px-2 py-2 text-sm text-zinc-100 outline-none"
                  />
                  <button
                    type="button"
                    aria-label={`Remove muscle ${index + 1}`}
                    onClick={() => setShares((current) => current.filter((_, position) => position !== index))}
                    className="px-2 text-zinc-500"
                  >
                    ×
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => setShares((current) => [...current, { muscleId: "triceps", percent: "" }])}
                className="self-start text-xs tracking-[0.12em] text-zinc-400 uppercase"
              >
                Add muscle
              </button>
            </div>
            {message ? <p className="text-sm text-zinc-300">{message}</p> : null}
            <button
              type="submit"
              disabled={saving}
              className="bg-white py-3 text-sm text-black disabled:opacity-40"
            >
              {saving ? "Saving" : "Save exercise"}
            </button>
          </form>
          {saved.length > 0 ? (
            <ul className="flex flex-col gap-3 border-t border-zinc-800 px-4 py-4">
              {saved.map((exercise) => (
                <li key={exercise.id} className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm text-white">{exercise.name}</p>
                    <p className="text-xs text-zinc-400">{customExerciseSummary(exercise)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void remove(exercise.id)}
                    className="text-xs tracking-[0.12em] text-zinc-500 uppercase"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );

  function updateShare(index: number, patch: Partial<ShareDraft>) {
    setShares((current) => current.map((share, position) => (position === index ? { ...share, ...patch } : share)));
  }
}

function rounded(value: number): number {
  return Math.round(value * 10) / 10;
}

function formatTotal(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}
