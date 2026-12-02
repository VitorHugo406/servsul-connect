// Scheduled team summary ("Resumo diário/semanal/mensal") posted by Comunicados as
//   ewvon-summary:{"v":1,"f":"daily","t":"Comercial","p":"01/12/2026","m":[metrics],"r":[[name, photo, ok, late, pend, over, msg], …]}
// (supabase/functions/send-scheduled-summary) and drawn as a table card on the PC chat and in the mobile app.
import { BarChart3 } from 'lucide-react';
import { useState } from 'react';
import '@/styles/chat-extras.css';

export type TeamSummary = {
  f: 'daily' | 'weekly' | 'monthly';
  t: string;
  p: string;
  m: string[];
  r: [string, string | null, number, number, number, number, number][];
};

const PREFIX = 'ewvon-summary:';
export function parseSummary(c: string | null | undefined): TeamSummary | null {
  const s = (c || '').trim();
  if (!s.startsWith(PREFIX)) return null;
  try {
    const j = JSON.parse(s.slice(PREFIX.length));
    if (!j || !Array.isArray(j.r) || !Array.isArray(j.m)) return null;
    return { f: j.f === 'weekly' || j.f === 'monthly' ? j.f : 'daily', t: String(j.t || ''), p: String(j.p || ''), m: j.m.map(String), r: j.r };
  } catch { return null; }
}
const FREQ = { daily: 'Resumo diário', weekly: 'Resumo semanal', monthly: 'Resumo mensal' } as const;
export const summaryTitle = (s: TeamSummary) => FREQ[s.f] + (s.t ? ' · ' + s.t : '');
/** One-line preview for conversation lists and push notifications. */
export function summaryPreview(c: string): string | null {
  const s = parseSummary(c);
  return s ? '📊 ' + summaryTitle(s) : null;
}

// metric key -> [column, value index in a row, tone]
const COLS: [string, string, number, string][] = [
  ['completed_on_time', 'No prazo', 2, 'ok'],
  ['completed_late', 'Com atraso', 3, 'late'],
  ['pending_tasks', 'Pendentes', 4, 'pend'],
  ['overdue_tasks', 'Atrasadas', 5, 'over'],
  ['total_messages', 'Msgs', 6, 'msg'],
];
const HUES = [210, 152, 28, 270, 340, 190, 45, 120];
function hue(name: string) { let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return HUES[h % HUES.length]; }
function initials(name: string) { const p = name.trim().split(/\s+/); return ((p[0]?.[0] || '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase(); }

function Avatar({ name, photo }: { name: string; photo: string | null }) {
  const [bad, setBad] = useState(false);
  if (photo && /^https:\/\//.test(photo) && !bad) return <img className="cx-sm-av" src={photo} alt="" loading="lazy" onError={() => setBad(true)} />;
  const h = hue(name);
  return <span className="cx-sm-av" style={{ background: `hsl(${h} 70% 92%)`, color: `hsl(${h} 55% 32%)` }}>{initials(name)}</span>;
}

export function SummaryCard({ s }: { s: TeamSummary }) {
  const cols = COLS.filter((c) => s.m.includes(c[0]));
  const tot = cols.map((c) => s.r.reduce((a, r) => a + (Number(r[c[2]]) || 0), 0));
  return (
    <div className="cx-sm">
      <div className="cx-sm-h">
        <span className="cx-sm-ic"><BarChart3 size={16} /></span>
        <div><b>{summaryTitle(s)}</b><span>{s.p}{s.r.length ? ` · ${s.r.length} ${s.r.length === 1 ? 'pessoa' : 'pessoas'}` : ''}</span></div>
      </div>
      <div className="cx-sm-scroll">
        <table className="cx-sm-t">
          <thead><tr><th>Pessoa</th>{cols.map((c) => <th key={c[0]}>{c[1]}</th>)}</tr></thead>
          <tbody>
            {s.r.map((r, i) => (
              <tr key={i}>
                <td><span className="cx-sm-p"><Avatar name={r[0]} photo={r[1]} /><span>{r[0]}</span></span></td>
                {cols.map((c) => { const v = Number(r[c[2]]) || 0; return <td key={c[0]}><span className={'cx-sm-n ' + c[3] + (v ? '' : ' z')}>{v}</span></td>; })}
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td>Total</td>{tot.map((v, i) => <td key={i}><span className={'cx-sm-n ' + cols[i][3] + ' t' + (v ? '' : ' z')}>{v}</span></td>)}</tr></tfoot>
        </table>
      </div>
    </div>
  );
}
