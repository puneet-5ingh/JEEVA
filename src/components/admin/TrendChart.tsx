"use client";

import { useState } from "react";

export type TrendRow = { label: string; visitors: number; orders: number; revenue: number };
type ChartType = "bar" | "line" | "area";
type Metric = "traffic" | "revenue";

const W = 640;
const H = 180;
const PL = 40;
const PR = 8;
const PT = 10;
const PB = 22;

const SERIES: Record<Metric, { key: keyof TrendRow; name: string; color: string }[]> = {
  traffic: [
    { key: "visitors", name: "Visitors", color: "#A3A3A3" },
    { key: "orders", name: "Orders", color: "#D4AF72" },
  ],
  revenue: [{ key: "revenue", name: "Revenue", color: "#1E7B4F" }],
};

// Signal colours: green = growth, red = a drop that needs attention, amber = the period average.
const UP = "#1E7B4F";
const DOWN = "#C2362B";
const AVG = "#B7791F";

const CHART_TYPES: { id: ChartType; label: string }[] = [
  { id: "bar", label: "Bar" },
  { id: "line", label: "Line" },
  { id: "area", label: "Area" },
];
const METRICS: { id: Metric; label: string }[] = [
  { id: "traffic", label: "Visitors & orders" },
  { id: "revenue", label: "Revenue" },
];

function niceMax(value: number) {
  if (value <= 0) return 1;
  const power = Math.pow(10, Math.floor(Math.log10(value)));
  const n = value / power;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * power;
}

function axisLabel(value: number, metric: Metric) {
  if (metric === "revenue") return value >= 1000 ? `₹${Math.round(value / 1000)}k` : `₹${Math.round(value)}`;
  return Math.round(value).toLocaleString("en-IN");
}

function Segmented<T extends string>({ options, value, onChange, label }: { options: { id: T; label: string }[]; value: T; onChange: (id: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex border border-[#B99A68]/30">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={value === option.id}
          onClick={() => onChange(option.id)}
          className={`px-3 py-1.5 text-[10px] uppercase tracking-[0.14em] transition ${value === option.id ? "bg-[#B99A68]/20 text-[#E7C990]" : "text-[#A7A198] hover:text-[#E7C990]"}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export default function TrendChart({ rows, metrics = ["traffic", "revenue"], defaultMetric = "traffic", caption = "the selected period" }: { rows: TrendRow[]; metrics?: Metric[]; defaultMetric?: Metric; caption?: string }) {
  // Show at most ~14 axis labels so long periods stay readable.
  const labelStep = Math.max(1, Math.ceil(rows.length / 14));
  const [type, setType] = useState<ChartType>("bar");
  const [metric, setMetric] = useState<Metric>(metrics.includes(defaultMetric) ? defaultMetric : metrics[0] ?? "revenue");
  const metricChoices = METRICS.filter((option) => metrics.includes(option.id));
  const series = SERIES[metric];

  const max = niceMax(Math.max(0, ...rows.flatMap((row) => series.map((s) => Number(row[s.key])))));
  const innerW = W - PL - PR;
  const innerH = H - PT - PB;
  const band = rows.length ? innerW / rows.length : innerW;
  const centerX = (i: number) => PL + i * band + band / 2;
  const valueY = (value: number) => PT + innerH - (value / max) * innerH;
  const baseline = PT + innerH;
  const barWidth = Math.max(3, Math.min(18, (band * 0.7) / series.length));

  // Period change: second half against first half, shown as a green or red chip.
  const mainKey = series[series.length - 1]!.key;
  const values = rows.map((row) => Number(row[mainKey]));
  const half = Math.floor(values.length / 2);
  const firstHalf = values.slice(0, half).reduce((a, b) => a + b, 0);
  const secondHalf = values.slice(values.length - half).reduce((a, b) => a + b, 0);
  const change = half > 0 && firstHalf > 0 ? ((secondHalf - firstHalf) / firstHalf) * 100 : null;
  const total = values.reduce((a, b) => a + b, 0);
  const average = values.length ? total / values.length : 0;
  const avgY = valueY(average);
  const gradientId = `trend-fill-${metric}`;

  const linePath = (key: keyof TrendRow) =>
    rows.map((row, i) => `${i === 0 ? "M" : "L"}${centerX(i).toFixed(1)},${valueY(Number(row[key])).toFixed(1)}`).join(" ");
  const areaPath = (key: keyof TrendRow) =>
    `${linePath(key)} L${centerX(rows.length - 1).toFixed(1)},${baseline} L${centerX(0).toFixed(1)},${baseline} Z`;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        {metricChoices.length > 1 && <Segmented label="Metric" options={metricChoices} value={metric} onChange={setMetric} />}
        <Segmented label="Chart type" options={CHART_TYPES} value={type} onChange={setType} />
        <span className="ml-auto flex items-center gap-2 text-[11px] text-[#A7A198]">
          <span className="tabular-nums text-[#F5F0E7]">{metric === "revenue" ? `₹${Math.round(total).toLocaleString("en-IN")}` : `${Math.round(total).toLocaleString("en-IN")} ${series[series.length - 1]!.name.toLowerCase()}`}</span>
          {change !== null && (
            <span title="Second half of the period compared with the first half" className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium tabular-nums ${change >= 0 ? "bg-ok-soft text-ok" : "bg-alert-soft text-alert"}`}>
              {change >= 0 ? "▲" : "▼"} {Math.abs(change).toFixed(change >= 10 || change <= -10 ? 0 : 1)}%
            </span>
          )}
        </span>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${metric === "revenue" ? "Revenue" : "Visitors and orders"} for ${caption}, shown as ${type} chart`}>
        <defs>
          {series.map((s) => (
            <linearGradient key={s.key} id={`${gradientId}-${s.key}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity={0.28} />
              <stop offset="100%" stopColor={s.color} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        {[0, 0.5, 1].map((t) => {
          const y = PT + innerH * (1 - t);
          return (
            <g key={t}>
              <line x1={PL} x2={W - PR} y1={y} y2={y} stroke="#B99A68" strokeOpacity={0.15} strokeDasharray={t === 0 ? undefined : "3 4"} />
              <text x={PL - 6} y={y + 3} textAnchor="end" fontSize="9" fill="#777168">{axisLabel(max * t, metric)}</text>
            </g>
          );
        })}

        {type === "bar" && rows.map((row, i) =>
          series.map((s, si) => {
            const value = Number(row[s.key]);
            const h = (value / max) * innerH;
            const x = centerX(i) - (series.length * barWidth) / 2 + si * barWidth;
            return <rect key={`${row.label}-${s.key}`} x={x} y={baseline - h} width={barWidth - 1} height={Math.max(value ? 2 : 0, h)} rx={1.5} fill={metric === "revenue" && i > 0 && value < Number(rows[i - 1]![s.key]) ? DOWN : metric === "revenue" ? UP : s.color}>
              <title>{`${row.label} · ${s.name}: ${metric === "revenue" ? axisLabel(value, metric) : value}`}</title>
            </rect>;
          })
        )}

        {type === "area" && series.map((s) => (
          <g key={s.key}>
            <path d={areaPath(s.key)} fill={`url(#${gradientId}-${s.key})`} />
            <path d={linePath(s.key)} fill="none" stroke={s.color} strokeWidth={1.8} />
          </g>
        ))}

        {type === "line" && series.map((s) => (
          <g key={s.key}>
            <path d={linePath(s.key)} fill="none" stroke={s.color} strokeWidth={1.8} />
            {rows.map((row, i) => (
              <circle key={`${row.label}-${s.key}`} cx={centerX(i)} cy={valueY(Number(row[s.key]))} r={2.5} fill={metric === "revenue" && i > 0 && Number(row[s.key]) < Number(rows[i - 1]![s.key]) ? DOWN : s.color} stroke="#FFFFFF" strokeWidth={1}>
                <title>{`${row.label} · ${s.name}: ${metric === "revenue" ? axisLabel(Number(row[s.key]), metric) : row[s.key]}`}</title>
              </circle>
            ))}
          </g>
        ))}

        {average > 0 && (
          <g>
            <line x1={PL} x2={W - PR} y1={avgY} y2={avgY} stroke={AVG} strokeWidth={1} strokeDasharray="5 4" />
            <text x={W - PR} y={avgY - 4} textAnchor="end" fontSize="8.5" fill={AVG}>avg {axisLabel(average, metric)}</text>
          </g>
        )}

        {rows.map((row, i) => (i % labelStep !== 0 && !(i === rows.length - 1 && i % labelStep >= Math.max(2, labelStep / 2)) ? null :
          <text key={`x-${row.label}`} x={centerX(i)} y={H - 6} textAnchor="middle" fontSize="8.5" fill="#777168">{row.label.split(" ")[0]}</text>
        ))}
      </svg>

      <div className="flex flex-wrap gap-4 text-[10px] uppercase tracking-[0.16em] text-[#A7A198]">
        {series.map((s) => (
          <span key={s.key} className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: s.color }} />{s.name}</span>
        ))}
        {metric === "revenue" && type !== "area" && <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: DOWN }} />Drop vs previous day</span>}
        <span className="flex items-center gap-2"><span className="h-px w-3 border-t border-dashed" style={{ borderColor: AVG }} />Average</span>
      </div>
    </div>
  );
}
