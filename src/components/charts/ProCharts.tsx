// Charts with the system's own look (same as Tarefas › Relatórios): smooth area/line trend with a dashed comparison
// line, grouped columns, a rounded donut with the total in the middle (like the Início donut) and labelled bar rows.
// Plain SVG/CSS (no chart library), theme tokens only — styles in src/styles/pro-charts.css (prefix `pc-`).
import { useId, useState } from 'react';
import '@/styles/pro-charts.css';

export type Series = { key: string; name: string; values: number[] };

const fmt = (n: number) => (Number.isInteger(n) ? n.toLocaleString('pt-BR') : n.toLocaleString('pt-BR', { maximumFractionDigits: 1 }));

function smoothPath(pts: [number, number][]) {
  if (!pts.length) return '';
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${c1x},${Math.max(0, Math.min(100, c1y))} ${c2x},${Math.max(0, Math.min(100, c2y))} ${p2[0]},${p2[1]}`;
  }
  return d;
}
const labelStep = (n: number) => Math.max(1, Math.ceil(n / 8));

export function TrendLegend({ series }: { series: Series[] }) {
  return <span className="pc-leg">{series.map((s, i) => <span key={s.key}><i className={i ? 'b' : 'a'} />{s.name}</span>)}</span>;
}

/** Smooth trend: 1st series = company-colour line with a soft area, 2nd = dashed muted line. */
export function TrendChart({ labels, series }: { labels: string[]; series: Series[] }) {
  const gid = useId().replace(/:/g, '');
  const [hi, setHi] = useState<number | null>(null);
  const n = labels.length;
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const x = (i: number) => (n <= 1 ? 50 : 2 + (i / (n - 1)) * 96);
  const y = (v: number) => 96 - (v / max) * 84;
  const paths = series.map((s) => smoothPath(s.values.map((v, i) => [x(i), y(v)] as [number, number])));
  const area = paths[0] ? `${paths[0]} L${x(n - 1)},100 L${x(0)},100 Z` : '';
  const step = labelStep(n);
  return (
    <div className="pc-tr" onMouseLeave={() => setHi(null)}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={`pcg${gid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="hsl(var(--primary))" stopOpacity=".26" />
            <stop offset="1" stopColor="hsl(var(--primary))" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[12, 40, 68, 96].map((g) => <line key={g} x1="0" x2="100" y1={g} y2={g} className="pc-grid" />)}
        {area ? <path d={area} fill={`url(#pcg${gid})`} /> : null}
        {paths.slice(1).map((p, i) => <path key={i} d={p} className="pc-l2" />)}
        {paths[0] ? <path d={paths[0]} className="pc-l1" /> : null}
        {hi != null && <line x1={x(hi)} x2={x(hi)} y1="6" y2="100" className="pc-cur" />}
      </svg>
      <div className="pc-cols">
        {labels.map((lb, i) => (
          <div key={i} className={hi === i ? 'on' : ''} style={{ left: `${x(i)}%`, width: `${n > 1 ? 96 / (n - 1) : 96}%` }} onMouseEnter={() => setHi(i)}>
            {series[0] ? <i className="dot" style={{ top: `${y(series[0].values[i] || 0)}%` }} /> : null}
            {hi === i && (
              <span className={`tip${i > n * 0.7 ? ' r' : i < n * 0.3 ? ' l' : ''}`} style={{ top: `${y(Math.max(...series.map((s) => s.values[i] || 0)))}%` }}>
                <em>{lb}</em>{series.map((s, k) => <span key={s.key}><i className={k ? 'b' : 'a'} />{s.name}<b>{fmt(s.values[i] || 0)}</b></span>)}
              </span>
            )}
            {i % step === 0 || i === n - 1 ? <span className="lb">{lb}</span> : null}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Grouped columns (same colours as the trend). */
export function ColumnChart({ labels, series }: { labels: string[]; series: Series[] }) {
  const [hi, setHi] = useState<number | null>(null);
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const step = labelStep(labels.length);
  return (
    <div className="pc-colc" onMouseLeave={() => setHi(null)}>
      <div className="pc-grid4"><i /><i /><i /><i /></div>
      {labels.map((lb, i) => (
        <div key={i} className={`pc-cg${hi === i ? ' on' : ''}`} onMouseEnter={() => setHi(i)}>
          <div className="pc-cb">{series.map((s, k) => <i key={s.key} className={k ? 'b' : 'a'} style={{ height: `${((s.values[i] || 0) / max) * 100}%` }} />)}</div>
          <span className="lb">{i % step === 0 || i === labels.length - 1 ? lb : ''}</span>
          {hi === i && <span className={`tip${i > labels.length * 0.7 ? ' r' : i < labels.length * 0.3 ? ' l' : ''}`}><em>{lb}</em>{series.map((s, k) => <span key={s.key}><i className={k ? 'b' : 'a'} />{s.name}<b>{fmt(s.values[i] || 0)}</b></span>)}</span>}
        </div>
      ))}
    </div>
  );
}

export type Slice = { name: string; value: number; color: string };

/** Rounded donut with the total in the middle and the legend beside it (Início look). */
export function DonutChart({ items, caption = 'total' }: { items: Slice[]; caption?: string }) {
  const [hi, setHi] = useState<number | null>(null);
  const total = items.reduce((a, b) => a + b.value, 0);
  const R = 40, C = 2 * Math.PI * R, gap = items.filter((i) => i.value > 0).length > 1 ? 3.2 : 0;
  let acc = 0;
  return (
    <div className="pc-donut">
      <div className="pc-ring">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r={R} className="pc-ring-bg" />
          {items.map((it, i) => {
            if (!it.value || !total) return null;
            const len = (it.value / total) * C; const off = acc; acc += len;
            const seg = Math.max(0.01, len - gap);
            return <circle key={i} cx="50" cy="50" r={R} stroke={it.color} className={`pc-seg${hi === i ? ' on' : ''}`} strokeDasharray={`${seg} ${C - seg}`} strokeDashoffset={-off - gap / 2} onMouseEnter={() => setHi(i)} onMouseLeave={() => setHi(null)} />;
          })}
        </svg>
        <div className="pc-ctr">{hi != null ? <><b>{fmt(items[hi].value)}</b><span>{items[hi].name}</span></> : <><b>{fmt(total)}</b><span>{caption}</span></>}</div>
      </div>
      <ul className="pc-dleg">
        {items.map((it, i) => (
          <li key={i} className={hi === i ? 'on' : ''} onMouseEnter={() => setHi(i)} onMouseLeave={() => setHi(null)}>
            <i style={{ background: it.color }} /><span>{it.name}</span><b>{fmt(it.value)}</b><small>{total ? Math.round((it.value / total) * 100) : 0}%</small>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Labelled horizontal bars (Relatórios "Cards por coluna"); with `prev`, a thin muted bar for the previous period. */
export function BarRows({ items }: { items: (Slice & { prev?: number })[] }) {
  const max = Math.max(1, ...items.flatMap((i) => [i.value, i.prev || 0]));
  const cmp = items.some((i) => i.prev != null);
  return (
    <div className="pc-rows">
      {items.map((it, i) => (
        <div key={i} className="pc-row" title={cmp ? `${it.name}: ${it.value} (anterior: ${it.prev ?? 0})` : `${it.name}: ${it.value}`}>
          <span><i style={{ background: it.color }} />{it.name}</span>
          <div className="pc-bars">
            <div className="pc-bar"><i style={{ width: `${(it.value / max) * 100}%`, background: it.color }} /></div>
            {cmp ? <div className="pc-bar p"><i style={{ width: `${((it.prev || 0) / max) * 100}%` }} /></div> : null}
          </div>
          <b>{fmt(it.value)}{cmp ? <small>{fmt(it.prev || 0)}</small> : null}</b>
        </div>
      ))}
    </div>
  );
}
