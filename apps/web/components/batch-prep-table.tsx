"use client";

import { useState } from "react";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  amountFromBatchTotal,
  batchColumns,
  type BatchScale,
  type NutrientSpec,
  type ServingRatio,
} from "@/lib/batch-scale";
import { formatAmount } from "@/lib/nutrition";

interface BatchPrepTableProps {
  scaled: BatchScale;
  lines: readonly ServingRatio[];
  onServingAmount: (foodId: number, amount: number) => void;
}

export function BatchPrepTable({ scaled, lines, onServingAmount }: BatchPrepTableProps) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const linesById = new Map(lines.map((line) => [line.food.id, line]));

  return (
    <Table className="min-w-[760px]">
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="sticky left-0 z-20 bg-card">Ingredient</TableHead>
          <TableHead>Single Serving Specs</TableHead>
          <TableHead>Total Batch Specs</TableHead>
          <TableHead>Per Jar Equivalent</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {scaled.items.map((item) => {
          const columns = batchColumns(item, scaled.jars);
          const line = linesById.get(item.foodId);
          return (
            <TableRow key={item.foodId}>
              <TableCell className="sticky left-0 z-10 bg-card font-medium">
                {item.name}
                {item.brand ? <span className="font-normal text-muted-foreground"> · {item.brand}</span> : null}
              </TableCell>
              <SpecCell spec={columns.serving} />
              <TableCell aria-label={amountLabel(columns.batch)}>
                <div className="flex min-w-40 flex-col gap-1">
                  <label className="flex items-center gap-2">
                    <input
                      value={editingId === item.foodId ? draft : String(columns.batch.amount)}
                      inputMode="decimal"
                      aria-label={`${item.name} total batch`}
                      onFocus={() => {
                        setEditingId(item.foodId);
                        setDraft(String(columns.batch.amount));
                      }}
                      onBlur={() => setEditingId(null)}
                      onChange={(event) => {
                        const value = event.target.value;
                        setDraft(value);
                        if (!line) return;
                        const total = Number(value);
                        if (!Number.isFinite(total)) return;
                        const amount = amountFromBatchTotal(line, total, scaled.jars);
                        if (amount == null) return;
                        onServingAmount(item.foodId, amount);
                      }}
                      className="no-print h-8 w-24 rounded-md border border-input bg-background px-2 text-right"
                    />
                    <span className="no-print text-muted-foreground">{columns.batch.unit}</span>
                    <span className="hidden font-medium print:inline">{amountLabel(columns.batch)}</span>
                  </label>
                  <p className="text-xs text-muted-foreground">{macroText(columns.batch)}</p>
                </div>
              </TableCell>
              <SpecCell spec={columns.perJar} labelled />
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

function SpecCell({ spec, labelled = false }: { spec: NutrientSpec; labelled?: boolean }) {
  return (
    <TableCell aria-label={labelled ? amountLabel(spec) : undefined}>
      <div className="flex min-w-36 flex-col gap-1">
        <p className="font-medium">{amountLabel(spec)}</p>
        <p className="text-xs text-muted-foreground">{macroText(spec)}</p>
      </div>
    </TableCell>
  );
}

function amountLabel(spec: Pick<NutrientSpec, "amount" | "unit">): string {
  return `${formatAmount(spec.amount)} ${spec.unit}`;
}

function macroText(spec: NutrientSpec): string {
  if (spec.calories == null || spec.protein == null || spec.carbs == null || spec.fat == null) {
    return "Macros unavailable";
  }
  return `${formatAmount(spec.calories)} kcal · ${formatAmount(spec.protein)} g protein · ${formatAmount(spec.carbs)} g carbs · ${formatAmount(spec.fat)} g fat`;
}
