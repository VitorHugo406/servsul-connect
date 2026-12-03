import { Snowfall } from '@/components/seasonal/Snowfall';
import { seasonTheme } from '@/lib/season';
import { useShellLook } from '@/lib/shellLook';
import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Activity, ArrowRight, ArrowUpRight, Bell, Cake,
  CheckCircle2, CircleDashed, Clock3, MessageSquare, Plus, Sparkles,
  TrendingUp, ListTodo, CalendarDays, ChevronRight, SlidersHorizontal,
} from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Switch } from '@/components/ui/switch';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from 'recharts';
import { format, subDays, startOfDay, isSameDay, isToday } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useBirthdays } from '@/hooks/useData';
import { useTodayMessages } from '@/hooks/useTodayMessages';
import { useAnnouncements } from '@/hooks/useAnnouncements';
import { supabase } from '@/integrations/supabase/client';

interface HomeSectionProps {
  onNavigate: (section: string) => void;
}

type TaskRow = {
  status: string | null;
  created_at: string | null;
  completed_at: string | null;
  due_date: string | null;
  is_archived: boolean | null;
};

type MessageRow = { created_at: string | null };

const chartTooltipStyle = {
  borderRadius: 16,
  border: '1px solid rgba(228,228,231,.9)',
  background: 'rgba(255,255,255,.96)',
  boxShadow: '0 12px 35px rgba(0,0,0,.07)',
  fontSize: 12,
};

const statusLabels: Record<string, string> = {
  todo: 'A fazer',
  pending: 'Pendente',
  in_progress: 'Em andamento',
  doing: 'Em andamento',
  done: 'Concluída',
  completed: 'Concluída',
  review: 'Em revisão',
  blocked: 'Bloqueada',
};

const statusColors = ['#3b82f6', '#f59e0b', '#22c55e', '#8b5cf6', '#ef4444', '#14b8a6'];
/** Meaningful color per task column/status name (done = green, doing = blue, to do = amber…). */
function statusColorFor(name: string, index: number) {
  const n = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (/conclu|feito|finaliz|done|entreg|complet/.test(n)) return '#22c55e';
  if (/andamento|fazendo|progress|execu|doing/.test(n)) return '#3b82f6';
  if (/atras|bloque|impedi|late|blocked/.test(n)) return '#ef4444';
  if (/revis|valid|aprova|review|teste/.test(n)) return '#8b5cf6';
  if (/fazer|pendente|backlog|todo|novo|aberto|aguard/.test(n)) return '#f59e0b';
  return statusColors[index % statusColors.length];
}

export function HomeSection({ onNavigate }: HomeSectionProps) {
  const [season] = useState(() => seasonTheme());
  const shellBg = useShellLook().effective; // the shell already snows behind everything when its seasonal background is on
  const { profile, sector } = useAuth();
  const { todayMessages } = useTodayMessages();
  const { announcements } = useAnnouncements();
  const { birthdayPeople } = useBirthdays();
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [messageHistory, setMessageHistory] = useState<MessageRow[]>([]);
  const [loadingMetrics, setLoadingMetrics] = useState(true);
  // "Sua atividade" settings (owner 03/12/2026: the comparison lives here, behind one adjust icon)
  const [cmp, setCmpState] = useState<{ days: number; prev: boolean; msgs: boolean; tasks: boolean }>(() => {
    try { const v = JSON.parse(localStorage.getItem('ewvon:home-activity') || 'null'); if (v && [7, 14, 30].includes(v.days)) return { days: v.days, prev: !!v.prev, msgs: v.msgs !== false, tasks: v.tasks !== false }; } catch { /* ignore */ }
    return { days: 7, prev: false, msgs: true, tasks: true };
  });
  const setCmp = (p: Partial<typeof cmp>) => setCmpState((c) => { const n = { ...c, ...p }; if (!n.msgs && !n.tasks) n.msgs = true; try { localStorage.setItem('ewvon:home-activity', JSON.stringify(n)); } catch { /* ignore */ } return n; });

  useEffect(() => {
    if (!profile?.id) {
      setLoadingMetrics(false);
      return;
    }

    let cancelled = false;
    const loadMetrics = async () => {
      setLoadingMetrics(true);
      const since = startOfDay(subDays(new Date(), cmp.days * 2 - 1)).toISOString();
      const [taskResult, sectorMessages, directMessages] = await Promise.all([
        supabase
          .from('tasks')
          .select('status, created_at, completed_at, due_date, is_archived')
          .eq('assigned_to', profile.id)
          .eq('is_archived', false),
        supabase
          .from('messages')
          .select('created_at')
          .eq('author_id', profile.id)
          .gte('created_at', since),
        supabase
          .from('direct_messages')
          .select('created_at')
          .eq('sender_id', profile.id)
          .gte('created_at', since),
      ]);

      if (cancelled) return;
      setTasks((taskResult.data || []) as TaskRow[]);
      setMessageHistory([
        ...((sectorMessages.data || []) as MessageRow[]),
        ...((directMessages.data || []) as MessageRow[]),
      ]);
      setLoadingMetrics(false);
    };

    void loadMetrics();
    return () => { cancelled = true; };
  }, [profile?.id, cmp.days]);

  const displayName = profile?.display_name || profile?.name || 'Usuário';
  const initials = displayName.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase();
  const todayStart = startOfDay(new Date());
  const tasksToday = tasks.filter((task) => task.created_at && new Date(task.created_at) >= todayStart);
  const completedToday = tasks.filter((task) => task.completed_at && new Date(task.completed_at) >= todayStart).length;
  const curStart = startOfDay(subDays(new Date(), cmp.days - 1));
  const prevStart = startOfDay(subDays(new Date(), cmp.days * 2 - 1));
  const inCur = (d?: string | null) => !!d && new Date(d) >= curStart;
  const inPrev = (d?: string | null) => !!d && new Date(d) >= prevStart && new Date(d) < curStart;
  const completedLast7 = tasks.filter((task) => inCur(task.completed_at)).length;
  const completedPrev = tasks.filter((task) => inPrev(task.completed_at)).length;
  const openTasks = tasks.filter((task) => !task.completed_at && !['done', 'completed'].includes((task.status || '').toLowerCase()));
  const todayBirthdays = birthdayPeople.filter((person) => person.isToday);
  const visibleBirthdays = birthdayPeople.slice(0, 4);
  const latestAnnouncement = announcements[0];

  // Task status is the board column id: show the column title instead of the raw id.
  const [columnNames, setColumnNames] = useState<Record<string, string>>({});
  useEffect(() => {
    const ids = Array.from(new Set(tasks.map((t) => t.status).filter((v): v is string => !!v && /^[0-9a-f-]{36}$/i.test(v))));
    if (!ids.length) return;
    let alive = true;
    void (supabase as any).from('task_board_columns').select('id,title').in('id', ids).then(({ data }: { data: { id: string; title: string }[] | null }) => {
      if (alive && data) setColumnNames(Object.fromEntries(data.map((c) => [c.id, c.title])));
    });
    return () => { alive = false; };
  }, [tasks]);

  const taskStatusData = useMemo(() => {
    const counts = new Map<string, number>();
    tasks.forEach((task) => {
      const status = /^[0-9a-f-]{36}$/i.test(task.status || '') ? (task.status as string) : (task.status || 'pending').toLowerCase();
      counts.set(status, (counts.get(status) || 0) + 1);
    });
    return Array.from(counts.entries()).map(([status, value], index) => {
      const name = columnNames[status] || statusLabels[status] || (/^[0-9a-f-]{36}$/i.test(status) ? 'Coluna' : status.replace(/_/g, ' '));
      return { name, value, fill: statusColorFor(name, index) };
    }).sort((a, b) => b.value - a.value).slice(0, 5);
  }, [tasks, columnNames]);

  const activityData = useMemo(() => Array.from({ length: cmp.days }, (_, index) => {
    const day = startOfDay(subDays(new Date(), cmp.days - 1 - index));
    const pday = subDays(day, cmp.days);
    const cnt = (d: Date) => ({
      m: messageHistory.filter((message) => message.created_at && isSameDay(new Date(message.created_at), d)).length,
      t: tasks.filter((task) => task.completed_at && isSameDay(new Date(task.completed_at), d)).length,
    });
    const c = cnt(day); const p = cnt(pday);
    return {
      day: cmp.days === 7 ? format(day, 'EEE', { locale: ptBR }).replace('.', '') : format(day, 'dd/MM', { locale: ptBR }),
      fullDate: format(day, 'dd/MM', { locale: ptBR }) + (cmp.prev ? ` (vs ${format(pday, 'dd/MM', { locale: ptBR })})` : ''),
      mensagens: c.m, tarefas: c.t, mensagensAnt: p.m, tarefasAnt: p.t,
    };
  }), [messageHistory, tasks, cmp.days, cmp.prev]);

  const totalMessages7 = messageHistory.filter((m) => inCur(m.created_at)).length;
  const totalMessagesPrev = messageHistory.filter((m) => inPrev(m.created_at)).length;
  const delta = (a: number, b: number) => { if (!cmp.prev) return null; const d = b ? Math.round(((a - b) / b) * 100) : (a ? 100 : 0); return <span className={'ml-1.5 align-middle text-[11px] font-semibold ' + (d > 0 ? 'text-emerald-600' : d < 0 ? 'text-red-500' : 'text-zinc-400')}>{d > 0 ? '+' : ''}{d}%</span>; };
  const completionRate = tasks.length ? Math.round((tasks.filter((task) => task.completed_at || ['done', 'completed'].includes((task.status || '').toLowerCase())).length / tasks.length) * 100) : 0;

  const metrics = [
    { label: 'Mensagens hoje', value: todayMessages, icon: MessageSquare, note: 'Enviadas por você', section: 'chat' },
    { label: 'Tarefas hoje', value: tasksToday.length, icon: ListTodo, note: 'Atividades criadas hoje' },
    { label: 'Concluídas hoje', value: completedToday, icon: CheckCircle2, note: 'Tarefas finalizadas hoje' },
    { label: 'Avisos publicados', value: announcements.length, icon: Bell, note: 'Disponíveis para você', section: 'announcements' },
  ];

  return (
    <div className="ewvon-home relative isolate mx-auto w-full max-w-[1680px] space-y-4 p-3 sm:p-5 lg:p-6">
      {/* Seasonal theme (src/lib/season.ts): a few faint pieces behind the cards */}
      {season && shellBg !== 'season' ? <Snowfall subtle kind={season.home.kind} count={Math.round(season.home.count * 1.4)} colors={season.colors} /> : null}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="ewvon-desktop-hero ewvon-glass-panel relative overflow-hidden rounded-[24px] border border-white/80 p-4 shadow-[0_12px_45px_rgba(24,24,27,0.045)] sm:p-5"
      >
        <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-zinc-200/50 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 left-1/3 h-48 w-48 rounded-full bg-zinc-100 blur-3xl" />
        <div className="relative flex flex-col justify-between gap-6 xl:flex-row xl:items-center">
          <div className="flex min-w-0 items-center gap-4">
            <Avatar className="h-14 w-14 border border-white shadow-sm ring-4 ring-zinc-100 sm:h-[68px] sm:w-[68px]">
              <AvatarImage src={profile?.avatar_url || ''} />
              <AvatarFallback className="bg-zinc-900 text-lg font-semibold text-white">{initials}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium uppercase tracking-[.16em] text-zinc-500">Seu espaço de trabalho</span>
                <span className="h-1 w-1 rounded-full bg-zinc-300" />
                <span className="text-xs text-zinc-500">{format(new Date(), "EEEE, d 'de' MMMM", { locale: ptBR })}</span>
              </div>
              <h1 className="truncate text-2xl font-semibold tracking-tight text-zinc-950 sm:text-3xl">Olá, {displayName.split(' ')[0]}</h1>
              <p className="mt-1 text-sm text-zinc-500">Aqui está o resumo atualizado da sua rotina.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {sector?.name && <Badge className="rounded-full border border-zinc-200 bg-white/80 px-3 py-1 text-zinc-700 shadow-none hover:bg-white">{sector.name}</Badge>}
                <Badge variant="outline" className="rounded-full border-zinc-200 bg-white/60 px-3 py-1 text-zinc-500">Visão pessoal</Badge>
              </div>
            </div>
          </div>
        </div>
      </motion.section>

      <nav aria-label="Atalhos mobile" className="ewvon-mobile-shortcuts">
        <button type="button" onClick={() => onNavigate('chat')}><MessageSquare className="h-4 w-4" /><span>Chat</span><ArrowUpRight className="ml-auto h-3.5 w-3.5" /></button>
        <button type="button" onClick={() => onNavigate('announcements')}><Bell className="h-4 w-4" /><span>Avisos</span><ArrowUpRight className="ml-auto h-3.5 w-3.5" /></button>
        <button type="button" onClick={() => onNavigate('birthdays')}><Cake className="h-4 w-4" /><span>Aniversariantes</span><ArrowUpRight className="ml-auto h-3.5 w-3.5" /></button>
      </nav>

      <section className="ewvon-mobile-dashboard" aria-label="Resumo mobile">
        <div className="ewvon-mobile-welcome">
          <div><span className="ewvon-mobile-eyebrow">{format(new Date(), "EEEE, d 'de' MMMM", { locale: ptBR })}</span><h2>Seu dia, em resumo.</h2><p>O que está acontecendo na sua equipe.</p></div>
          <Avatar className="h-11 w-11 border border-white shadow-sm"><AvatarImage src={profile?.avatar_url || ''} /><AvatarFallback className="bg-zinc-900 text-sm font-semibold text-white">{initials}</AvatarFallback></Avatar>
        </div>
        <div className="ewvon-mobile-kpis" aria-label="Indicadores">
          <article><span>Mensagens hoje</span><strong>{todayMessages}</strong><small>Enviadas por você</small></article>
          <article><span>Tarefas abertas</span><strong>{loadingMetrics ? '—' : openTasks.length}</strong><small>Em andamento</small></article>
          <article><span>Concluídas hoje</span><strong>{loadingMetrics ? '—' : completedToday}</strong><small>Finalizadas</small></article>
        </div>
        <div className="ewvon-mobile-section-heading"><div><span>SEU PAINEL</span><h3>Visão da semana</h3></div><span className="ewvon-mobile-period">7 dias</span></div>
        <div className="ewvon-mobile-carousel" aria-label="Gráficos do painel, deslize para navegar">
          <article className="ewvon-mobile-chart-card">
            <div className="ewvon-mobile-card-title"><span>Atividade</span><small>Mensagens e tarefas</small></div>
            <div className="h-[185px] w-full"><ResponsiveContainer width="100%" height="100%"><AreaChart data={activityData} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}><defs><linearGradient id="ewvonMobileMessages" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#27272a" stopOpacity={0.16}/><stop offset="100%" stopColor="#27272a" stopOpacity={0.01}/></linearGradient></defs><CartesianGrid vertical={false} stroke="#e4e4e7" strokeDasharray="3 5"/><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#a1a1aa', fontSize: 10 }}/><YAxis axisLine={false} tickLine={false} tick={{ fill: '#a1a1aa', fontSize: 10 }} allowDecimals={false}/><Tooltip contentStyle={chartTooltipStyle} labelFormatter={(_, payload) => payload?.[0]?.payload?.fullDate || ''}/><Area type="monotone" dataKey="mensagens" name="Mensagens" stroke="#27272a" strokeWidth={2.5} fill="url(#ewvonMobileMessages)"/><Area type="monotone" dataKey="tarefas" name="Tarefas concluídas" stroke="#a1a1aa" strokeWidth={2.5} fill="transparent"/></AreaChart></ResponsiveContainer></div>
            <div className="ewvon-mobile-chart-footer"><span><i className="ewvon-dot dark" />Mensagens</span><span><i className="ewvon-dot light" />Tarefas concluídas</span></div>
          </article>
          <article className="ewvon-mobile-chart-card">
            <div className="ewvon-mobile-card-title"><span>Tarefas por status</span><small>Distribuição atual</small></div>
            {taskStatusData.length ? <><div className="relative mx-auto h-[185px] w-full max-w-[250px]"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={taskStatusData} dataKey="value" nameKey="name" innerRadius={54} outerRadius={76} paddingAngle={3} stroke="none" cornerRadius={5}>{taskStatusData.map((entry,index)=><Cell key={entry.name} fill={entry.fill || statusColors[index % statusColors.length]} />)}</Pie><Tooltip contentStyle={chartTooltipStyle}/></PieChart></ResponsiveContainer><div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><strong className="text-3xl font-semibold text-zinc-900">{loadingMetrics ? '—' : tasks.length}</strong><span className="text-[11px] text-zinc-400">tarefas</span></div></div><div className="ewvon-mobile-status-list">{taskStatusData.slice(0,4).map(item=><span key={item.name}><i style={{backgroundColor:item.fill}}/>{item.name}<b>{item.value}</b></span>)}</div></> : <p className="ewvon-mobile-empty">{loadingMetrics ? 'Carregando indicadores…' : 'Nenhuma tarefa para exibir.'}</p>}
          </article>
        </div>
        <div className="ewvon-mobile-section-heading"><div><span>ATUALIZAÇÕES</span><h3>Da sua equipe</h3></div></div>
        <div className="ewvon-mobile-updates">
          <button type="button" onClick={() => onNavigate('announcements')} className="ewvon-mobile-update">
            <span className="ewvon-mobile-update-icon"><Bell className="h-[18px] w-[18px]"/></span><span className="ewvon-mobile-update-copy"><strong>Último aviso</strong><small>{latestAnnouncement?.title || 'Nenhum aviso publicado'}</small>{latestAnnouncement?.content && <small className="ewvon-mobile-update-detail">{latestAnnouncement.content}</small>}</span><ChevronRight className="h-4 w-4 text-zinc-400"/>
          </button>
          <button type="button" onClick={() => onNavigate('birthdays')} className="ewvon-mobile-update">
            <span className="ewvon-mobile-update-icon"><Cake className="h-[18px] w-[18px]"/></span><span className="ewvon-mobile-update-copy"><strong>Aniversariantes</strong><small>{todayBirthdays.length ? `${todayBirthdays.length} pessoa(s) fazem aniversário hoje` : `${birthdayPeople.length} pessoa(s) na lista deste mês`}</small></span><ChevronRight className="h-4 w-4 text-zinc-400"/>
          </button>
        </div>
        <p className="ewvon-mobile-footnote"><Activity className="h-3.5 w-3.5"/> Dados atualizados ao abrir o painel</p>
      </section>

      <section aria-label="Indicadores principais" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric, index) => {
          const Icon = metric.icon;
          return (
            <motion.button
              key={metric.label}
              type="button"
              onClick={() => metric.section && onNavigate(metric.section)}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.045, duration: 0.25 }}
              className="ewvon-glass-card group min-w-0 rounded-[22px] border border-white/90 p-4 text-left shadow-[0_6px_24px_rgba(24,24,27,0.035)] transition duration-200 hover:-translate-y-0.5 hover:border-zinc-200 hover:shadow-[0_12px_32px_rgba(24,24,27,0.07)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl border border-zinc-200/80 bg-white/80 text-zinc-700 shadow-sm"><Icon className="h-[18px] w-[18px]" strokeWidth={1.8} /></span>
                <span className="rounded-full border border-zinc-200/80 bg-white/65 p-2 text-zinc-400 transition group-hover:text-zinc-800"><ArrowUpRight className="h-3.5 w-3.5" /></span>
              </div>
              <div className="mt-5 flex items-end justify-between gap-2">
                <div>
                  <p className="text-sm text-zinc-500">{metric.label}</p>
                  <p className="mt-1 text-3xl font-semibold tracking-tight text-zinc-950">{loadingMetrics && metric.label !== 'Mensagens hoje' && metric.label !== 'Avisos publicados' ? <span className="inline-block h-8 w-10 animate-pulse rounded-lg bg-zinc-200" /> : metric.value}</p>
                </div>
                {'alert' in metric && metric.alert && <span className="mb-1 rounded-full border border-zinc-300 bg-zinc-100 px-2.5 py-1 text-[11px] font-medium text-zinc-700">Atenção</span>}
              </div>
              <p className="mt-2 text-xs text-zinc-400">{metric.note}</p>
            </motion.button>
          );
        })}
      </section>

      <section className="ewvon-dashboard-panels grid grid-cols-1 gap-3 xl:grid-cols-12">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }} className="ewvon-glass-panel rounded-[20px] border border-white/90 p-4 shadow-[0_8px_30px_rgba(24,24,27,0.035)] sm:p-5 xl:col-span-8">
          <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-100 text-zinc-700"><TrendingUp className="h-4 w-4" /></span><h2 className="font-semibold tracking-tight text-zinc-900">Sua atividade</h2></div>
              <p className="mt-1 pl-10 text-sm text-zinc-500">Mensagens enviadas e tarefas concluídas · {cmp.days} dias{cmp.prev ? ' · tracejado = período anterior' : ''}</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="rounded-full border-zinc-200 bg-white/70 text-zinc-500">Últimos {cmp.days} dias</Badge>
              <Popover>
                <PopoverTrigger asChild>
                  <button type="button" aria-label="Ajustar gráfico e comparação" title="Ajustar gráfico e comparação" className="flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 bg-white/70 text-zinc-500 hover:bg-white hover:text-zinc-900"><SlidersHorizontal className="h-4 w-4" /></button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-64 rounded-2xl p-3">
                  <p className="mb-1.5 text-xs font-semibold text-muted-foreground">Período</p>
                  <div className="mb-3 flex gap-1.5">{[7, 14, 30].map((d) => <button key={d} type="button" className="ui-chip flex-1" aria-pressed={cmp.days === d} onClick={() => setCmp({ days: d })}>{d} dias</button>)}</div>
                  <label className="mb-3 flex items-center justify-between gap-3 text-sm"><span><b className="font-medium">Comparar com o período anterior</b><span className="block text-xs text-muted-foreground">Os {cmp.days} dias antes, em linha tracejada</span></span><Switch checked={cmp.prev} onCheckedChange={(v) => setCmp({ prev: v })} /></label>
                  <p className="mb-1.5 text-xs font-semibold text-muted-foreground">Mostrar</p>
                  <div className="flex gap-1.5"><button type="button" className="ui-chip flex-1" aria-pressed={cmp.msgs} onClick={() => setCmp({ msgs: !cmp.msgs })}>Mensagens</button><button type="button" className="ui-chip flex-1" aria-pressed={cmp.tasks} onClick={() => setCmp({ tasks: !cmp.tasks })}>Tarefas</button></div>
                </PopoverContent>
              </Popover>
            </div>
          </div>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={activityData} margin={{ top: 8, right: 4, left: -22, bottom: 0 }}>
                <defs>
                  <linearGradient id="ewvonMessagesFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#52525b" stopOpacity={0.18} /><stop offset="100%" stopColor="#52525b" stopOpacity={0.01} /></linearGradient>
                  <linearGradient id="ewvonTasksFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#a1a1aa" stopOpacity={0.2} /><stop offset="100%" stopColor="#a1a1aa" stopOpacity={0.02} /></linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="#e4e4e7" strokeDasharray="3 5" />
                <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#a1a1aa', fontSize: 11 }} dy={8} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#a1a1aa', fontSize: 11 }} allowDecimals={false} />
                <Tooltip contentStyle={chartTooltipStyle} labelFormatter={(_, payload) => payload?.[0]?.payload?.fullDate || ''} />
                {cmp.msgs ? <Area type="monotone" dataKey="mensagens" name="Mensagens" stroke="#52525b" strokeWidth={2.5} fill="url(#ewvonMessagesFill)" activeDot={{ r: 4, strokeWidth: 0 }} /> : null}
                {cmp.tasks ? <Area type="monotone" dataKey="tarefas" name="Tarefas concluídas" stroke="#a1a1aa" strokeWidth={2.5} fill="url(#ewvonTasksFill)" activeDot={{ r: 4, strokeWidth: 0 }} /> : null}
                {cmp.prev && cmp.msgs ? <Area type="monotone" dataKey="mensagensAnt" name="Mensagens (anterior)" stroke="#52525b" strokeOpacity={0.5} strokeWidth={1.6} strokeDasharray="5 5" fill="transparent" activeDot={false} /> : null}
                {cmp.prev && cmp.tasks ? <Area type="monotone" dataKey="tarefasAnt" name="Tarefas (anterior)" stroke="#a1a1aa" strokeOpacity={0.6} strokeWidth={1.6} strokeDasharray="5 5" fill="transparent" activeDot={false} /> : null}
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 flex flex-wrap gap-5 border-t border-zinc-100 pt-4">
            <div><p className="text-xs text-zinc-400">Mensagens no período</p><p className="mt-1 text-lg font-semibold text-zinc-900">{loadingMetrics ? '—' : totalMessages7}{loadingMetrics ? null : delta(totalMessages7, totalMessagesPrev)}</p></div>
            <div><p className="text-xs text-zinc-400">Tarefas concluídas</p><p className="mt-1 text-lg font-semibold text-zinc-900">{loadingMetrics ? '—' : completedLast7}{loadingMetrics ? null : delta(completedLast7, completedPrev)}</p></div>
            <div><p className="text-xs text-zinc-400">Conclusão das tarefas</p><p className="mt-1 text-lg font-semibold text-zinc-900">{loadingMetrics ? '—' : `${completionRate}%`}</p></div>
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.18 }} className="ewvon-glass-panel rounded-[20px] border border-white/90 p-5 shadow-[0_8px_30px_rgba(24,24,27,0.035)] sm:p-6 xl:col-span-4">
          <div className="flex items-start justify-between gap-3">
            <div><div className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-100 text-zinc-700"><CircleDashed className="h-4 w-4" /></span><h2 className="font-semibold tracking-tight text-zinc-900">Tarefas por status</h2></div><p className="mt-1 pl-10 text-sm text-zinc-500">Distribuição atual</p></div>
            <button type="button" aria-label="Distribuição das tarefas" className="rounded-full border border-zinc-200 bg-white/70 p-2 text-zinc-500 hover:bg-white hover:text-zinc-900"><ChevronRight className="h-4 w-4" /></button>
          </div>
          {taskStatusData.length ? (
            <>
              <div className="relative mx-auto mt-2 h-[178px] w-full max-w-[250px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={taskStatusData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={78} paddingAngle={3} stroke="none" cornerRadius={5}>
                      {taskStatusData.map((entry, index) => <Cell key={entry.name} fill={entry.fill || statusColors[index % statusColors.length]} />)}
                    </Pie>
                    <Tooltip contentStyle={chartTooltipStyle} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><span className="text-3xl font-semibold tracking-tight text-zinc-900">{loadingMetrics ? '—' : tasks.length}</span><span className="text-[11px] text-zinc-400">tarefas</span></div>
              </div>
              <div className="mt-1 space-y-2">
                {taskStatusData.slice(0, 4).map((item) => (
                  <div key={item.name} className="flex items-center justify-between gap-3 text-sm"><span className="flex min-w-0 items-center gap-2 text-zinc-500"><span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: item.fill }} /><span className="truncate">{item.name}</span></span><span className="font-medium tabular-nums text-zinc-800">{item.value}</span></div>
                ))}
              </div>
            </>
          ) : (
            <div className="flex h-[250px] flex-col items-center justify-center text-center"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-400"><ListTodo className="h-5 w-5" /></span><p className="mt-3 text-sm font-medium text-zinc-700">{loadingMetrics ? 'Carregando indicadores' : 'Sem tarefas para exibir'}</p><p className="mt-1 max-w-[210px] text-xs leading-5 text-zinc-400">Quando houver tarefas atribuídas a você, a distribuição aparecerá aqui.</p></div>
          )}
        </motion.div>

      </section>

      <section className="ewvon-secondary-panels grid grid-cols-1 gap-3 xl:grid-cols-12">
        <div className="ewvon-glass-panel rounded-[22px] border border-white/90 p-5 shadow-[0_8px_30px_rgba(24,24,27,0.035)] sm:p-6 xl:col-span-7">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div><div className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-100 text-zinc-700"><Bell className="h-4 w-4" /></span><h2 className="font-semibold tracking-tight text-zinc-900">Último aviso</h2></div><p className="mt-1 pl-10 text-sm text-zinc-500">Comunicados recentes da sua empresa</p></div>
            <Button variant="outline" size="sm" onClick={() => onNavigate('announcements')} className="h-9 rounded-full border-zinc-200 bg-white/70 px-3 text-xs text-zinc-600 hover:bg-white">Ver todos <ArrowRight className="ml-1.5 h-3.5 w-3.5" /></Button>
          </div>
          {latestAnnouncement ? (
            <button type="button" onClick={() => onNavigate('announcements')} className="group w-full rounded-2xl border border-zinc-200/80 bg-white/65 p-4 text-left transition hover:border-zinc-300 hover:bg-white">
              <div className="flex items-start gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-600"><Bell className="h-4 w-4" /></span><div className="min-w-0 flex-1"><p className="font-medium text-zinc-900">{latestAnnouncement.title}</p><p className="mt-1 line-clamp-2 text-sm leading-6 text-zinc-500">{latestAnnouncement.content}</p><p className="mt-3 text-xs text-zinc-400">{latestAnnouncement.author?.display_name || latestAnnouncement.author?.name || 'Equipe'} · Comunicado</p></div><ArrowUpRight className="h-4 w-4 shrink-0 text-zinc-400 transition group-hover:text-zinc-800" /></div>
            </button>
          ) : <div className="flex min-h-[118px] flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-200 bg-white/40 px-4 text-center"><Bell className="h-5 w-5 text-zinc-300" /><p className="mt-2 text-sm text-zinc-500">Nenhum aviso publicado no momento.</p></div>}
        </div>

        <div className="ewvon-glass-panel rounded-[22px] border border-white/90 p-5 shadow-[0_8px_30px_rgba(24,24,27,0.035)] sm:p-6 xl:col-span-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div><div className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-100 text-zinc-700"><Cake className="h-4 w-4" /></span><h2 className="font-semibold tracking-tight text-zinc-900">Aniversariantes</h2></div><p className="mt-1 pl-10 text-sm text-zinc-500">Pessoas para celebrar este mês</p></div>
            <Button variant="outline" size="sm" onClick={() => onNavigate('birthdays')} className="h-9 rounded-full border-zinc-200 bg-white/70 px-3 text-xs text-zinc-600 hover:bg-white">Ver todos <ArrowRight className="ml-1.5 h-3.5 w-3.5" /></Button>
          </div>
          {visibleBirthdays.length ? <div className="space-y-1">
            {visibleBirthdays.map((person) => (
              <div key={person.id} className="flex items-center gap-3 rounded-2xl px-2 py-2.5 transition hover:bg-white/70">
                <Avatar className="h-10 w-10 border border-zinc-200/80"><AvatarImage src={person.avatar || ''} /><AvatarFallback className="bg-zinc-100 text-xs font-medium text-zinc-700">{person.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</AvatarFallback></Avatar>
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-zinc-800">{person.name}</p><p className="truncate text-xs text-zinc-400">{person.sector || 'Equipe'}</p></div>
                <Badge variant="outline" className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${person.isToday ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-200 bg-white/70 text-zinc-500'}`}>{person.isToday ? 'Hoje' : `${String(person.birthDay).padStart(2, '0')}/${String(person.birthMonth).padStart(2, '0')}`}</Badge>
              </div>
            ))}
            {birthdayPeople.length > visibleBirthdays.length && <p className="pt-2 text-center text-xs text-zinc-400">+{birthdayPeople.length - visibleBirthdays.length} pessoas neste mês</p>}
          </div> : <div className="flex min-h-[118px] flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-200 bg-white/40 px-4 text-center"><CalendarDays className="h-5 w-5 text-zinc-300" /><p className="mt-2 text-sm text-zinc-500">{todayBirthdays.length ? 'Há aniversariantes hoje.' : 'Nenhum aniversário neste mês.'}</p></div>}
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-1 text-xs text-zinc-400">
        <span className="flex items-center gap-1.5"><Sparkles className="h-3.5 w-3.5" /> Indicadores baseados nos dados disponíveis para sua conta.</span>
        <span className="flex items-center gap-1.5"><Clock3 className="h-3.5 w-3.5" /> Atualizado ao abrir a página</span>
      </div>
    </div>
  );
}
