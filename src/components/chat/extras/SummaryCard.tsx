// Scheduled team summary ("Resumo diário/semanal/mensal") posted by Comunicados as
//   ewvon-summary:{"v":1,"f":"daily","t":"Comercial","p":"01/12/2026","m":[metrics],"r":[[name, photo, ok, late, pend, over, msg], …]}
// (supabase/functions/send-scheduled-summary) and drawn as a table card on the PC chat and in the mobile app.
import { BarChart3, HelpCircle, X } from 'lucide-react';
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

// metric key -> [short column label, value index in a row, tone, full label (tooltip)]
// Labels are short on purpose: the card must fit the bubble with no sideways scroll.
const COLS: [string, string, number, string, string][] = [
  ['completed_on_time', 'Prazo', 2, 'ok', 'Concluídas no prazo'],
  ['completed_late', 'Atraso', 3, 'late', 'Concluídas com atraso'],
  ['pending_tasks', 'Pend.', 4, 'pend', 'Pendentes'],
  ['overdue_tasks', 'Venc.', 5, 'over', 'Atrasadas (pendentes com prazo vencido)'],
  ['total_messages', 'Msgs', 6, 'msg', 'Mensagens enviadas'],
];
/** "Vitor Hugo Almeida Santos" -> "Vitor S." (max 11 characters); the full name stays in the tooltip. */
function shortName(name: string) {
  const p = name.trim().split(/\s+/);
  let s = p[0] || '';
  if (s.length > 10) return s.slice(0, 9) + '…';
  if (p.length > 1 && s.length <= 8) s += ' ' + p[p.length - 1][0].toUpperCase() + '.';
  return s;
}
const HUES = [210, 152, 28, 270, 340, 190, 45, 120];
function hue(name: string) { let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return HUES[h % HUES.length]; }
function initials(name: string) { const p = name.trim().split(/\s+/); return ((p[0]?.[0] || '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase(); }

function Avatar({ name, photo }: { name: string; photo: string | null }) {
  const [bad, setBad] = useState(false);
  if (photo && /^https:\/\//.test(photo) && !bad) return <img className="cx-sm-av" src={photo} alt="" loading="lazy" onError={() => setBad(true)} />;
  const h = hue(name);
  return <span className="cx-sm-av" style={{ background: `hsl(${h} 70% 92%)`, color: `hsl(${h} 55% 32%)` }}>{initials(name)}</span>;
}

// What each column means, by period ("do dia" / "da semana" / "do mês").
const PER = { daily: ['hoje', 'do dia'], weekly: ['nos últimos 7 dias', 'da semana'], monthly: ['no mês', 'do mês'] } as const;
const HELP: Record<string, (f: TeamSummary['f']) => string> = {
  completed_on_time: (f) => `Cards concluídos ${PER[f][0]} dentro do prazo.`,
  completed_late: (f) => `Cards concluídos ${PER[f][0]}, mas depois do prazo (entregues tarde).`,
  pending_tasks: (f) => `Cards com prazo ${PER[f][1]} que ainda estão abertos.`,
  overdue_tasks: (f) => `Dos pendentes, os que já passaram do horário do prazo e ainda não foram entregues.`,
  total_messages: (f) => `Mensagens enviadas ${PER[f][0]} nos setores, grupos e conversas diretas.`,
};

export function SummaryCard({ s }: { s: TeamSummary }) {
  const [help, setHelp] = useState(false);
  const cols = COLS.filter((c) => s.m.includes(c[0]));
  const tot = cols.map((c) => s.r.reduce((a, r) => a + (Number(r[c[2]]) || 0), 0));
  return (
    <div className="cx-sm">
      <div className="cx-sm-h">
        <span className="cx-sm-ic"><BarChart3 size={16} /></span>
        <div><b>{summaryTitle(s)}</b><span>{s.p}{s.r.length ? ` · ${s.r.length} ${s.r.length === 1 ? 'pessoa' : 'pessoas'}` : ''}</span></div>
        <button type="button" className="cx-sm-q" aria-expanded={help} aria-label={help ? 'Fechar explicação' : 'O que significa cada coluna'}
          title={help ? 'Fechar' : 'O que significa cada coluna'} onClick={(e) => { e.stopPropagation(); setHelp((v) => !v); }}>
          {help ? <X size={14} /> : <HelpCircle size={15} />}
        </button>
      </div>
      {help && (
        <div className="cx-sm-help">
          {cols.map((c) => (
            <div key={c[0]}><span className={'cx-sm-n ' + c[3]}>{c[1]}</span><span>{HELP[c[0]](s.f)}</span></div>
          ))}
        </div>
      )}
      <div className="cx-sm-wrap">
        <table className="cx-sm-t">
          <colgroup><col className="cx-sm-c1" />{cols.map((c) => <col key={c[0]} />)}</colgroup>
          <thead><tr><th>Pessoa</th>{cols.map((c) => <th key={c[0]} title={c[4]}>{c[1]}</th>)}</tr></thead>
          <tbody>
            {s.r.map((r, i) => (
              <tr key={i}>
                <td><span className="cx-sm-p"><Avatar name={r[0]} photo={r[1]} /><span title={r[0]}>{shortName(r[0])}</span></span></td>
                {cols.map((c) => { const v = Number(r[c[2]]) || 0; return <td key={c[0]} title={c[4]}><span className={'cx-sm-n ' + c[3] + (v ? '' : ' z')}>{v}</span></td>; })}
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td>Total</td>{tot.map((v, i) => <td key={i}><span className={'cx-sm-n ' + cols[i][3] + ' t' + (v ? '' : ' z')}>{v}</span></td>)}</tr></tfoot>
        </table>
      </div>
    </div>
  );
}
