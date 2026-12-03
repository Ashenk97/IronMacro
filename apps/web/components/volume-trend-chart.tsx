"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { formatAmount } from "@/lib/nutrition";
import type { ChartPoint } from "@/lib/weekly-volume";

export function VolumeTrendChart({
  points,
  className = "h-80 w-full min-w-0 text-foreground",
}: {
  points: readonly ChartPoint[];
  className?: string;
}) {
  return (
    <div className={className}>
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 640, height: 320 }}>
        <LineChart data={[...points]} margin={{ top: 12, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
            tickLine={false}
            axisLine={false}
            interval={1}
          />
          <YAxis
            tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
            tickLine={false}
            axisLine={false}
            width={56}
            tickFormatter={(value: number) => formatAmount(value)}
          />
          <Tooltip
            formatter={(value, name) => [`${formatAmount(Number(value ?? 0))} kg`, name]}
            labelFormatter={(label) => `Week of ${label}`}
            contentStyle={{
              background: "var(--card)",
              border: "1px solid var(--border)",
              borderRadius: "0.75rem",
              color: "var(--foreground)",
            }}
          />
          <Line
            type="monotone"
            dataKey="volume"
            name="Weekly volume"
            stroke="var(--foreground)"
            strokeWidth={2}
            isAnimationActive
            animationDuration={700}
            dot={{ r: 3, stroke: "var(--foreground)", fill: "var(--background)" }}
            activeDot={{ r: 5 }}
          />
          <Line
            type="monotone"
            dataKey="average"
            name="4-week average"
            stroke="var(--muted-foreground)"
            strokeWidth={2}
            strokeDasharray="5 4"
            dot={false}
            connectNulls={false}
          />
        </LineChart>
      </ResponsiveContainer>
      <table className="sr-only">
        <caption>Weekly training volume in kilograms, with a 4-week rolling average</caption>
        <thead>
          <tr>
            <th>Week</th>
            <th>Volume</th>
            <th>4-week average</th>
          </tr>
        </thead>
        <tbody>
          {points.map((point) => (
            <tr key={point.weekStart}>
              <td>{point.label}</td>
              <td>{formatAmount(point.volume)} kg</td>
              <td>{point.average == null ? "Not enough weeks" : `${formatAmount(point.average)} kg`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
