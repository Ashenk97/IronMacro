"use client";

import { useState } from "react";

import { Measure, MeasureRow } from "@/components/measure";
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
              <TableCell aria-label={amountAria(columns.batch)}>
                <div className="flex min-w-40 flex-col gap-2">
                  <label className="flex items-baseline gap-1.5">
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
                      className="no-print text-figure-md h-9 w-24 rounded-md border border-input bg-background px-2 text-right"
                    />
                    <span className="no-print text-unit text-muted-foreground">{columns.batch.unit}</span>
                    <span className="hidden print:inline">
                      <Measure value={formatAmount(columns.batch.amount)} unit={columns.batch.unit} size="md" />
                    </span>
                  </label>
                  <MacroMeasures spec={columns.batch} />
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
    <TableCell aria-label={labelled ? amountAria(spec) : undefined}>
      <div className="flex min-w-36 flex-col gap-2">
        <Measure value={formatAmount(spec.amount)} unit={spec.unit} size="md" />
        <MacroMeasures spec={spec} />
      </div>
    </TableCell>
  );
}

function MacroMeasures({ spec }: { spec: NutrientSpec }) {
  if (spec.calories == null || spec.protein == null || spec.carbs == null || spec.fat == null) {
    return <p className="text-unit text-muted-foreground">Macros unavailable</p>;
  }
  return (
    <MeasureRow
      size="sm"
      items={[
        { value: formatAmount(spec.calories), unit: "kcal" },
        { value: formatAmount(spec.protein), unit: "g protein" },
        { value: formatAmount(spec.carbs), unit: "g carbs" },
        { value: formatAmount(spec.fat), unit: "g fat" },
      ]}
    />
  );
}

function amountAria(spec: Pick<NutrientSpec, "amount" | "unit">): string {
  return `${formatAmount(spec.amount)} ${spec.unit}`;
}
