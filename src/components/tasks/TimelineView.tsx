// Mural › Linha do tempo (Gantt, desktop). One row per card, in delivery order (no column groups); the bar goes from start_date (or the
// due day when there is no start) to due_date. Drag the bar to move both dates, drag its edges to change start/end,
// click an empty row to give a card without dates a one-day bar. Dependencies (task_dependencies) are drawn as arrows
// from the end of the blocking card to the start of the blocked one (red when the order is impossible). Zoom: dias /
// semanas. Changes use the same onUpdate as the Lista (updateTask), War Room-locked cards are read-only.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Lock, GitBranch, ListFilter, X } from 'lucide-react';
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useBoardExtras } from '@/hooks/useBoardExtras';
import { getCoverDisplay } from '@/components/tasks/taskConstants';
import { SignedStorageImage } from '@/components/common/SignedStorageMedia';

// bar colour = the card's cover (colour or photo); without a cover, the column colour
const COVER_HEX: Record<string, string> = { 'bg-blue-500': '#3b82f6', 'bg-green-500': '#22c55e', 'bg-yellow-500': '#eab308', 'bg-red-500': '#ef4444', 'bg-purple-500': '#a855f7', 'bg-pink-500': '#ec4899', 'bg-orange-500': '#f97316' };

type T = { id: string; title: string; status: string; cover_image?: string | null; due_date?: string | null; start_date?: string | null; completed_at?: string | null; assigned_to?: string | null; task_number?: number | null };
type C = { id: string; title: string; color?: string | null; is_conclusion?: boolean | null; is_template_column?: boolean | null };
type Upd = { start_date?: string | null; due_date?: string | null };
const DAY = 864e5;
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addD = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const diffD = (a: Date, b: Date) => Math.round((startOf(a).getTime() - startOf(b).getTime()) / DAY);
/** keep the original time of day of a due date (or 18:00), start dates at 09:00 */
const at = (day: Date, old: string | null | undefined, h: number) => { const o = old ? new Date(old) : null; return new Date(day.getFullYear(), day.getMonth(), day.getDate(), o ? o.getHours() : h, o ? o.getMinutes() : 0).toISOString(); };

// Solid bars (owner's request): text in white or dark depending on how light the bar colour is.
const onColor = (hex: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim()); if (!m) return '#fff';
  const n = parseInt(m[1], 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.66 ? '#111827' : '#fff';
};

type Lb = { id?: string; name: string; color?: string | null };
export function TimelineView({ tasks, cols, person, onOpen, done, late, isLocked, onUpdate, Av, labelsOf, coOf }: {
  tasks: T[]; cols: C[]; person: (id?: string | null) => { name: string; avatar: string | null } | null; onOpen: (t: T) => void;
  done: (t: T) => boolean; late: (t: T) => boolean; isLocked: (t: T) => boolean; onUpdate?: (t: T, u: Upd) => void | Promise<void>;
  Av: (p: { p: { name: string; avatar: string | null } | null; id?: string | null }) => JSX.Element | null;
  labelsOf?: (id: string) => Lb[]; coOf?: (id: string) => string[];
}) {
  // Filter next to "Hoje" (owner 06/12/2026): department (label), person (responsável or co-responsável) and column.
  // Inside one group any choice matches; across groups all must match. Remembered while the view is open.
  const [fDept, setFDept] = useState<Set<string>>(new Set());
  const [fWho, setFWho] = useState<Set<string>>(new Set());
  const [fCol, setFCol] = useState<Set<string>>(new Set());
  const nFilter = fDept.size + fWho.size + fCol.size;
  const togg = (set: React.Dispatch<React.SetStateAction<Set<string>>>, k: string) => set((s0) => { const n = new Set(s0); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const peopleOf = (t: T) => [t.assigned_to, ...(coOf?.(t.id) || [])].filter(Boolean) as string[];
  const x = useBoardExtras();
  const [zoom, setZoom] = useState<'day' | 'week'>('day');
  const px = zoom === 'day' ? 34 : 13;
  const [from, setFrom] = useState(() => addD(startOf(new Date()), -7));
  // dependency arrows are hidden by default (owner: they clutter long processes); the choice is remembered per browser
  const [showDeps, setShowDeps] = useState(() => { try { return localStorage.getItem('ewvon:tl-deps') === '1'; } catch { return false; } });
  const toggleDeps = () => setShowDeps((v) => { try { localStorage.setItem('ewvon:tl-deps', v ? '0' : '1'); } catch { /* ignore */ } return !v; });
  const [drag, setDrag] = useState<{ id: string; mode: 'move' | 'l' | 'r'; x0: number; dx: number } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const today = startOf(new Date());

  const span = (t: T): [Date, Date] | null => {
    if (!t.due_date && !t.start_date) return null;
    const e = startOf(new Date(t.due_date || t.start_date!)); let s = t.start_date ? startOf(new Date(t.start_date)) : e;
    if (s > e) s = e; return [s, e];
  };
  // ONE list ordered by delivery (owner 06/12/2026): grouping by column left big empty gaps, because each column's
  // cards could sit anywhere in time. Rows go by start (or due) date, then due date; cards without dates go last.
  // The template column ("Modelo do processo") and the conclusion column are not part of the plan (owner).
  const rows = useMemo(() => {
    const ok = new Set(cols.filter((x) => !x.is_template_column && !x.is_conclusion).map((c) => c.id));
    const key = (t: T) => { const sp = span(t); return sp ? [sp[0].getTime(), sp[1].getTime()] : [9e15, 9e15]; };
    return tasks.filter((t) => ok.has(t.status)
      && (!fCol.size || fCol.has(t.status))
      && (!fDept.size || (labelsOf?.(t.id) || []).some((l) => fDept.has(l.name)))
      && (!fWho.size || peopleOf(t).some((id) => fWho.has(id)) || (fWho.has('') && !peopleOf(t).length))).sort((a, b) => { const ka = key(a), kb = key(b); return ka[0] - kb[0] || ka[1] - kb[1] || (a.task_number ?? 0) - (b.task_number ?? 0); })
      .map((t) => ({ kind: 't' as const, t }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, cols, fDept, fWho, fCol, labelsOf, coOf]);
  // the grid starts a few days before the earliest card, so cards dated in the past are never cut off on the left
  const firstDay = useMemo(() => { let m: Date | null = null; for (const r of rows) { const sp = span(r.t); if (sp && (!m || sp[0] < m)) m = sp[0]; } return m; // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);
  const autoFrom = useRef(false);
  useEffect(() => {
    if (!firstDay || autoFrom.current) return; autoFrom.current = true;
    const f = addD(firstDay, -3); const start = f < from ? f : from; if (start !== from) setFrom(start);
    // open on the first card of the plan
    requestAnimationFrame(() => requestAnimationFrame(() => { const el = scroller.current; if (el) el.scrollLeft = Math.max(0, diffD(firstDay, start) * px - 2 * px); }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstDay]);
  const planTasks = useMemo(() => { const ok = new Set(cols.filter((c) => !c.is_template_column && !c.is_conclusion).map((c) => c.id)); return tasks.filter((t) => ok.has(t.status)); }, [tasks, cols]);
  const deptOpts = useMemo(() => { const m = new Map<string, Lb>(); for (const t of planTasks) for (const l of labelsOf?.(t.id) || []) if (!m.has(l.name)) m.set(l.name, l); return [...m.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')); }, [planTasks, labelsOf]);
  const whoOpts = useMemo(() => { const ids = new Set<string>(); let none = false; for (const t of planTasks) { const p = peopleOf(t); if (!p.length) none = true; p.forEach((i) => ids.add(i)); } return { none, list: [...ids].map((id) => ({ id, name: person(id)?.name || 'Sem nome' })).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')) }; // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planTasks, coOf]);
  const colOpts = cols.filter((c) => !c.is_template_column && !c.is_conclusion);
  const rowIndex = useMemo(() => { const m = new Map<string, number>(); rows.forEach((r, i) => { if (r.kind === 't') m.set(r.t.id, i); }); return m; }, [rows]);
  const RH = 36;
  // the grid always covers the screen width AND every dated card (it used to stop at a fixed 56 days, so bars past
  // that point floated outside the grid and the right side was blank)
  const [viewW, setViewW] = useState(1600);
  useEffect(() => {
    const el = scroller.current; if (!el) return;
    const ro = new ResizeObserver(() => setViewW(el.clientWidth)); ro.observe(el); setViewW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const lastDay = useMemo(() => { let m: Date | null = null; for (const { t } of rows) { const sp = span(t); if (sp && (!m || sp[1] > m)) m = sp[1]; } return m; // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);
  const days = Math.min(zoom === 'day' ? 730 : 1460, Math.max(zoom === 'day' ? 56 : 182, Math.ceil(viewW / px) + 2, lastDay ? diffD(lastDay, from) + (zoom === 'day' ? 10 : 28) : 0));

  // live geometry while dragging
  const geo = (t: T) => {
    const sp = span(t); if (!sp) return null;
    let [s, e] = sp;
    if (drag?.id === t.id) {
      const dd = Math.round(drag.dx / px);
      if (drag.mode === 'move') { s = addD(s, dd); e = addD(e, dd); }
      if (drag.mode === 'l') { s = addD(s, dd); if (s > e) s = e; }
      if (drag.mode === 'r') { e = addD(e, dd); if (e < s) e = s; }
    }
    return { s, e, left: diffD(s, from) * px, width: (diffD(e, s) + 1) * px };
  };
  useEffect(() => {
    if (!drag) return;
    const mv = (ev: PointerEvent) => setDrag((d) => (d ? { ...d, dx: ev.clientX - d.x0 } : d));
    const up = () => {
      setDrag((d) => {
        if (d) {
          const t = tasks.find((z) => z.id === d.id); const g = t && geo(t);
          if (t && g && Math.round(d.dx / px) !== 0) {
            const u: Upd = {};
            if (d.mode !== 'r') u.start_date = at(g.s, t.start_date, 9);
            if (d.mode !== 'l') u.due_date = at(g.e, t.due_date, 18);
            if (d.mode === 'move' && !t.start_date) u.start_date = null;
            void onUpdate?.(t, u);
          }
        }
        return null;
      });
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up, { once: true });
    return () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag?.id, drag?.mode]);
  const zoomed = useRef(false);
  useEffect(() => { if (!zoomed.current) { zoomed.current = true; return; } const el = scroller.current; if (el) el.scrollLeft = Math.max(0, diffD(today, from) * px - 120); }, [zoom]); // eslint-disable-line react-hooks/exhaustive-deps

  const W = days * px;
  const dayList = Array.from({ length: days }, (_, i) => addD(from, i));
  const months: { label: string; left: number; width: number }[] = [];
  for (const d of dayList) { const k = `${MONTHS[d.getMonth()]} ${d.getFullYear()}`; const last = months[months.length - 1]; if (last && last.label === k) last.width += px; else months.push({ label: k, left: diffD(d, from) * px, width: px }); }
  const arrows = (x?.deps || []).map((d) => {
    const a = tasks.find((t) => t.id === d.depends_on); const b = tasks.find((t) => t.id === d.task_id);
    const ia = a ? rowIndex.get(a.id) : undefined; const ib = b ? rowIndex.get(b.id) : undefined;
    const ga = a && geo(a); const gb = b && geo(b);
    if (ia === undefined || ib === undefined || !ga || !gb) return null;
    const x1 = ga.left + Math.max(ga.width, px); const y1 = ia * RH + RH / 2; const x2 = gb.left; const y2 = ib * RH + RH / 2;
    const bad = gb.s < ga.e;   // the blocked card starts before the blocking one ends
    // Orthogonal route with rounded corners that never runs over a bar or its title: out of the right end of the
    // blocking bar, along the gap between rows, then into the LEFT end of the blocked bar (arrow tip on its edge).
    const r = 5, out = 10, inn = 12;
    const down = ib >= ia ? 1 : -1;
    let path: string;
    if (x2 - x1 >= out + inn) {
      // room in front of the blocked card: right, down/up right before it, right into it
      const vx = x2 - inn;
      path = `M${x1},${y1} H${vx - r} Q${vx},${y1} ${vx},${y1 + down * r} V${y2 - down * r} Q${vx},${y2} ${vx + r},${y2} H${x2 - 1}`;
    } else {
      // blocked card starts earlier: go out to the right, use the gap above/below the blocked row, come back on the left
      const gy = down > 0 ? ib * RH : (ib + 1) * RH;   // row border next to the blocked card
      const ax = x1 + out, bx = x2 - inn;
      path = `M${x1},${y1} H${ax - r} Q${ax},${y1} ${ax},${y1 + down * r} V${gy - down * r} Q${ax},${gy} ${ax - r},${gy} H${bx + r} Q${bx},${gy} ${bx},${gy + down * r} V${y2 - down * r} Q${bx},${y2} ${bx + r},${y2} H${x2 - 1}`;
    }
    if (ia === ib) path = `M${x1},${y1} H${x2 - 1}`;
    return { k: d.task_id + d.depends_on, path, bad, x2, y2 };
  }).filter(Boolean) as { k: string; path: string; bad: boolean; x2: number; y2: number }[];

  return (
    <>
      <div className="bvx-bar">
        <b>Linha do tempo</b>
        <span className="bvx-mut">Arraste as barras para mudar as datas · puxe as pontas para alongar · clique numa linha vazia para dar datas</span>
        <span className="bvx-sp" />
        <button type="button" className="bvx-btn" onClick={() => { const k = diffD(today, from); if (k >= 0 && k < days) { if (scroller.current) scroller.current.scrollLeft = Math.max(0, k * px - 120); return; } setFrom(addD(today, -7)); requestAnimationFrame(() => { if (scroller.current) scroller.current.scrollLeft = 7 * px - 120; }); }}>Hoje</button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><button type="button" className="bvx-btn ui-chip" aria-pressed={nFilter > 0} title="Mostrar só os cards de um departamento, pessoa ou coluna"><ListFilter className="h-4 w-4" />Filtrar{nFilter ? <span className="bvx-n">{nFilter}</span> : null}</button></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="text-xs text-muted-foreground">Mostrar só os cards de</DropdownMenuLabel>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>Departamento{fDept.size ? <span className="ml-auto pr-1 text-xs text-muted-foreground">{fDept.size}</span> : null}</DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="max-h-80 w-60 overflow-auto">
                {deptOpts.length ? deptOpts.map((l) => <DropdownMenuCheckboxItem key={l.name} checked={fDept.has(l.name)} onSelect={(e) => e.preventDefault()} onCheckedChange={() => togg(setFDept, l.name)}><span className="mr-2 inline-block h-2.5 w-2.5 flex-none rounded-[3px]" style={{ background: l.color || '#8b93a7' }} /><span className="truncate">{l.name}</span></DropdownMenuCheckboxItem>)
                  : <div className="px-2 py-1.5 text-xs text-muted-foreground">Nenhum card com etiqueta.</div>}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>Pessoa{fWho.size ? <span className="ml-auto pr-1 text-xs text-muted-foreground">{fWho.size}</span> : null}</DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="max-h-80 w-64 overflow-auto">
                {whoOpts.list.map((u) => <DropdownMenuCheckboxItem key={u.id} checked={fWho.has(u.id)} onSelect={(e) => e.preventDefault()} onCheckedChange={() => togg(setFWho, u.id)}><span className="mr-2 flex-none"><Av p={person(u.id)} id={u.id} /></span><span className="truncate">{u.name}</span></DropdownMenuCheckboxItem>)}
                {whoOpts.none ? <DropdownMenuCheckboxItem checked={fWho.has('')} onSelect={(e) => e.preventDefault()} onCheckedChange={() => togg(setFWho, '')}>Sem responsável</DropdownMenuCheckboxItem> : null}
                {!whoOpts.list.length && !whoOpts.none ? <div className="px-2 py-1.5 text-xs text-muted-foreground">Nenhuma pessoa.</div> : null}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>Coluna{fCol.size ? <span className="ml-auto pr-1 text-xs text-muted-foreground">{fCol.size}</span> : null}</DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="max-h-80 w-60 overflow-auto">
                {colOpts.map((c) => <DropdownMenuCheckboxItem key={c.id} checked={fCol.has(c.id)} onSelect={(e) => e.preventDefault()} onCheckedChange={() => togg(setFCol, c.id)}><span className="mr-2 inline-block h-2.5 w-2.5 flex-none rounded-full" style={{ background: c.color || '#8b93a7' }} /><span className="truncate">{c.title}</span></DropdownMenuCheckboxItem>)}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            {nFilter ? <><DropdownMenuSeparator /><DropdownMenuItem onSelect={() => { setFDept(new Set()); setFWho(new Set()); setFCol(new Set()); }}><X className="mr-2 h-4 w-4" />Limpar filtro</DropdownMenuItem></> : null}
          </DropdownMenuContent>
        </DropdownMenu>
        <button type="button" className="bvx-btn ui-chip" aria-pressed={showDeps} onClick={toggleDeps} title="Mostrar ou ocultar as setas de dependência entre os cards"><GitBranch className="h-4 w-4" />Dependências</button>
        <button type="button" className="bvx-btn bvx-ibtn" onClick={() => setFrom(addD(from, zoom === 'day' ? -14 : -56))} aria-label="Voltar"><ChevronLeft className="h-4 w-4" /></button>
        <button type="button" className="bvx-btn bvx-ibtn" onClick={() => setFrom(addD(from, zoom === 'day' ? 14 : 56))} aria-label="Avançar"><ChevronRight className="h-4 w-4" /></button>
        <div className="tl-seg">{(['day', 'week'] as const).map((z) => <button key={z} type="button" className={zoom === z ? 'on' : ''} onClick={() => setZoom(z)}>{z === 'day' ? 'Dias' : 'Semanas'}</button>)}</div>
      </div>
      <div className="tl-wrap" ref={scroller}>
        <div className="tl-left">
          <div className="tl-lh">Card</div>
          {rows.map((r) => { const c = cols.find((z) => z.id === r.t.status); return (
            <button key={r.t.id} type="button" className={`tl-lr ${done(r.t) ? 'done' : ''}`} onClick={() => onOpen(r.t)} title={`${r.t.title}${c ? ' · ' + c.title : ''}`}>
              <span className="tl-dot" style={{ background: c?.color || '#8b93a7' }} title={c?.title} />
              <span className="bvx-num">#{r.t.task_number}</span><span className="tl-tt">{r.t.title}</span>
              {x?.blockersOf(r.t.id).length ? <Lock className="h-3 w-3 flex-none text-amber-600" /> : null}
              <Av p={person(r.t.assigned_to)} id={r.t.assigned_to} />
            </button>); })}
        </div>
        <div className="tl-right">
          <div style={{ width: W, position: 'relative', overflow: 'clip' }}>
            <div className="tl-head">
              <div className="tl-months">{months.map((m) => <span key={m.label} style={{ left: m.left, width: m.width }}>{m.label}</span>)}</div>
              <div className="tl-days">{dayList.map((d, i) => (zoom === 'day' || d.getDay() === 1) ? <span key={i} className={diffD(d, today) === 0 ? 'today' : ''} style={{ left: i * px, width: zoom === 'day' ? px : px * 7 }}>{zoom === 'day' ? d.getDate() : `${d.getDate()}/${d.getMonth() + 1}`}</span> : null)}</div>
            </div>
            {!rows.length && nFilter ? <div className="px-4 py-6 text-sm text-muted-foreground">Nenhum card com esse filtro.</div> : null}
            <div className="tl-body" style={{ height: rows.length * RH }}>
              {dayList.map((d, i) => (d.getDay() === 0 || d.getDay() === 6) ? <div key={i} className="tl-we" style={{ left: i * px, width: px }} /> : null)}
              {diffD(today, from) >= 0 && diffD(today, from) < days ? <div className="tl-now" style={{ left: diffD(today, from) * px + px / 2 }} /> : null}
              {rows.map((r, i) => (
                <div key={r.t.id} className="tl-row" style={{ top: i * RH }}
                  onClick={(e) => { if (span(r.t) || isLocked(r.t) || !onUpdate) return; const rect = (e.currentTarget as HTMLElement).getBoundingClientRect(); const day = addD(from, Math.floor((e.clientX - rect.left) / px)); void onUpdate(r.t, { start_date: at(day, null, 9), due_date: at(day, null, 18) }); }}>
                  {(() => { const g = geo(r.t); if (!g) return <span className="tl-hint">clique para definir datas</span>; const c = cols.find((z) => z.id === r.t.status); const cv = getCoverDisplay(r.t.cover_image || null); const img = cv.type === 'image' ? cv.value : null; const color = (cv.type === 'color' && COVER_HEX[cv.value]) || c?.color || '#2f6fed'; const lk = isLocked(r.t) || !onUpdate; const st = late(r.t) ? 'late' : done(r.t) ? 'done' : '';
                    return (
                      <div className={`tl-bar ${st} ${img ? 'img' : ''} ${drag?.id === r.t.id ? 'drag' : ''}`} style={{ left: g.left, width: Math.max(g.width, px), background: color, borderColor: color }}
                        onPointerDown={(e) => { if (lk || (e.target as HTMLElement).dataset.edge) return; e.preventDefault(); setDrag({ id: r.t.id, mode: 'move', x0: e.clientX, dx: 0 }); }}
                        onClick={(e) => { e.stopPropagation(); if (!drag) onOpen(r.t); }} title={`${r.t.title} · ${g.s.toLocaleDateString('pt-BR')} → ${g.e.toLocaleDateString('pt-BR')}`}>
                        {img ? <span className="tl-img" aria-hidden="true"><SignedStorageImage url={img} alt="" className="h-full w-full object-cover" /></span> : null}
                        {!lk ? <span className="tl-edge l" data-edge="1" onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); setDrag({ id: r.t.id, mode: 'l', x0: e.clientX, dx: 0 }); }} /> : null}
                        {g.width >= 90 ? <span className="tl-bt" style={{ color: img ? '#fff' : onColor(color) }}>{r.t.title}</span> : <span className="tl-bt" />}
                        {g.width < 90 ? <span className="tl-out">{r.t.title}</span> : null}
                        {!lk ? <span className="tl-edge r" data-edge="1" onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); setDrag({ id: r.t.id, mode: 'r', x0: e.clientX, dx: 0 }); }} /> : null}
                      </div>); })()}
                </div>))}
{showDeps ? (
              <svg className="tl-svg" width={W} height={rows.length * RH}>
                <defs><marker id="tlA" viewBox="0 0 8 8" refX="8" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0.5 L8,4 L0,7.5 z" fill="#8b93a7" /></marker>
                  <marker id="tlB" viewBox="0 0 8 8" refX="8" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0.5 L8,4 L0,7.5 z" fill="#e5484d" /></marker></defs>
                {arrows.map((a) => <path key={a.k} d={a.path} fill="none" stroke={a.bad ? '#e5484d' : '#8b93a7'} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" markerEnd={`url(#${a.bad ? 'tlB' : 'tlA'})`} />)}
              </svg>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
