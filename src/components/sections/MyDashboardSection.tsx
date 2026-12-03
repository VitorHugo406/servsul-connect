import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, GripVertical, BarChart2, MessageSquare, CheckCircle2, Clock, AlertTriangle, Star, TrendingUp, LayoutDashboard, SlidersHorizontal, Trash2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ChartSkeleton } from '@/components/ui/skeletons';
import { Switch } from '@/components/ui/switch';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { TrendChart, ColumnChart, DonutChart, BarRows, TrendLegend, type Series, type Slice } from '@/components/charts/ProCharts';
import { cn } from '@/lib/utils';
import { addDays, addMonths, eachDayOfInterval, format, startOfDay, startOfMonth, startOfWeek, subDays, subMonths } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import '@/styles/my-panel.css';

// ─── Types ───────────────────────────────────────────────────────────────────

type WidgetType =
  | 'tasks_by_status'
  | 'tasks_timeline'
  | 'messages_sent'
  | 'pending_tasks'
  | 'late_tasks'
  | 'monthly_score'
  | 'score_comparison'
  | 'completed_tasks'
  | 'tasks_pie'
  | 'tasks_by_priority'
  | 'completion_rate'
  | 'avg_completion_time';

type WidgetSize = 'sm' | 'md' | 'lg';

type ChartVariant = 'bar' | 'line' | 'pie' | 'area' | 'donut';

interface Widget {
  id: string;
  type: WidgetType;
  size: WidgetSize;
  dateRange: string; // e.g. "7d" | "30d" | "90d" | "6m" | "12m"
  chartVariant?: ChartVariant; // only for chart widgets
  comparePrev?: boolean; // compare with previous period
  series?: string[]; // line/columns: [main, compared] series keys
  groupBy?: GroupBy; // distribution grouping
}

type GroupBy = 'status' | 'priority' | 'board' | 'situation';

interface WidgetDef {
  type: WidgetType;
  label: string;
  description: string;
  icon: React.ReactNode;
  defaultSize: WidgetSize;
}

const WIDGET_DEFS: WidgetDef[] = [
  {
    type: 'tasks_by_status',
    label: 'Tarefas por Status',
    description: 'Distribuição por coluna/status no período',
    icon: <BarChart2 className="h-5 w-5" />,
    defaultSize: 'md',
  },
  {
    type: 'tasks_timeline',
    label: 'Evolução de Tarefas',
    description: 'Linha do tempo de tarefas concluídas',
    icon: <TrendingUp className="h-5 w-5" />,
    defaultSize: 'lg',
  },
  {
    type: 'tasks_pie',
    label: 'Distribuição de Tarefas',
    description: 'Distribuição (pizza/barra) por coluna/status',
    icon: <BarChart2 className="h-5 w-5" />,
    defaultSize: 'md',
  },
  {
    type: 'messages_sent',
    label: 'Mensagens Enviadas',
    description: 'Total de mensagens enviadas no chat',
    icon: <MessageSquare className="h-5 w-5" />,
    defaultSize: 'sm',
  },
  {
    type: 'pending_tasks',
    label: 'Tarefas Pendentes',
    description: 'Quantidade de tarefas em aberto',
    icon: <Clock className="h-5 w-5" />,
    defaultSize: 'sm',
  },
  {
    type: 'completed_tasks',
    label: 'Tarefas Concluídas',
    description: 'Tarefas finalizadas no período',
    icon: <CheckCircle2 className="h-5 w-5" />,
    defaultSize: 'sm',
  },
  {
    type: 'late_tasks',
    label: 'Entregas com Atraso',
    description: 'Tarefas entregues fora do prazo',
    icon: <AlertTriangle className="h-5 w-5" />,
    defaultSize: 'sm',
  },
  {
    type: 'monthly_score',
    label: 'Score do Mês',
    description: 'Minha pontuação mensal em tarefas',
    icon: <Star className="h-5 w-5" />,
    defaultSize: 'sm',
  },
  {
    type: 'score_comparison',
    label: 'Comparativo de Score',
    description: 'Score mês a mês comparado',
    icon: <BarChart2 className="h-5 w-5" />,
    defaultSize: 'lg',
  },
  {
    type: 'tasks_by_priority',
    label: 'Tarefas por Prioridade',
    description: 'Distribuição por nível de prioridade',
    icon: <AlertTriangle className="h-5 w-5" />,
    defaultSize: 'md',
  },
  {
    type: 'completion_rate',
    label: 'Taxa de Conclusão',
    description: 'Percentual de tarefas concluídas no período',
    icon: <CheckCircle2 className="h-5 w-5" />,
    defaultSize: 'sm',
  },
  {
    type: 'avg_completion_time',
    label: 'Tempo Médio de Conclusão',
    description: 'Dias médios para concluir uma tarefa',
    icon: <Clock className="h-5 w-5" />,
    defaultSize: 'sm',
  },
];

const DATE_RANGES = [
  { value: '7d', label: 'Últimos 7 dias', short: '7 dias' },
  { value: '30d', label: 'Últimos 30 dias', short: '30 dias' },
  { value: '90d', label: 'Últimos 90 dias', short: '90 dias' },
  { value: '6m', label: 'Últimos 6 meses', short: '6 meses' },
  { value: '12m', label: 'Últimos 12 meses', short: '12 meses' },
];
const STAT_TYPES: WidgetType[] = ['pending_tasks', 'completed_tasks', 'late_tasks', 'monthly_score', 'messages_sent', 'completion_rate', 'avg_completion_time'];
const TIMELINE_SERIES = [['done', 'Concluídas'], ['created', 'Criadas'], ['late', 'Concluídas com atraso'], ['prev', 'Concluídas no período anterior'], ['messages', 'Mensagens enviadas']] as const;
const SCORE_SERIES = [['score', 'Score'], ['completed', 'Concluídas'], ['onTime', 'No prazo'], ['late', 'Com atraso']] as const;
const GROUPS = [['status', 'Coluna'], ['priority', 'Prioridade'], ['situation', 'Situação'], ['board', 'Mural']] as const;
const VARIANT_LABEL: Record<ChartVariant, string> = { line: 'Linha', area: 'Área', bar: 'Barras', donut: 'Rosca', pie: 'Rosca' };
const STATUS_LABELS: Record<string, string> = { todo: 'A fazer', in_progress: 'Em progresso', done: 'Concluído', review: 'Em revisão', blocked: 'Bloqueado' };
const PRIORITY_LABELS: Record<string, string> = { urgent: 'Urgente', high: 'Alta', medium: 'Média', low: 'Baixa' };
const PRIORITY_META: Record<string, { color: string; order: number }> = { Urgente: { color: '#e5484d', order: 0 }, Alta: { color: '#f76b15', order: 1 }, Média: { color: '#3e63dd', order: 2 }, Baixa: { color: '#8b8d98', order: 3 }, 'Sem prioridade': { color: '#c4c6cc', order: 4 } };
const SITUATION_META: Record<string, { color: string; order: number }> = { 'Em aberto': { color: '#3b82f6', order: 0 }, Atrasadas: { color: '#ef4444', order: 1 }, 'Concluídas no prazo': { color: '#22c55e', order: 2 }, 'Concluídas com atraso': { color: '#f59e0b', order: 3 } };
const PALETTE = ['#3b82f6', '#f59e0b', '#22c55e', '#8b5cf6', '#ef4444', '#14b8a6', '#ec4899', '#64748b'];
function statusColorFor(name: string, index: number) {
  const n = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (/conclu|feito|finaliz|done|entreg|complet/.test(n)) return '#22c55e';
  if (/andamento|fazendo|progress|execu|doing/.test(n)) return '#3b82f6';
  if (/atras|bloque|impedi|late|blocked/.test(n)) return '#ef4444';
  if (/revis|valid|aprova|review|teste/.test(n)) return '#8b5cf6';
  if (/fazer|pendente|backlog|todo|novo|aberto|aguard/.test(n)) return '#f59e0b';
  return PALETTE[index % PALETTE.length];
}
function defaultGroup(t: WidgetType): GroupBy { return t === 'tasks_by_priority' ? 'priority' : 'status'; }
function makeBuckets(range: string, from: Date, to: Date) {
  const out: { label: string; start: number; end: number }[] = [];
  if (range === '7d' || range === '30d') {
    for (const d of eachDayOfInterval({ start: from, end: to })) { const s = startOfDay(d); out.push({ label: format(s, 'dd/MM'), start: +s, end: +addDays(s, 1) }); }
  } else if (range === '90d') {
    for (let s = startOfWeek(from, { weekStartsOn: 1 }); +s <= +to; s = addDays(s, 7)) out.push({ label: format(s, 'dd/MM'), start: +s, end: +addDays(s, 7) });
  } else {
    for (let s = startOfMonth(from); +s <= +to; s = addMonths(s, 1)) out.push({ label: format(s, 'MMM/yy', { locale: ptBR }), start: +s, end: +addMonths(s, 1) });
  }
  return out;
}
async function fetchMessageTimes(profileId: string, fromIso: string, toIso: string) {
  const [a, b] = await Promise.all([
    supabase.from('messages').select('created_at').eq('author_id', profileId).gte('created_at', fromIso).lte('created_at', toIso).limit(5000),
    supabase.from('direct_messages').select('created_at').eq('sender_id', profileId).gte('created_at', fromIso).lte('created_at', toIso).limit(5000),
  ]);
  return [...(a.data || []), ...(b.data || [])].map((r: any) => +new Date(r.created_at));
}

const SIZE_LABELS: Record<WidgetSize, string> = { sm: 'Pequeno', md: 'Médio', lg: 'Grande' };

const PIE_COLORS = [
  'hsl(var(--primary))',
  'hsl(var(--secondary))',
  'hsl(var(--success))',
  'hsl(var(--warning))',
  'hsl(var(--destructive))',
];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getDateRangeFilter(range: string): { from: Date; to: Date } {
  const now = new Date();
  if (range === '7d') return { from: subDays(now, 7), to: now };
  if (range === '30d') return { from: subDays(now, 30), to: now };
  if (range === '90d') return { from: subDays(now, 90), to: now };
  if (range === '6m') return { from: subMonths(now, 6), to: now };
  return { from: subMonths(now, 12), to: now };
}

function getPreviousRange(from: Date, to: Date) {
  const durationMs = to.getTime() - from.getTime();
  return {
    from: new Date(from.getTime() - durationMs),
    to: new Date(to.getTime() - durationMs),
  };
}

function generateId() {
  return Math.random().toString(36).substring(2, 10);
}

const STORAGE_KEY = 'meu_painel_widgets';

function getAllowedChartVariants(type: WidgetType): ChartVariant[] {
  if (type === 'tasks_by_status' || type === 'tasks_pie' || type === 'tasks_by_priority') return ['bar', 'pie', 'donut'];
  if (type === 'tasks_timeline') return ['line', 'bar'];
  if (type === 'score_comparison') return ['line', 'bar'];
  return ['bar'];
}

function getDefaultChartVariant(type: WidgetType): ChartVariant | undefined {
  if (type === 'tasks_by_status') return 'bar';
  if (type === 'tasks_pie') return 'donut';
  if (type === 'tasks_by_priority') return 'donut';
  if (type === 'tasks_timeline') return 'line';
  if (type === 'score_comparison') return 'line';
  return undefined;
}

function widgetSupportsCompare(type: WidgetType) {
  return ['pending_tasks', 'completed_tasks', 'late_tasks', 'messages_sent', 'tasks_by_status', 'tasks_pie', 'tasks_by_priority', 'completion_rate', 'avg_completion_time'].includes(type);
}

function normalizeWidget(w: Widget): Widget {
  const allowed = getAllowedChartVariants(w.type);
  const defaultVariant = getDefaultChartVariant(w.type);
  const currentVariant = w.chartVariant;
  const v0 = currentVariant === 'pie' ? 'donut' : currentVariant === 'area' ? 'line' : currentVariant;
  const chartVariant = v0 && allowed.includes(v0) ? v0 : defaultVariant;
  // old saved timelines with "compare" become the line "Concluídas × período anterior"
  const series = w.series?.length ? w.series : w.type === 'tasks_timeline' && w.comparePrev ? ['done', 'prev'] : undefined;

  return {
    ...w,
    chartVariant,
    series,
    comparePrev: w.type === 'tasks_timeline' || w.type === 'score_comparison' ? false : Boolean(w.comparePrev),
  };
}

function loadWidgets(): Widget[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Widget[];
      if (Array.isArray(parsed)) return parsed.map(normalizeWidget);
    }
  } catch {
    // ignore
  }
  // Defaults
  const defaults: Widget[] = [
    { id: generateId(), type: 'pending_tasks', size: 'sm', dateRange: '30d', comparePrev: false },
    { id: generateId(), type: 'completed_tasks', size: 'sm', dateRange: '30d', comparePrev: false },
    { id: generateId(), type: 'late_tasks', size: 'sm', dateRange: '30d', comparePrev: false },
    { id: generateId(), type: 'monthly_score', size: 'sm', dateRange: '30d' },
    { id: generateId(), type: 'tasks_by_status', size: 'md', dateRange: '30d', chartVariant: 'bar', comparePrev: false },
    { id: generateId(), type: 'tasks_timeline', size: 'lg', dateRange: '30d', chartVariant: 'line', comparePrev: false },
  ];

  return defaults.map(normalizeWidget);
}

function saveWidgets(widgets: Widget[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(widgets.map(normalizeWidget)));
}

async function fetchExtraAssignedTaskIds(profileId: string) {
  const { data } = await supabase
    .from('task_assignees')
    .select('task_id')
    .eq('profile_id', profileId);

  const ids = (data || []).map((r) => r.task_id).filter(Boolean);
  return Array.from(new Set(ids));
}

function buildAssignedTasksOr(profileId: string, extraTaskIds: string[]) {
  if (!extraTaskIds.length) return `assigned_to.eq.${profileId}`;
  return `assigned_to.eq.${profileId},id.in.(${extraTaskIds.join(',')})`;
}

function isCompletedTask(t: { completed_at?: string | null; status?: string | null }) {
  return Boolean(t.completed_at) || t.status === 'done';
}

// ─── Data hooks ──────────────────────────────────────────────────────────────

function useWidgetData(widget: Widget, profileId: string | undefined) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!profileId) return;

    let cancelled = false;
    setLoading(true);

    async function fetch() {
      const { from, to } = getDateRangeFilter(widget.dateRange);
      const prev = widget.comparePrev ? getPreviousRange(from, to) : null;

      const fromIso = from.toISOString();
      const toIso = to.toISOString();
      const prevFromIso = prev?.from.toISOString();
      const prevToIso = prev?.to.toISOString();

      try {
        const needsTaskData = ['pending_tasks', 'completed_tasks', 'late_tasks', 'tasks_by_status', 'tasks_timeline', 'tasks_pie', 'tasks_by_priority', 'completion_rate', 'avg_completion_time'].includes(widget.type);
        const extraTaskIds = needsTaskData ? await fetchExtraAssignedTaskIds(profileId) : [];

        // ── Stat widgets ──────────────────────────────────────────────────────
        if (widget.type === 'pending_tasks') {
          const currentQ = supabase
            .from('tasks')
            .select('*', { count: 'exact', head: true })
            .or(buildAssignedTasksOr(profileId, extraTaskIds))
            .is('completed_at', null)
            .eq('is_archived', false);

          const { count: current } = await currentQ;

          if (widget.comparePrev && prevFromIso && prevToIso) {
            // "Pendentes" no período anterior: tarefas que estavam abertas naquele período (aprox.)
            const prevQ = supabase
              .from('tasks')
              .select('id, created_at, completed_at, is_archived', { count: 'exact', head: true })
              .or(buildAssignedTasksOr(profileId, extraTaskIds))
              .eq('is_archived', false)
              .lte('created_at', prevToIso)
              .or(`completed_at.is.null,completed_at.gt.${prevToIso}`);

            const { count: previous } = await prevQ;
            if (!cancelled) setData({ value: current ?? 0, previous: previous ?? 0 });
          } else {
            if (!cancelled) setData({ value: current ?? 0 });
          }
        }

        else if (widget.type === 'completed_tasks') {
          const { count: current } = await supabase
            .from('tasks')
            .select('*', { count: 'exact', head: true })
            .or(buildAssignedTasksOr(profileId, extraTaskIds))
            .not('completed_at', 'is', null)
            .gte('completed_at', fromIso)
            .lte('completed_at', toIso);

          if (widget.comparePrev && prevFromIso && prevToIso) {
            const { count: previous } = await supabase
              .from('tasks')
              .select('*', { count: 'exact', head: true })
              .or(buildAssignedTasksOr(profileId, extraTaskIds))
              .not('completed_at', 'is', null)
              .gte('completed_at', prevFromIso)
              .lte('completed_at', prevToIso);

            if (!cancelled) setData({ value: current ?? 0, previous: previous ?? 0 });
          } else {
            if (!cancelled) setData({ value: current ?? 0 });
          }
        }

        else if (widget.type === 'late_tasks') {
          const { count: current } = await supabase
            .from('tasks')
            .select('*', { count: 'exact', head: true })
            .or(buildAssignedTasksOr(profileId, extraTaskIds))
            .eq('completed_late', true)
            .not('completed_at', 'is', null)
            .gte('completed_at', fromIso)
            .lte('completed_at', toIso);

          if (widget.comparePrev && prevFromIso && prevToIso) {
            const { count: previous } = await supabase
              .from('tasks')
              .select('*', { count: 'exact', head: true })
              .or(buildAssignedTasksOr(profileId, extraTaskIds))
              .eq('completed_late', true)
              .not('completed_at', 'is', null)
              .gte('completed_at', prevFromIso)
              .lte('completed_at', prevToIso);

            if (!cancelled) setData({ value: current ?? 0, previous: previous ?? 0 });
          } else {
            if (!cancelled) setData({ value: current ?? 0 });
          }
        }

        else if (widget.type === 'messages_sent') {
          const [currSector, currDm] = await Promise.all([
            supabase
              .from('messages')
              .select('*', { count: 'exact', head: true })
              .eq('author_id', profileId)
              .gte('created_at', fromIso)
              .lte('created_at', toIso),
            supabase
              .from('direct_messages')
              .select('*', { count: 'exact', head: true })
              .eq('sender_id', profileId)
              .gte('created_at', fromIso)
              .lte('created_at', toIso),
          ]);

          const current = (currSector.count ?? 0) + (currDm.count ?? 0);

          if (widget.comparePrev && prevFromIso && prevToIso) {
            const [prevSector, prevDm] = await Promise.all([
              supabase
                .from('messages')
                .select('*', { count: 'exact', head: true })
                .eq('author_id', profileId)
                .gte('created_at', prevFromIso)
                .lte('created_at', prevToIso),
              supabase
                .from('direct_messages')
                .select('*', { count: 'exact', head: true })
                .eq('sender_id', profileId)
                .gte('created_at', prevFromIso)
                .lte('created_at', prevToIso),
            ]);

            const previous = (prevSector.count ?? 0) + (prevDm.count ?? 0);
            if (!cancelled) setData({ value: current, previous });
          } else {
            if (!cancelled) setData({ value: current });
          }
        }

        else if (widget.type === 'monthly_score') {
          const yearMonth = format(new Date(), 'yyyy-MM');
          const { data: scores } = await supabase
            .from('monthly_scores')
            .select('score, completed_tasks, late_tasks, on_time_tasks')
            .eq('profile_id', profileId)
            .eq('year_month', yearMonth)
            .limit(1);

          const s = scores?.[0];
          if (!cancelled) {
            setData({
              value: s?.score ?? 0,
              completed: s?.completed_tasks ?? 0,
              late: s?.late_tasks ?? 0,
              onTime: s?.on_time_tasks ?? 0,
            });
          }
        }

        // ── Chart widgets ─────────────────────────────────────────────────────
        else if (widget.type === 'tasks_by_status' || widget.type === 'tasks_pie' || widget.type === 'tasks_by_priority') {
          const groupBy = widget.groupBy || defaultGroup(widget.type);
          const fetchRange = async (a: string, b: string) => {
            const { data: tasks } = await supabase
              .from('tasks')
              .select('status, priority, board_id, completed_at, completed_late, due_date, is_template')
              .or(buildAssignedTasksOr(profileId, extraTaskIds))
              .gte('created_at', a)
              .lte('created_at', b)
              .limit(5000);
            return ((tasks || []) as any[]).filter((t) => !t.is_template);
          };
          const [curr, prevT] = await Promise.all([
            fetchRange(fromIso, toIso),
            widget.comparePrev && prevFromIso && prevToIso ? fetchRange(prevFromIso, prevToIso) : Promise.resolve([] as any[]),
          ]);
          const all = [...curr, ...prevT];
          const colorOf = new Map<string, string>();
          const orderOf = new Map<string, number>();
          let keyOf: (t: any) => string;
          if (groupBy === 'status') {
            const ids = Array.from(new Set(all.map((t) => t.status).filter((s) => typeof s === 'string' && UUID_RE.test(s)))) as string[];
            const { data: cols } = ids.length ? await supabase.from('task_board_columns').select('id, title, color').in('id', ids) : { data: [] as any[] };
            const byId = new Map<string, any>((cols || []).map((c: any) => [c.id, c]));
            for (const c of cols || []) if ((c as any).color && /^#/.test((c as any).color) && !colorOf.has((c as any).title)) colorOf.set((c as any).title, (c as any).color);
            keyOf = (t) => byId.get(t.status)?.title || STATUS_LABELS[t.status] || 'Sem coluna';
          } else if (groupBy === 'priority') {
            keyOf = (t) => PRIORITY_LABELS[t.priority] || 'Sem prioridade';
            Object.entries(PRIORITY_META).forEach(([name, m]) => { colorOf.set(name, m.color); orderOf.set(name, m.order); });
          } else if (groupBy === 'board') {
            const ids = Array.from(new Set(all.map((t) => t.board_id).filter(Boolean))) as string[];
            const { data: boards } = ids.length ? await supabase.from('task_boards').select('id, name').in('id', ids) : { data: [] as any[] };
            const nm = new Map<string, string>((boards || []).map((b: any) => [b.id, b.name]));
            keyOf = (t) => nm.get(t.board_id) || 'Mural';
          } else {
            const now = Date.now();
            keyOf = (t) => (t.completed_at ? (t.completed_late ? 'Concluídas com atraso' : 'Concluídas no prazo') : t.due_date && +new Date(t.due_date) < now ? 'Atrasadas' : 'Em aberto');
            Object.entries(SITUATION_META).forEach(([name, m]) => { colorOf.set(name, m.color); orderOf.set(name, m.order); });
          }
          const tally = (rows: any[]) => { const m = new Map<string, number>(); for (const t of rows) { const k = keyOf(t); m.set(k, (m.get(k) || 0) + 1); } return m; };
          const cm = tally(curr), pm = tally(prevT);
          const names = Array.from(new Set([...cm.keys(), ...(widget.comparePrev ? pm.keys() : [])]));
          names.sort((a, b) => (orderOf.has(a) || orderOf.has(b) ? (orderOf.get(a) ?? 99) - (orderOf.get(b) ?? 99) : (cm.get(b) || 0) - (cm.get(a) || 0)));
          const items = names.map((name, i) => ({ name, value: cm.get(name) || 0, prev: widget.comparePrev ? pm.get(name) || 0 : undefined, color: colorOf.get(name) || (groupBy === 'status' ? statusColorFor(name, i) : PALETTE[i % PALETTE.length]) }));
          if (!cancelled) setData({ items });
        }

        else if (widget.type === 'tasks_timeline') {
          const series = widget.series?.length ? widget.series : ['done', 'created'];
          const need = new Set(series);
          const bks = makeBuckets(widget.dateRange, from, to);
          const dur = to.getTime() - from.getTime();
          const q = (col: 'created_at' | 'completed_at', a: string, b: string) => supabase
            .from('tasks')
            .select('created_at, completed_at, completed_late, is_template')
            .or(buildAssignedTasksOr(profileId, extraTaskIds))
            .gte(col, a)
            .lte(col, b)
            .limit(5000);
          const none = Promise.resolve({ data: [] as any[] });
          const [created, done, prevDone, msgs] = await Promise.all([
            need.has('created') ? q('created_at', fromIso, toIso) : none,
            need.has('done') || need.has('late') ? q('completed_at', fromIso, toIso) : none,
            need.has('prev') ? q('completed_at', new Date(from.getTime() - dur).toISOString(), fromIso) : none,
            need.has('messages') ? fetchMessageTimes(profileId, fromIso, toIso) : Promise.resolve([] as number[]),
          ]);
          const count = (times: number[], shift = 0) => bks.map((b) => times.filter((t) => t >= b.start - shift && t < b.end - shift).length);
          const real = (r: any) => (((r as any).data || []) as any[]).filter((t) => !t.is_template);
          const doneRows = real(done);
          const values: Record<string, number[]> = {
            created: count(real(created).map((t) => +new Date(t.created_at))),
            done: count(doneRows.map((t) => +new Date(t.completed_at))),
            late: count(doneRows.filter((t) => t.completed_late).map((t) => +new Date(t.completed_at))),
            prev: count(real(prevDone).map((t) => +new Date(t.completed_at)), dur),
            messages: count(msgs as number[]),
          };
          if (!cancelled) setData({ labels: bks.map((b) => b.label), series: series.map((k) => ({ key: k, name: TIMELINE_SERIES.find((s) => s[0] === k)?.[1] || k, values: values[k] || [] })) });
        }

        else if (widget.type === 'score_comparison') {
          const nM = widget.dateRange === '12m' ? 12 : 6;
          const months: string[] = [];
          for (let i = nM - 1; i >= 0; i--) months.push(format(subMonths(new Date(), i), 'yyyy-MM'));
          const { data: scores } = await supabase
            .from('monthly_scores')
            .select('score, completed_tasks, late_tasks, on_time_tasks, year_month')
            .eq('profile_id', profileId)
            .in('year_month', months);
          const byM = new Map<string, any>((scores || []).map((s: any) => [s.year_month, s]));
          const field: Record<string, string> = { score: 'score', completed: 'completed_tasks', onTime: 'on_time_tasks', late: 'late_tasks' };
          const series = widget.series?.length ? widget.series : ['score'];
          if (!cancelled) setData({
            labels: months.map((m) => format(new Date(`${m}-01T12:00:00`), 'MMM/yy', { locale: ptBR })),
            series: series.map((k) => ({ key: k, name: SCORE_SERIES.find((s) => s[0] === k)?.[1] || k, values: months.map((m) => Number(byM.get(m)?.[field[k]] ?? 0)) })),
          });
        }

        else if (widget.type === 'completion_rate') {
          const { data: allTasks } = await supabase
            .from('tasks')
            .select('completed_at')
            .or(buildAssignedTasksOr(profileId, extraTaskIds))
            .gte('created_at', fromIso)
            .lte('created_at', toIso);

          const total = allTasks?.length || 0;
          const completed = allTasks?.filter(t => t.completed_at).length || 0;
          const rate = total > 0 ? Math.round((completed / total) * 100) : 0;

          if (widget.comparePrev && prevFromIso && prevToIso) {
            const { data: prevTasks } = await supabase
              .from('tasks')
              .select('completed_at')
              .or(buildAssignedTasksOr(profileId, extraTaskIds))
              .gte('created_at', prevFromIso)
              .lte('created_at', prevToIso);

            const prevTotal = prevTasks?.length || 0;
            const prevCompleted = prevTasks?.filter(t => t.completed_at).length || 0;
            const prevRate = prevTotal > 0 ? Math.round((prevCompleted / prevTotal) * 100) : 0;
            if (!cancelled) setData({ value: rate, previous: prevRate, suffix: '%' });
          } else {
            if (!cancelled) setData({ value: rate, suffix: '%' });
          }
        }

        else if (widget.type === 'avg_completion_time') {
          const { data: tasks } = await supabase
            .from('tasks')
            .select('created_at, completed_at')
            .or(buildAssignedTasksOr(profileId, extraTaskIds))
            .not('completed_at', 'is', null)
            .gte('completed_at', fromIso)
            .lte('completed_at', toIso);

          const diffs = (tasks || []).map(t => {
            const created = new Date(t.created_at).getTime();
            const completed = new Date(t.completed_at!).getTime();
            return (completed - created) / (1000 * 60 * 60 * 24); // days
          });
          const avg = diffs.length ? Math.round((diffs.reduce((a, b) => a + b, 0) / diffs.length) * 10) / 10 : 0;

          if (widget.comparePrev && prevFromIso && prevToIso) {
            const { data: prevTasks } = await supabase
              .from('tasks')
              .select('created_at, completed_at')
              .or(buildAssignedTasksOr(profileId, extraTaskIds))
              .not('completed_at', 'is', null)
              .gte('completed_at', prevFromIso)
              .lte('completed_at', prevToIso);

            const prevDiffs = (prevTasks || []).map(t => {
              const created = new Date(t.created_at).getTime();
              const completed = new Date(t.completed_at!).getTime();
              return (completed - created) / (1000 * 60 * 60 * 24);
            });
            const prevAvg = prevDiffs.length ? Math.round((prevDiffs.reduce((a, b) => a + b, 0) / prevDiffs.length) * 10) / 10 : 0;
            if (!cancelled) setData({ value: avg, previous: prevAvg, suffix: 'd' });
          } else {
            if (!cancelled) setData({ value: avg, suffix: 'd' });
          }
        }
      } catch (e) {
        console.error('Widget data error', e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetch();
    return () => {
      cancelled = true;
    };
  }, [profileId, widget.type, widget.dateRange, widget.comparePrev, widget.groupBy, (widget.series || []).join(',')]);

  return { data, loading };
}

function formatDelta(current: number, previous: number) {
  if (!previous) return current ? '+∞%' : '0%';
  const pct = ((current - previous) / previous) * 100;
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(0)}%`;
}

// ─── UI ──────────────────────────────────────────────────────────────────────
// Same look as Tarefas › Relatórios (src/styles/my-panel.css, prefix mp-): no page header, only the widgets and
// "Adicionar widget". Each widget has one small "Dados" button that changes WHAT it shows (series compared in the line,
// grouping of the distribution, indicator of a number card, period, chart type, size) without changing its place.

const BAD_WHEN_UP: WidgetType[] = ['late_tasks', 'pending_tasks', 'avg_completion_time'];
const KIND = (t: WidgetType) => (STAT_TYPES.includes(t) ? 'stat' : t === 'tasks_timeline' || t === 'score_comparison' ? 'trend' : 'dist');

function Chips<T extends string>({ value, options, onChange }: { value: T | undefined; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <div className="mp-chips">
      {options.map(([v, l]) => <button key={v} type="button" className={cn('ui-chip', value === v && 'on')} aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  );
}

function DataMenu({ widget, onUpdate, onRemove }: { widget: Widget; onUpdate: (p: Partial<Widget>) => void; onRemove: () => void }) {
  const kind = KIND(widget.type);
  const seriesOpts = widget.type === 'score_comparison' ? SCORE_SERIES : TIMELINE_SERIES;
  const series = widget.series?.length ? widget.series : widget.type === 'score_comparison' ? ['score'] : ['done', 'created'];
  const setSeries = (i: 0 | 1, k: string) => {
    const next = [...series];
    if (i === 1 && k === '__none') next.splice(1); else { next[i] = k; if (i === 0 && next[1] === k) next.splice(1); }
    onUpdate({ series: next.filter(Boolean) });
  };
  const variants = getAllowedChartVariants(widget.type).filter((v) => v !== 'pie');
  const ranges = widget.type === 'score_comparison' ? DATE_RANGES.filter((r) => r.value === '6m' || r.value === '12m') : DATE_RANGES;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="mp-dbtn" title="Escolher os dados deste gráfico"><SlidersHorizontal className="h-3.5 w-3.5" />Dados</button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={6} className="mp-pop w-[340px] p-0">
        <div className="mp-pop-in">
          {kind === 'stat' ? (
            <section><h5>Indicador</h5><Chips value={widget.type} options={STAT_TYPES.map((t) => [t, WIDGET_DEFS.find((d) => d.type === t)!.label] as const)} onChange={(t) => onUpdate({ type: t })} /></section>
          ) : null}
          {kind === 'trend' ? (
            <section>
              <h5>Comparar</h5>
              <p className="mp-hint"><i className="a" />Linha principal</p>
              <Chips value={series[0]} options={seriesOpts} onChange={(k) => setSeries(0, k)} />
              <p className="mp-hint"><i className="b" />Comparar com</p>
              <Chips value={series[1] || '__none'} options={[['__none', 'Nada'] as const, ...seriesOpts.filter(([k]) => k !== series[0])]} onChange={(k) => setSeries(1, k)} />
            </section>
          ) : null}
          {kind === 'dist' ? (
            <section><h5>Agrupar por</h5><Chips value={widget.groupBy || defaultGroup(widget.type)} options={GROUPS} onChange={(g) => onUpdate({ groupBy: g })} /></section>
          ) : null}
          {kind !== 'trend' && widgetSupportsCompare(widget.type) ? (
            <label className="mp-sw"><span>Comparar com o período anterior</span><Switch checked={!!widget.comparePrev} onCheckedChange={(v) => onUpdate({ comparePrev: v })} /></label>
          ) : null}
          <section><h5>Período</h5><Chips value={widget.dateRange} options={ranges.map((r) => [r.value, r.short] as const)} onChange={(v) => onUpdate({ dateRange: v })} /></section>
          {kind !== 'stat' && variants.length > 1 ? (
            <section><h5>Tipo de gráfico</h5><Chips value={(widget.chartVariant === 'pie' ? 'donut' : widget.chartVariant) as ChartVariant} options={variants.map((v) => [v, VARIANT_LABEL[v]] as const)} onChange={(v) => onUpdate({ chartVariant: v })} /></section>
          ) : null}
          <section><h5>Tamanho</h5><Chips value={widget.size} options={(Object.keys(SIZE_LABELS) as WidgetSize[]).map((s) => [s, SIZE_LABELS[s]] as const)} onChange={(s) => onUpdate({ size: s })} /></section>
        </div>
        <div className="mp-pop-foot"><button type="button" className="mp-rm" onClick={onRemove}><Trash2 className="h-3.5 w-3.5" />Remover do painel</button></div>
      </PopoverContent>
    </Popover>
  );
}

function Shell({ widget, title, sub, onUpdate, onRemove, children, className }: { widget: Widget; title: string; sub?: React.ReactNode; onUpdate: (p: Partial<Widget>) => void; onRemove: () => void; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn('mp-card', className)}>
      <header>
        <div className="mp-ttl"><h3>{title}</h3>{sub ? <span>{sub}</span> : null}</div>
        <div className="mp-tools">
          <span className="mp-grip" title="Arraste para mover"><GripVertical className="h-4 w-4" /></span>
          <DataMenu widget={widget} onUpdate={onUpdate} onRemove={onRemove} />
        </div>
      </header>
      <div className="mp-body">{children}</div>
    </section>
  );
}

function StatWidget({ widget, onUpdate, onRemove }: { widget: Widget; onUpdate: (p: Partial<Widget>) => void; onRemove: () => void }) {
  const { profile } = useAuth();
  const { data, loading } = useWidgetData(widget, profile?.id);
  const def = WIDGET_DEFS.find((d) => d.type === widget.type)!;
  const v = Number(data?.value ?? 0), p = Number(data?.previous ?? 0);
  const cmp = widget.comparePrev && widgetSupportsCompare(widget.type) && data?.previous != null;
  const up = v > p, same = v === p;
  const good = same ? 'eq' : (up !== BAD_WHEN_UP.includes(widget.type)) ? 'up' : 'down';
  const tone = widget.type === 'late_tasks' && v > 0 ? 'r' : widget.type === 'completed_tasks' ? 'g' : '';
  const period = widget.type === 'monthly_score' ? 'Mês atual' : DATE_RANGES.find((d) => d.value === widget.dateRange)?.label;
  return (
    <Shell widget={widget} title={def.label} sub={period} onUpdate={onUpdate} onRemove={onRemove} className="mp-stat">
      {loading ? <Skeleton className="h-9 w-20 rounded-lg" /> : (
        <div className="mp-kpi">
          <b className={tone}>{v.toLocaleString('pt-BR')}{data?.suffix || ''}</b>
          {cmp ? <span className={cn('mp-delta', good)}>{formatDelta(v, p)}</span> : null}
        </div>
      )}
      <p className="mp-kpi-sub">
        {widget.type === 'monthly_score' && data ? `${data.completed ?? 0} concluídas · ${data.onTime ?? 0} no prazo · ${data.late ?? 0} com atraso` : cmp ? `Período anterior: ${p.toLocaleString('pt-BR')}${data?.suffix || ''}` : def.description}
      </p>
    </Shell>
  );
}

function ChartWidget({ widget, onUpdate, onRemove }: { widget: Widget; onUpdate: (p: Partial<Widget>) => void; onRemove: () => void }) {
  const { profile } = useAuth();
  const { data, loading } = useWidgetData(widget, profile?.id);
  const def = WIDGET_DEFS.find((d) => d.type === widget.type)!;
  const kind = KIND(widget.type);
  const variant = widget.chartVariant || getDefaultChartVariant(widget.type) || 'bar';
  const period = DATE_RANGES.find((d) => d.value === widget.dateRange)?.label;
  let sub: React.ReactNode = period;
  let body: React.ReactNode;
  if (loading && !data) body = <ChartSkeleton height="h-full" />;
  else if (kind === 'trend') {
    const labels: string[] = data?.labels || []; const series: Series[] = data?.series || [];
    const empty = !series.some((s) => s.values.some((x) => x > 0));
    sub = <>{period}{series.length ? <> · <TrendLegend series={series} /></> : null}</>;
    body = !labels.length || empty ? <Empty /> : variant === 'bar' ? <ColumnChart labels={labels} series={series} /> : <TrendChart labels={labels} series={series} />;
  } else {
    const items: (Slice & { prev?: number })[] = data?.items || [];
    const g = GROUPS.find(([k]) => k === (widget.groupBy || defaultGroup(widget.type)))?.[1];
    sub = <>{period} · por {g?.toLowerCase()}{widget.comparePrev ? ' · comparado ao anterior' : ''}</>;
    body = !items.some((i) => i.value > 0 || (i.prev || 0) > 0) ? <Empty /> : variant === 'bar' || widget.comparePrev ? <BarRows items={items} /> : <DonutChart items={items} caption="tarefas" />;
  }
  return <Shell widget={widget} title={def.label} sub={sub} onUpdate={onUpdate} onRemove={onRemove}>{body}</Shell>;
}

function Empty() {
  return <div className="mp-empty"><BarChart2 className="h-6 w-6" /><span>Sem dados neste período</span><small>Troque o período ou os dados no botão “Dados”.</small></div>;
}

// ─── Main Section ─────────────────────────────────────────────────────────────

export function MyDashboardSection() {
  const [widgets, setWidgets] = useState<Widget[]>(() => loadWidgets());
  const [showPicker, setShowPicker] = useState(false);
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const persist = (w: Widget[]) => { const n = w.map(normalizeWidget); setWidgets(n); saveWidgets(n); };
  const update = (id: string, p: Partial<Widget>) => persist(widgets.map((w) => (w.id === id ? { ...w, ...p } : w)));
  const addWidget = (type: WidgetType) => {
    const def = WIDGET_DEFS.find((d) => d.type === type)!;
    persist([...widgets, { id: generateId(), type, size: def.defaultSize, dateRange: type === 'score_comparison' ? '6m' : '30d', chartVariant: getDefaultChartVariant(type), comparePrev: false }]);
    setShowPicker(false);
  };
  const removeWidget = (id: string) => persist(widgets.filter((w) => w.id !== id));

  const onDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (dragIdx === null || dragIdx === index) return;
    const next = [...widgets]; const [m] = next.splice(dragIdx, 1); next.splice(index, 0, m);
    setWidgets(next); setDragIdx(index);
  };

  const span: Record<WidgetSize, string> = { sm: 'mp-s1', md: 'mp-s2', lg: 'mp-s3' };
  return (
    <div className="mp-pg">
      <div className="mp-top">
        <Button onClick={() => setShowPicker(true)} className="gap-2" size="sm"><Plus className="h-4 w-4" />Adicionar widget</Button>
      </div>
      <div className="mp-scroll">
        {widgets.length === 0 ? (
          <div className="mp-none">
            <LayoutDashboard className="h-8 w-8" />
            <h3>Seu painel está vazio</h3>
            <p>Adicione widgets para acompanhar suas tarefas, mensagens e score.</p>
            <Button onClick={() => setShowPicker(true)} className="gap-2"><Plus className="h-4 w-4" />Adicionar widget</Button>
          </div>
        ) : (
          <div className="mp-grid">
            <AnimatePresence initial={false}>
              {widgets.map((widget, index) => (
                <motion.div key={widget.id} layout initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }} transition={{ duration: 0.18 }}
                  className={cn('mp-cell', span[widget.size], STAT_TYPES.includes(widget.type) ? 'mp-h-stat' : `mp-h-${widget.size}`, dragIdx === index && 'mp-dragging')}
                  draggable
                  onDragStart={(e) => { setDragIdx(index); (e as unknown as React.DragEvent).dataTransfer.effectAllowed = 'move'; }}
                  onDragOver={(e) => onDragOver(e as unknown as React.DragEvent, index)}
                  onDragEnd={() => { setDragIdx(null); saveWidgets(widgets); }}>
                  {STAT_TYPES.includes(widget.type)
                    ? <StatWidget widget={widget} onUpdate={(p) => update(widget.id, p)} onRemove={() => removeWidget(widget.id)} />
                    : <ChartWidget widget={widget} onUpdate={(p) => update(widget.id, p)} onRemove={() => removeWidget(widget.id)} />}
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>

      <Dialog open={showPicker} onOpenChange={setShowPicker}>
        <DialogContent className="max-w-2xl flex flex-col">
          <DialogHeader><DialogTitle>Adicionar widget</DialogTitle></DialogHeader>
          <div className="mp-pick min-h-0 flex-1 overflow-auto">
            {WIDGET_DEFS.map((def) => (
              <button key={def.type} type="button" onClick={() => addWidget(def.type)}>
                <span className="ic">{def.icon}</span>
                <span className="tx"><b>{def.label}</b><small>{def.description}</small></span>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
