/**
 * Petits graphiques SVG rendus côté serveur (pas de librairie, pas de JS) :
 * barres (séances par semaine) et ligne (charges, reps, temps). Couleurs = accent
 * du profil, axes discrets.
 */

const W = 320;
const PAD = { l: 30, r: 8, t: 10, b: 20 };

function ticks(min: number, max: number, count = 3): number[] {
  if (max <= min) return [min];
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}

export function BarsChart({
  bars,
  goal,
  height = 120,
  label,
}: {
  bars: { label: string; value: number; current?: boolean }[];
  goal?: number;
  height?: number;
  label: string;
}) {
  const max = Math.max(goal ?? 0, ...bars.map((b) => b.value), 1);
  const iw = W - PAD.l - PAD.r;
  const ih = height - PAD.t - PAD.b;
  const slot = iw / Math.max(bars.length, 1);
  const bw = Math.min(16, slot * 0.6);
  const y = (v: number) => PAD.t + ih - (v / max) * ih;
  const every = Math.ceil(bars.length / 8);
  return (
    <svg viewBox={`0 0 ${W} ${height}`} className="w-full" role="img" aria-label={label}>
      {ticks(0, max, Math.min(max, 3)).map((t) => (
        <g key={t}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth="1" />
          <text x={PAD.l - 6} y={y(t) + 3} textAnchor="end" fontSize="9" fill="var(--muted)">{t}</text>
        </g>
      ))}
      {bars.map((b, i) => {
        const x = PAD.l + slot * i + (slot - bw) / 2;
        const h = Math.max(0, y(0) - y(b.value));
        return (
          <g key={i}>
            {b.value > 0 && (
              <rect x={x} y={y(b.value)} width={bw} height={h} rx="3" fill="var(--accent)" opacity={b.current ? 0.55 : 1}>
                <title>{`${b.label} : ${b.value}`}</title>
              </rect>
            )}
            {i % every === 0 && (
              <text x={x + bw / 2} y={height - 6} textAnchor="middle" fontSize="9" fill="var(--muted)">{b.label}</text>
            )}
          </g>
        );
      })}
      {goal ? (
        <line x1={PAD.l} x2={W - PAD.r} y1={y(goal)} y2={y(goal)} stroke="#fff" strokeOpacity="0.55" strokeDasharray="4 4" />
      ) : null}
    </svg>
  );
}

export type LinePoint = { label: string; value: number; star?: boolean; title?: string };

export function LineChart({
  points,
  ghost,
  height = 150,
  invert = false,
  format = (v: number) => String(v),
  label,
}: {
  points: LinePoint[];
  /** Seconde série en pointillés (ex. 1RM estimé), mêmes abscisses. */
  ghost?: number[];
  height?: number;
  /** Plus bas = mieux (temps) : l'axe est retourné pour que la progression monte. */
  invert?: boolean;
  format?: (v: number) => string;
  label: string;
}) {
  const all = [...points.map((p) => p.value), ...(ghost ?? [])];
  let min = Math.min(...all);
  let max = Math.max(...all);
  const span = max - min || Math.max(1, max * 0.1);
  min -= span * 0.15;
  max += span * 0.15;
  if (min < 0 && Math.min(...all) >= 0) min = 0;
  const iw = W - PAD.l - PAD.r;
  const ih = height - PAD.t - PAD.b;
  const x = (i: number) => PAD.l + (points.length === 1 ? iw / 2 : (iw * i) / (points.length - 1));
  const y = (v: number) => {
    const r = (v - min) / (max - min);
    return PAD.t + (invert ? r : 1 - r) * ih;
  };
  const path = (vals: number[]) => vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const every = Math.ceil(points.length / 5);
  return (
    <svg viewBox={`0 0 ${W} ${height}`} className="w-full" role="img" aria-label={label}>
      {ticks(min, max).map((t) => (
        <g key={t}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth="1" />
          <text x={PAD.l - 6} y={y(t) + 3} textAnchor="end" fontSize="9" fill="var(--muted)">{format(t)}</text>
        </g>
      ))}
      {ghost && ghost.length === points.length && (
        <path d={path(ghost)} fill="none" stroke="var(--muted)" strokeWidth="1.5" strokeDasharray="4 4" />
      )}
      <path d={path(points.map((p) => p.value))} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p, i) => (
        <g key={i}>
          {p.star ? (
            <path
              transform={`translate(${x(i)},${y(p.value)})`}
              d="M0,-7 L2,-2.2 L6.7,-2.2 L2.9,0.8 L4.3,5.6 L0,2.8 L-4.3,5.6 L-2.9,0.8 L-6.7,-2.2 L-2,-2.2 Z"
              fill="var(--accent)"
              stroke="var(--bg)"
              strokeWidth="1"
            >
              <title>{p.title ?? format(p.value)}</title>
            </path>
          ) : (
            <circle cx={x(i)} cy={y(p.value)} r="3.5" fill="var(--accent)" stroke="var(--bg)" strokeWidth="1.5">
              <title>{p.title ?? format(p.value)}</title>
            </circle>
          )}
          {(i % every === 0 || i === points.length - 1) && (i === points.length - 1 || points.length - 1 - i >= every / 2) && (
            <text
              x={x(i)}
              y={height - 6}
              textAnchor={points.length > 1 && i === 0 ? "start" : points.length > 1 && i === points.length - 1 ? "end" : "middle"}
              fontSize="9"
              fill="var(--muted)"
            >
              {p.label}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}
