// Organograma (RH), drawn like the owner's reference image: the company on top (logo in the round frame + level A
// card), then each sector (level B, photo of its manager — sectors.manager_id), the supervised teams of that sector
// (level C, supervisor photo; a team goes to the sector where most of its members are) and the people (level D, round
// photos with the name below). Built only from existing tables; read-only. Clicking a person opens their profile card.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Loader2, Maximize2, Minus, Pencil, Plus, Search, Trash2, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useDbFeature } from '@/hooks/useDbFeature';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sel } from '@/components/ui/Sel';
import { appConfirm } from '@/lib/appDialog';
import { useSectors } from '@/hooks/useData';
import { useCompany } from '@/contexts/CompanyContext';
import { useCompanyLogoUrl } from '@/lib/companyLogo';
import { UserPreviewDialog } from '@/components/user/UserPreviewDialog';
import { db, initials, pname, usePeople, type Person } from './rhShared';
import '@/styles/orgchart.css';

type Team = { id: string; name: string; supervisor_id: string | null };
type TM = { team_id: string | null; member_profile_id: string };
type Sec = { id: string; name: string; color?: string | null; is_general?: boolean | null; manager_id?: string | null };
type N = { key: string; lv: 'A' | 'B' | 'C' | 'D'; title: string; lines: string[]; photo?: string | null; tint?: string; person?: Person; kids: N[]; more?: { parent: string; count: number; less?: boolean }; mid?: string; vacant?: boolean };
/** A box of the hand-made organogram (org_chart_nodes, migration 20261201010000). */
type ON = { id: string; parent_id: string | null; title: string; profile_id: string | null; person_name: string | null; vacant: boolean; color: string | null; position: number };
const DEPTH_TINT = ['#158a8c', '#43a047', '#f3b200', '#f07f00', '#7c5cc4'];
const SWATCHES = ['#158a8c', '#43a047', '#2358C3', '#f3b200', '#f07f00', '#c2513d', '#7c5cc4', '#6b7280'];
const SHOW = 6;          // people shown under each sector/team before "+N"
const MIN_AUTO = 0.6;    // the automatic fit never goes below this (bigger companies scroll/drag instead)
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function useOswald() {
  useEffect(() => {
    if (document.getElementById('oc-font')) return;
    const l = document.createElement('link'); l.id = 'oc-font'; l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Oswald:wght@500;600&display=swap';
    document.head.appendChild(l);
  }, []);
}

function Photo({ src, label, tint }: { src?: string | null; label: string; tint?: string }) {
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [src]);
  return <span className="oc-ph" style={!src || bad ? { background: tint || '#bdbdbd' } : undefined}>{src && !bad ? <img src={src} alt="" onError={() => setBad(true)} /> : initials(label) || '?'}</span>;
}

export function OrgChartTab() {
  useOswald();
  const { company } = useCompany();
  const logo = useCompanyLogoUrl(company?.logo_url);
  const { sectors } = useSectors();
  const { list: people } = usePeople();
  const [teams, setTeams] = useState<Team[]>([]);
  const [tms, setTms] = useState<TM[]>([]);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [zoom, setZoom] = useState(1);
  const [q, setQ] = useState('');
  const [preview, setPreview] = useState<string | null>(null);
  const [height, setHeight] = useState(560);
  const stage = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const manual = useRef(false);   // after the person zooms, the chart stops fitting itself
  const drag = useRef<{ x: number; y: number; l: number; t: number; id: number } | null>(null);
  // hand-made organogram (owner: built by hand, never pulled from the system, which is often not the real structure)
  const { isAdmin } = useAuth();
  const hasManual = useDbFeature('org_chart_nodes');
  const [nodes, setNodes] = useState<ON[] | null>(null);
  const [editing, setEditing] = useState(false);
  const [edit, setEdit] = useState<(Partial<ON> & { who?: 'person' | 'name' | 'vacant' }) | null>(null);
  const [busy, setBusy] = useState(false);
  const loadNodes = useCallback(async () => {
    const { data, error } = await db.from('org_chart_nodes').select('id,parent_id,title,profile_id,person_name,vacant,color,position').order('position');
    setNodes(error ? [] : (data || []) as ON[]);
  }, []);
  useEffect(() => { if (hasManual) void loadNodes(); }, [hasManual, loadNodes]);
  const manualMode = !!hasManual && !!nodes && nodes.length > 0;
  useEffect(() => {
    void Promise.all([db.from('teams').select('id,name,supervisor_id').order('name'), db.from('supervisor_team_members').select('team_id,member_profile_id')])
      .then(([t, m]) => { setTeams((t.data || []) as Team[]); setTms((m.data || []) as TM[]); }).catch(() => undefined);
  }, []);
  // the stage fills the content area down to the bottom of the main panel
  useLayoutEffect(() => {
    const fitH = () => { const el = stage.current; if (!el) return; const main = el.closest('.ewvon-main') as HTMLElement | null; const bottom = main ? main.getBoundingClientRect().bottom : window.innerHeight; setHeight(Math.max(480, Math.round(bottom - el.getBoundingClientRect().top))); };
    fitH(); window.addEventListener('resize', fitH); return () => window.removeEventListener('resize', fitH);
  }, []);

  const f = q.trim().toLowerCase();
  const tree = useMemo<N>(() => {
    if (manualMode && nodes) {
      const pById = new Map(people.map((p) => [p.id, p]));
      const kidsOf = new Map<string | null, ON[]>();
      for (const n of nodes) { const k = n.parent_id && nodes.some((x) => x.id === n.parent_id) ? n.parent_id : null; const l = kidsOf.get(k) || []; l.push(n); kidsOf.set(k, l); }
      const build = (n: ON, depth: number): N => {
        const p = n.profile_id ? pById.get(n.profile_id) : undefined;
        const who = n.vacant ? 'Vaga em aberto' : p ? pname(p) : (n.person_name || '—');
        const kids = (kidsOf.get(n.id) || []).sort((a, b) => a.position - b.position).map((k) => build(k, depth + 1));
        return { key: `m-${n.id}`, mid: n.id, vacant: n.vacant, lv: depth === 1 ? 'B' : 'C', title: who, lines: [n.title, kids.length ? plural(kids.length, 'pessoa abaixo', 'pessoas abaixo') : ''].filter(Boolean), photo: p?.avatar_url, person: p, tint: n.color || DEPTH_TINT[Math.min(depth, DEPTH_TINT.length - 1)], kids };
      };
      const roots = (kidsOf.get(null) || []).sort((a, b) => a.position - b.position).map((n) => build(n, 1));
      const filled = nodes.filter((n) => !n.vacant && (n.profile_id || n.person_name)).length, vac = nodes.filter((n) => n.vacant).length;
      return { key: 'root', lv: 'A', title: company?.name || 'Empresa', lines: [[plural(nodes.length, 'cargo', 'cargos'), plural(filled, 'pessoa', 'pessoas'), vac ? plural(vac, 'vaga', 'vagas') : ''].filter(Boolean).join(' · '), 'Organograma da empresa'], photo: logo, kids: roots };
    }
    const byUser = new Map(people.filter((p) => p.user_id).map((p) => [p.user_id as string, p]));
    const byId = new Map(people.map((p) => [p.id, p]));
    const allSecs = (sectors || []) as unknown as Sec[];
    const known = new Set(allSecs.map((s) => s.id));
    const sectorOf = (p: Person) => (p.sector_id && known.has(p.sector_id) ? p.sector_id : null);
    // sectors drawn = every sector, except a general sector nobody is in; the count in the company card uses the same list
    const secs = allSecs.filter((s) => !s.is_general || !!s.manager_id || people.some((p) => p.sector_id === s.id))
      .sort((x, y) => Number(!!x.is_general) - Number(!!y.is_general));
    // everyone appears ONCE: a manager (level B photo) or a supervisor (level C photo) is not repeated as a person
    // below, and a person in several teams goes under the first one only
    const manager = new Map<string, Person>();
    for (const s of secs) { const m = s.manager_id ? byId.get(s.manager_id) : undefined; if (m) manager.set(s.id, m); }
    const sup = new Map<string, Person>();
    for (const t of teams) { const p = t.supervisor_id ? byUser.get(t.supervisor_id) : undefined; if (p) sup.set(t.id, p); }
    const placed = new Set<string>([...manager.values(), ...sup.values()].map((p) => p.id));
    const rawMembers = new Map<string, Person[]>();
    for (const m of tms) { if (!m.team_id) continue; const p = byId.get(m.member_profile_id); if (!p) continue; const list = rawMembers.get(m.team_id) || []; if (!list.some((x) => x.id === p.id)) list.push(p); rawMembers.set(m.team_id, list); }
    const teamMem = new Map<string, Person[]>();
    for (const t of teams) { const mem = (rawMembers.get(t.id) || []).filter((p) => !placed.has(p.id)); mem.forEach((p) => placed.add(p.id)); teamMem.set(t.id, mem); }
    // a team hangs under the sector where most of its people are (its supervisor's sector while it has nobody);
    // a team with no sector at all hangs straight under the company — there is no fake "Sem setor" sector
    const teamSector = new Map<string, string | null>();
    for (const t of teams) {
      const count = new Map<string, number>();
      for (const p of rawMembers.get(t.id) || []) { const sid = sectorOf(p); if (sid) count.set(sid, (count.get(sid) || 0) + 1); }
      const best = [...count.entries()].sort((x, y) => y[1] - x[1])[0]?.[0];
      const sp = sup.get(t.id);
      const sid = best || (sp ? sectorOf(sp) : null);
      teamSector.set(t.id, sid && secs.some((s) => s.id === sid) ? sid : null);
    }
    const personNode = (p: Person, sub: string): N => ({ key: `p-${p.id}`, lv: 'D', title: pname(p), lines: [sub], photo: p.avatar_url, person: p, kids: [] });
    const limit = (key: string, list: N[]): N[] => {
      if (f || list.length <= SHOW + 1) return list;
      if (open.has(key)) return [...list, { key: `${key}-less`, lv: 'D', title: '−', lines: [], kids: [], more: { parent: key, count: 0, less: true } }];
      return [...list.slice(0, SHOW), { key: `${key}-more`, lv: 'D', title: `+${list.length - SHOW}`, lines: [], kids: [], more: { parent: key, count: list.length - SHOW } }];
    };
    const teamNode = (t: Team, tint?: string): N => {
      const sp = sup.get(t.id) || null; const mem = teamMem.get(t.id) || []; const key = `t-${t.id}`;
      return { key, lv: 'C', title: t.name, lines: [sp ? `Supervisor(a): ${pname(sp)}` : 'Sem supervisor', plural(mem.length, 'pessoa', 'pessoas')], photo: sp?.avatar_url, tint, person: sp || undefined, kids: limit(key, mem.map((p) => personNode(p, t.name))) };
    };
    const bs: N[] = secs.map((s) => {
      const m = manager.get(s.id) || null;
      const members = people.filter((p) => p.sector_id === s.id);
      const loose = members.filter((p) => !placed.has(p.id)); loose.forEach((p) => placed.add(p.id));
      const key = `s-${s.id}`;
      const tint = s.color || undefined;
      return { key, lv: 'B', title: s.name, lines: [m ? `Gestor(a): ${pname(m)}` : 'Sem gestor definido', plural(members.length, 'pessoa', 'pessoas')], photo: m?.avatar_url, tint, person: m || undefined,
        kids: [...teams.filter((t) => teamSector.get(t.id) === s.id).map((t) => teamNode(t, tint)), ...limit(key, loose.map((p) => personNode(p, s.name)))] };
    });
    // teams without a sector and people without a sector (and in no team) report straight to the company
    const topTeams = teams.filter((t) => !teamSector.get(t.id)).map((t) => teamNode(t));
    const rest = people.filter((p) => !placed.has(p.id)).map((p) => personNode(p, 'Sem setor'));
    const counts = [plural(people.length, 'pessoa', 'pessoas'), plural(secs.length, 'setor', 'setores'), teams.length ? plural(teams.length, 'equipe', 'equipes') : ''].filter(Boolean).join(' · ');
    return { key: 'root', lv: 'A', title: company?.name || 'Empresa', lines: [counts, 'Estrutura da empresa'], photo: logo, kids: [...bs, ...topTeams, ...limit('root', rest)] };
  }, [people, sectors, teams, tms, open, f, company?.name, logo, manualMode, nodes]);

  // zoom with the CSS zoom property (it changes the layout, so the scroll area follows the real size)
  const applyZoom = useCallback((z: number, mode: 'keep' | 'center' | 'center-x') => {
    const sc = scroller.current, cv = canvas.current; if (!sc || !cv) return;
    const z2 = Math.max(0.3, Math.min(1.4, +z.toFixed(2)));
    const cx = (sc.scrollLeft + sc.clientWidth / 2) / Math.max(1, sc.scrollWidth), cy = (sc.scrollTop + sc.clientHeight / 2) / Math.max(1, sc.scrollHeight);
    cv.style.zoom = String(z2); setZoom(z2);
    if (mode === 'keep') { sc.scrollLeft = cx * sc.scrollWidth - sc.clientWidth / 2; sc.scrollTop = cy * sc.scrollHeight - sc.clientHeight / 2; return; }
    sc.scrollLeft = (sc.scrollWidth - sc.clientWidth) / 2;
    if (mode === 'center') sc.scrollTop = (sc.scrollHeight - sc.clientHeight) / 2;
  }, []);
  const fitZoom = useCallback((both: boolean) => {
    const sc = scroller.current, cv = canvas.current; if (!sc || !cv) return null;
    const z = Number(cv.style.zoom || 1) || 1; const r = cv.getBoundingClientRect();
    const zw = (sc.clientWidth - 16) / (r.width / z), zh = (sc.clientHeight - 16) / (r.height / z);
    return Math.min(1, both ? Math.min(zw, zh) : zw);
  }, []);
  // until the person zooms by hand, the chart fits the screen again whenever the data changes (never below 60%)
  useLayoutEffect(() => { if (manual.current) return; const z = fitZoom(true); if (z) applyZoom(Math.max(MIN_AUTO, z), 'center-x'); }, [tree, height, fitZoom, applyZoom]);

  const hit = (n: N) => !!f && (n.title.toLowerCase().includes(f) || (!!n.person && pname(n.person).toLowerCase().includes(f)));
  useEffect(() => {
    if (!f) return;
    const t = window.setTimeout(() => { canvas.current?.querySelector('.oc-hit')?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' }); }, 150);
    return () => window.clearTimeout(t);
  }, [f]);
  const zoomBy = (d: number) => { manual.current = true; applyZoom(zoom + d, 'keep'); };

  // drag the background to move around
  const onDown = (e: RPointerEvent) => { const sc = scroller.current; if (!sc || e.button !== 0 || (e.target as HTMLElement).closest('button,input,.oc-card')) return; drag.current = { x: e.clientX, y: e.clientY, l: sc.scrollLeft, t: sc.scrollTop, id: e.pointerId }; sc.setPointerCapture(e.pointerId); sc.classList.add('drag'); };
  const onMove = (e: RPointerEvent) => { const sc = scroller.current, d = drag.current; if (!sc || !d) return; sc.scrollLeft = d.l - (e.clientX - d.x); sc.scrollTop = d.t - (e.clientY - d.y); };
  const onUp = () => { const sc = scroller.current, d = drag.current; if (sc && d) { try { sc.releasePointerCapture(d.id); } catch { /* already released */ } sc.classList.remove('drag'); } drag.current = null; };

  // ---- hand-made organogram: edit actions ----
  const openEdit = (id: string) => { const n = nodes?.find((x) => x.id === id); if (n) setEdit({ ...n, who: n.vacant ? 'vacant' : n.profile_id ? 'person' : 'name' }); };
  const addBelow = (parent: string | null) => setEdit({ parent_id: parent, title: '', profile_id: null, person_name: '', vacant: false, color: null, who: 'person' });
  const descendants = (id: string): Set<string> => { const out = new Set<string>([id]); let grew = true; while (grew) { grew = false; for (const n of nodes || []) if (n.parent_id && out.has(n.parent_id) && !out.has(n.id)) { out.add(n.id); grew = true; } } return out; };
  const saveEdit = async () => {
    if (!edit || !company?.id) return;
    const title = (edit.title || '').trim();
    if (!title) { toast.error('Informe o cargo ou a área.'); return; }
    if (edit.who === 'person' && !edit.profile_id) { toast.error('Escolha a pessoa ou marque como vaga.'); return; }
    if (edit.who === 'name' && !(edit.person_name || '').trim()) { toast.error('Escreva o nome da pessoa.'); return; }
    const row = { title, parent_id: edit.parent_id || null, profile_id: edit.who === 'person' ? edit.profile_id : null, person_name: edit.who === 'name' ? (edit.person_name || '').trim() : null, vacant: edit.who === 'vacant', color: edit.color || null };
    setBusy(true);
    const siblings = (nodes || []).filter((n) => (n.parent_id || null) === row.parent_id && n.id !== edit.id);
    const { error } = edit.id
      ? await db.from('org_chart_nodes').update(row).eq('id', edit.id)
      : await db.from('org_chart_nodes').insert({ ...row, company_id: company.id, position: siblings.reduce((m, n) => Math.max(m, n.position), -1) + 1 });
    setBusy(false);
    if (error) { toast.error(/abaixo dela mesma/.test(error.message) ? 'Uma caixa não pode ficar abaixo dela mesma.' : 'Não foi possível salvar.'); return; }
    setEdit(null); void loadNodes();
  };
  const remove = async (id: string) => {
    const n = nodes?.find((x) => x.id === id); if (!n) return;
    const below = descendants(id).size - 1;
    if (!(await appConfirm({ title: 'Excluir esta caixa?', message: below ? `As ${below} caixas abaixo dela também serão excluídas.` : 'Ela sai do organograma.', confirmText: 'Excluir', danger: true }))) return;
    const { error } = await db.from('org_chart_nodes').delete().eq('id', id);
    if (error) toast.error('Não foi possível excluir.'); else { setEdit(null); void loadNodes(); }
  };
  const move = async (id: string, dir: -1 | 1) => {
    const n = nodes?.find((x) => x.id === id); if (!n) return;
    const sib = (nodes || []).filter((x) => (x.parent_id || null) === (n.parent_id || null)).sort((a, b) => a.position - b.position);
    const i = sib.findIndex((x) => x.id === id), j = i + dir; if (j < 0 || j >= sib.length) return;
    [sib[i], sib[j]] = [sib[j], sib[i]];
    await Promise.all(sib.map((x, k) => (x.position === k ? null : db.from('org_chart_nodes').update({ position: k }).eq('id', x.id))));
    void loadNodes();
  };
  // starting point taken from the sectors/teams already registered — then everything is edited by hand
  const importFromSystem = async () => {
    if (!company?.id) return;
    if (!(await appConfirm({ title: 'Usar a estrutura cadastrada como ponto de partida?', message: 'Criamos uma caixa por setor (com o gestor), por equipe (com o supervisor) e por pessoa. Depois você ajusta tudo à mão: cargos, quem responde a quem e vagas.', confirmText: 'Criar a partir do sistema' }))) return;
    setBusy(true);
    try {
      const byUser = new Map(people.filter((p) => p.user_id).map((p) => [p.user_id as string, p]));
      const secs = ((sectors || []) as unknown as Sec[]).filter((s) => !s.is_general || people.some((p) => p.sector_id === s.id));
      const used = new Set<string>();
      const L1: Record<string, unknown>[] = [], L2: Record<string, unknown>[] = [], L3: Record<string, unknown>[] = [];
      const secNode = new Map<string, string>();
      secs.forEach((s, i) => { const id = crypto.randomUUID(); secNode.set(s.id, id); if (s.manager_id) used.add(s.manager_id); L1.push({ id, company_id: company.id, parent_id: null, title: s.manager_id ? `Gestor(a) · ${s.name}` : s.name, profile_id: s.manager_id || null, vacant: !s.manager_id, color: /^#[0-9a-fA-F]{6}$/.test(s.color || '') ? s.color : null, position: i }); });
      const teamNode = new Map<string, string>();
      teams.forEach((t, i) => {
        const sup = t.supervisor_id ? byUser.get(t.supervisor_id) : undefined;
        const parent = sup?.sector_id ? secNode.get(sup.sector_id) || null : null;
        const id = crypto.randomUUID(); teamNode.set(t.id, id); if (sup) used.add(sup.id);
        (parent ? L2 : L1).push({ id, company_id: company.id, parent_id: parent, title: sup ? `Supervisor(a) · ${t.name}` : t.name, profile_id: sup?.id || null, vacant: !sup, position: 100 + i });
      });
      const firstTeam = new Map<string, string>();
      for (const m of tms) if (m.team_id && !firstTeam.has(m.member_profile_id)) firstTeam.set(m.member_profile_id, m.team_id);
      people.forEach((p, i) => {
        if (used.has(p.id)) return;
        const tId = firstTeam.get(p.id); const parent = (tId && teamNode.get(tId)) || (p.sector_id && secNode.get(p.sector_id)) || null;
        const row = { company_id: company.id, parent_id: parent, title: 'Colaborador(a)', profile_id: p.id, position: 1000 + i };
        if (!parent) L1.push(row); else if (tId && teamNode.get(tId) && L2.some((r) => r.id === parent)) L3.push(row); else L2.push(row);
      });
      for (const batch of [L1, L2, L3]) { if (!batch.length) continue; const { error } = await db.from('org_chart_nodes').insert(batch); if (error) throw error; }
      toast.success('Pronto! Agora ajuste as caixas em "Editar organograma".'); setEditing(true); void loadNodes();
    } catch { toast.error('Não foi possível criar a partir do sistema.'); }
    setBusy(false);
  };

  const render = (n: N): ReactNode => {
    let body: ReactNode;
    if (n.lv === 'D') {
      const more = n.more;
      body = more
        ? <button type="button" className="oc-person oc-more" onClick={() => setOpen((s) => { const x = new Set(s); if (more.less) x.delete(more.parent); else x.add(more.parent); return x; })} aria-label={more.less ? 'Mostrar menos pessoas' : `Mostrar mais ${more.count} pessoas`}>
            <span className="oc-ring"><span className="oc-ph">{n.title}</span></span><span className="oc-nm">{more.less ? 'Ver menos' : 'Ver todos'}</span>
          </button>
        : <button type="button" className={`oc-person${hit(n) ? ' oc-hit' : ''}`} onClick={() => n.person && setPreview(n.person.id)} title={n.title}>
            <span className="oc-ring"><Photo src={n.photo} label={n.title} /></span>
            <span className="oc-nm">{n.title}</span>
            <span className="oc-sm">{n.lines[0]}</span>
          </button>;
    } else {
      const person = n.person;
      const mid = n.mid;
      const click = editing && mid ? () => openEdit(mid) : person ? () => setPreview(person.id) : undefined;
      body = (
        <div className={`oc-card lv-${n.lv.toLowerCase()}${hit(n) ? ' oc-hit' : ''}${click ? ' oc-click' : ''}${n.vacant ? ' oc-vac' : ''}`} style={mid ? ({ ['--c' as string]: n.tint, ['--t' as string]: n.tint }) : undefined} onClick={click} role={click ? 'button' : undefined} tabIndex={click ? 0 : undefined} onKeyDown={(e) => { if (click && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); click(); } }} title={editing && mid ? 'Editar caixa' : person ? `Ver perfil de ${pname(person)}` : undefined}>
          {manualMode ? null : <span className="oc-tag">Nível {n.lv}</span>}
          {n.lv !== 'A' ? <span className="oc-av"><Photo src={n.photo} label={person ? pname(person) : n.title} tint={n.tint} /></span> : null}
          <span className="oc-tx"><span className="oc-ti">{n.title}</span>{n.lines.map((l, i) => <span key={i} className="oc-sm">{l}</span>)}</span>
        </div>
      );
    }
    const tools = editing && manualMode && isAdmin ? (
      <div className="oc-edit" onClick={(e) => e.stopPropagation()}>
        <button type="button" title="Adicionar caixa abaixo" aria-label="Adicionar caixa abaixo" onClick={() => addBelow(n.mid || null)}><UserPlus size={14} /></button>
        {n.mid ? <>
          <button type="button" title="Editar" aria-label="Editar" onClick={() => openEdit(n.mid!)}><Pencil size={14} /></button>
          <button type="button" title="Mover para a esquerda" aria-label="Mover para a esquerda" onClick={() => void move(n.mid!, -1)}><ArrowLeft size={14} /></button>
          <button type="button" title="Mover para a direita" aria-label="Mover para a direita" onClick={() => void move(n.mid!, 1)}><ArrowRight size={14} /></button>
          <button type="button" className="del" title="Excluir" aria-label="Excluir" onClick={() => void remove(n.mid!)}><Trash2 size={14} /></button>
        </> : null}
      </div>
    ) : null;
    return <li key={n.key}>{n.lv === 'A' ? <><div className="oc-top"><Photo src={n.photo} label={n.title} tint="var(--oc-a)" /></div>{body}</> : body}{tools}{n.kids.length ? <ul>{n.kids.map(render)}</ul> : null}</li>;
  };

  return (
    <div ref={stage} className="oc-stage" style={{ height }}>
      <div className="oc-tools" role="toolbar" aria-label="Organograma">
        <button type="button" onClick={() => zoomBy(-0.1)} aria-label="Diminuir" title="Diminuir"><Minus className="h-4 w-4" /></button>
        <button type="button" onClick={() => { manual.current = true; applyZoom(1, 'keep'); }} aria-label="Tamanho real" title="Tamanho real">{Math.round(zoom * 100)}%</button>
        <button type="button" onClick={() => zoomBy(0.1)} aria-label="Aumentar" title="Aumentar"><Plus className="h-4 w-4" /></button>
        <button type="button" onClick={() => { manual.current = true; const z = fitZoom(true); if (z) applyZoom(z, 'center'); }} aria-label="Ajustar à tela" title="Ver o organograma inteiro"><Maximize2 className="h-4 w-4" /></button>
        <span className="oc-find"><Search className="h-4 w-4" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar pessoa ou cargo" aria-label="Buscar no organograma" /></span>
        {manualMode && isAdmin ? <button type="button" className={editing ? 'oc-on' : ''} onClick={() => setEditing((v) => !v)}><Pencil className="h-4 w-4" />{editing ? 'Concluir edição' : 'Editar organograma'}</button> : null}
      </div>
      {hasManual && nodes && !nodes.length ? (
        <div className="oc-empty">
          <b>{isAdmin ? 'Monte o organograma da empresa' : 'O organograma ainda não foi montado'}</b>
          <span>{isAdmin ? 'Crie uma caixa para cada cargo e diga a quem ela responde. Você pode começar do zero ou usar os setores e equipes cadastrados como ponto de partida e depois ajustar à mão.' : 'Quando o administrador montar o organograma, ele aparece aqui.'}</span>
          {isAdmin ? <div className="oc-empty-a">
            <Button onClick={() => { setEditing(true); addBelow(null); }} disabled={busy}><Plus className="mr-1.5 h-4 w-4" />Começar do zero</Button>
            <Button variant="outline" onClick={() => void importFromSystem()} disabled={busy}>{busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}Usar setores e equipes como ponto de partida</Button>
          </div> : null}
        </div>
      ) : null}
      <div ref={scroller} className="oc-scroll" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <div ref={canvas} className="oc-canvas">
          {hasManual && nodes && !nodes.length ? null : hasManual && !nodes ? null : <ul className="oc-tree">{render(tree)}</ul>}
          {hasManual ? null : <div className="oc-legend">
            <span><i style={{ background: 'var(--oc-a)' }} />Nível A · empresa</span>
            <span><i style={{ background: 'var(--oc-b)' }} />Nível B · setores e gestores</span>
            <span><i style={{ background: 'var(--oc-c)' }} />Nível C · equipes e supervisores</span>
            <span><i style={{ background: 'var(--oc-d)' }} />Nível D · pessoas</span>
          </div>}
        </div>
      </div>
      <Dialog open={!!edit} onOpenChange={(o) => { if (!o && !busy) setEdit(null); }}>
        <DialogContent className="flex max-w-md flex-col max-md:max-h-[88vh]">
          <DialogHeader><DialogTitle>{edit?.id ? 'Editar caixa' : 'Nova caixa'}</DialogTitle><DialogDescription>Cada caixa é um cargo do organograma e quem o ocupa.</DialogDescription></DialogHeader>
          {edit ? <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto pr-1">
            <div><label className="mb-1.5 block text-xs font-semibold" htmlFor="oc-t">Cargo ou área</label><Input id="oc-t" value={edit.title || ''} maxLength={120} placeholder="Ex.: Diretor financeiro, Analista de DP" onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold">Quem ocupa</label>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {([['person', 'Colaborador do sistema'], ['name', 'Outro nome'], ['vacant', 'Vaga em aberto']] as const).map(([k, l]) => <button key={k} type="button" className="ui-chip" aria-pressed={edit.who === k} onClick={() => setEdit({ ...edit, who: k })}>{l}</button>)}
              </div>
              {edit.who === 'person' ? <Sel className="ui-sel w-full" value={edit.profile_id || ''} onChange={(e) => setEdit({ ...edit, profile_id: e.target.value || null })} aria-label="Pessoa"><option value="">Escolha a pessoa</option>{people.map((p) => <option key={p.id} value={p.id}>{pname(p)}</option>)}</Sel>
                : edit.who === 'name' ? <Input value={edit.person_name || ''} maxLength={120} placeholder="Nome de quem ocupa o cargo" onChange={(e) => setEdit({ ...edit, person_name: e.target.value })} />
                : <p className="text-xs text-muted-foreground">A caixa aparece como “Vaga em aberto”.</p>}
            </div>
            <div><label className="mb-1.5 block text-xs font-semibold">Responde a</label>
              <Sel className="ui-sel w-full" value={edit.parent_id || ''} onChange={(e) => setEdit({ ...edit, parent_id: e.target.value || null })} aria-label="Responde a">
                <option value="">Ninguém (topo do organograma)</option>
                {(nodes || []).filter((n) => !edit.id || !descendants(edit.id).has(n.id)).map((n) => { const p = n.profile_id ? people.find((x) => x.id === n.profile_id) : undefined; return <option key={n.id} value={n.id}>{n.title} — {n.vacant ? 'vaga' : p ? pname(p) : n.person_name || ''}</option>; })}
              </Sel>
            </div>
            <div><label className="mb-1.5 block text-xs font-semibold">Cor</label>
              <div className="flex flex-wrap gap-2">{[null, ...SWATCHES].map((c) => <span key={c || 'auto'} role="radio" aria-checked={(edit.color || null) === c} tabIndex={0} title={c ? c : 'Automática (pelo nível)'} onClick={() => setEdit({ ...edit, color: c })} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setEdit({ ...edit, color: c }); }} className="oc-sw" style={{ background: c || 'conic-gradient(#158a8c 0 33%,#43a047 0 66%,#f3b200 0)' }} />)}</div>
            </div>
          </div> : null}
          <DialogFooter>
            {edit?.id ? <Button variant="outline" onClick={() => void remove(edit.id!)} disabled={busy}><Trash2 className="mr-1.5 h-4 w-4" />Excluir</Button> : null}
            <span className="flex-1" />
            <Button variant="outline" onClick={() => setEdit(null)} disabled={busy}>Cancelar</Button>
            <Button onClick={() => void saveEdit()} disabled={busy}>{busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {preview ? <UserPreviewDialog open onOpenChange={(o) => { if (!o) setPreview(null); }} profileId={preview} userId="" /> : null}
    </div>
  );
}
