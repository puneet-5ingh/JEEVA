import React from "react";

// Dependency-free SVG charts for the seller dashboard. Values come from the server; nothing is generated here.
const PALETTE = ["#0A0A0A", "#5C5C5C", "#8A8A8A", "#B5B5B5", "#333333", "#D9D9D9"];

/** Status-aware colour: green for done, amber for waiting, red for problems, greys for everything else. */
export function signalColor(name: string, index: number): string {
  const n = name.toLowerCase();
  if (/cancel|fail|return|refund|reject|exception|rto|dispute|lost/.test(n)) return "#C2362B";
  if (/^confirmed|accepted/.test(n)) return "#1E7B4F";
  if (/pending|hold|await|unpaid|review|confirm|draft/.test(n)) return "#B7791F";
  if (/deliver|paid|complete|success|fulfil|approved|active|live/.test(n)) return "#1E7B4F";
  return PALETTE[index % PALETTE.length]!;
}

export type LineSeries = { name: string; color: string; values: number[]; dashed?: boolean };

export function LineChart({ id, title, labels, series, format }: { id: string; title: string; labels: string[]; series: LineSeries[]; format: (value: number) => string }) {
  const W = 640;
  const H = 200;
  const P = 22;
  const n = labels.length;
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const x = (i: number) => (n <= 1 ? W / 2 : P + (i * (W - 2 * P)) / (n - 1));
  const y = (v: number) => H - P - (v / max) * (H - 2 * P);
  const linePath = (values: number[]) => values.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const primary = series[0];
  const areaPath = primary && n > 1 ? `${linePath(primary.values)} L${x(n - 1).toFixed(1)},${H - P} L${x(0).toFixed(1)},${H - P} Z` : "";
  const tickIdx = n > 2 ? [0, Math.floor((n - 1) / 2), n - 1] : n === 2 ? [0, 1] : [0];
  const anchor = (i: number) => (i === 0 ? "start" : i === n - 1 ? "end" : "middle");
  const showDots = n <= 45;

  return (
    <div>
      <div className="flex flex-wrap gap-4 text-[11px] text-[#5C5C5C]">
        {series.map((s) => (
          <span key={s.name} className="inline-flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-0.5 w-5" style={{ background: s.color }} />
            {s.name}
          </span>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} className="mt-3 h-52 w-full overflow-visible">
        <defs>
          <linearGradient id={`${id}-fill`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={primary?.color ?? "#0A0A0A"} stopOpacity="0.22" />
            <stop offset="100%" stopColor={primary?.color ?? "#0A0A0A"} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3].map((g) => {
          const gy = P + (g * (H - 2 * P)) / 3;
          return <line key={g} x1={P} x2={W - P} y1={gy} y2={gy} stroke="#E5E5E5" strokeDasharray={g === 3 ? undefined : "3 4"} />;
        })}
        {areaPath && <path d={areaPath} fill={`url(#${id}-fill)`} />}
        {series.map((s) => (
          <g key={s.name}>
            <path d={linePath(s.values)} fill="none" stroke={s.color} strokeWidth={2} strokeDasharray={s.dashed ? "6 5" : undefined} strokeLinejoin="round" strokeLinecap="round" />
            {showDots && s.values.map((v, i) => (
              <circle key={i} cx={x(i)} cy={y(v)} r={2.5} fill={s.color} stroke="#FFFFFF" strokeWidth={1}>
                <title>{`${labels[i] ?? ""} · ${s.name}: ${format(v)}`}</title>
              </circle>
            ))}
          </g>
        ))}
        {tickIdx.map((i) => (
          <text key={i} x={x(i)} y={H - 4} textAnchor={anchor(i)} fill="#8A8A8A" fontSize="11">{labels[i] ?? ""}</text>
        ))}
      </svg>
    </div>
  );
}

export function Donut({ title, center, rows, format }: { title: string; center: string; rows: { name: string; value: number }[]; format: (value: number) => string }) {
  const total = rows.reduce((sum, r) => sum + r.value, 0);
  const R = 52;
  const C = 2 * Math.PI * R;
  const lengths = rows.map((row) => (total ? (row.value / total) * C : 0));
  const offsets = lengths.map((_, i) => lengths.slice(0, i).reduce((sum, len) => sum + len, 0));
  return (
    <div className="flex flex-wrap items-center gap-6">
      <svg viewBox="0 0 140 140" role="img" aria-label={title} className="h-36 w-36 shrink-0">
        <g transform="rotate(-90 70 70)">
          <circle cx="70" cy="70" r={R} fill="none" stroke="#F0F0F0" strokeWidth={18} />
          {rows.map((row, i) => {
            const len = lengths[i] ?? 0;
            return (
              <circle key={row.name} cx="70" cy="70" r={R} fill="none" stroke={signalColor(row.name, i)} strokeWidth={18} strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-(offsets[i] ?? 0)}>
                <title>{`${row.name}: ${format(row.value)}`}</title>
              </circle>
            );
          })}
        </g>
        <text x="70" y="75" textAnchor="middle" fill="#0A0A0A" fontSize="16" fontWeight="600">{center}</text>
      </svg>
      <ul className="min-w-0 flex-1 space-y-2 text-xs">
        {rows.map((row, i) => (
          <li key={row.name} className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2 text-[#0A0A0A]">
              <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: signalColor(row.name, i) }} />
              <span className="truncate">{row.name}</span>
            </span>
            <span className="tabular-nums text-[#5C5C5C]">{total ? Math.round((row.value / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
