import { useState, useRef, useCallback, useEffect } from 'react';
import { TemplateOffsetEditor } from '@/components/tasks/DuplicateTemplatesDialog';
import { CardApproval } from './CardApproval';
import { useDbFeature } from '@/hooks/useDbFeature';
import { CardExtrasPanel } from '@/components/tasks/CardExtrasPanel';
import { TaskTimeTracker } from '@/components/tasks/TaskTimeTracker';
import { toast } from 'sonner';
import {
  ArrowRight, Calendar as CalendarIcon, CheckCircle2, CheckSquare, ChevronDown, ChevronRight,
  Eye, EyeOff, Image, Loader2, MessageSquare, Palette, Plus, Tag, Trash2, Users, X, Zap, Bell, Move, Copy, Layout,
  Bold, Italic, Strikethrough, List, Type, Minus, Search, Upload, Siren, Signal, MoreHorizontal, Timer, Link as LinkIcon2, Link2, BadgeCheck
} from 'lucide-react';
import { PanelRightOpen, PanelRightClose } from 'lucide-react';
import { Calendar } from '@/components/ui/calendar';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Progress } from '@/components/ui/progress';
import { BoardTask } from '@/hooks/useBoardTasks';
import { useTaskComments } from '@/hooks/useTasks';
import { useSubtasks } from '@/hooks/useSubtasks';
import { useSubtaskGroups } from '@/hooks/useSubtaskGroups';
import { useTaskActivities, TaskActivity } from '@/hooks/useTaskActivities';
import { TaskLabel } from '@/hooks/useTaskLabels';
import { useTaskDecisions } from '@/hooks/useTaskDecisions';
import { useIsMobile } from '@/hooks/use-mobile';
import { useWarRoomLockedTasks } from '@/hooks/useWarRooms';
import { useFileUpload } from '@/hooks/useFileUpload';
import { PRIORITIES, getInitials, getCoverDisplay } from './taskConstants';
import { TaskCompletionReport } from './TaskCompletionReport';
import { SubtaskList } from './SubtaskList';
import { SignedStorageImage, SignedStorageLink } from '@/components/common/SignedStorageMedia';
import { cn } from '@/lib/utils';

// Colorblind patterns as SVG data URIs
const COLORBLIND_PATTERNS: Record<string, string> = {
  '#22c55e': 'url("data:image/svg+xml,%3Csvg width=\'8\' height=\'8\' viewBox=\'0 0 8 8\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cpath d=\'M0 0L4 4L0 8M4 0L8 4L4 8\' stroke=\'rgba(255,255,255,0.5)\' stroke-width=\'1\' fill=\'none\'/%3E%3C/svg%3E")',
  '#a3a306': 'url("data:image/svg+xml,%3Csvg width=\'8\' height=\'8\' viewBox=\'0 0 8 8\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Ccircle cx=\'2\' cy=\'2\' r=\'1.5\' fill=\'rgba(255,255,255,0.5)\'/%3E%3Ccircle cx=\'6\' cy=\'6\' r=\'1.5\' fill=\'rgba(255,255,255,0.5)\'/%3E%3C/svg%3E")',
  '#f97316': 'url("data:image/svg+xml,%3Csvg width=\'8\' height=\'8\' viewBox=\'0 0 8 8\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cline x1=\'0\' y1=\'0\' x2=\'8\' y2=\'8\' stroke=\'rgba(255,255,255,0.5)\' stroke-width=\'1.5\'/%3E%3C/svg%3E")',
  '#ef4444': 'url("data:image/svg+xml,%3Csvg width=\'8\' height=\'8\' viewBox=\'0 0 8 8\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Crect x=\'1\' y=\'1\' width=\'2\' height=\'6\' fill=\'rgba(255,255,255,0.5)\'/%3E%3Crect x=\'5\' y=\'1\' width=\'2\' height=\'6\' fill=\'rgba(255,255,255,0.5)\'/%3E%3C/svg%3E")',
  '#8b5cf6': 'url("data:image/svg+xml,%3Csvg width=\'8\' height=\'8\' viewBox=\'0 0 8 8\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cline x1=\'0\' y1=\'4\' x2=\'8\' y2=\'4\' stroke=\'rgba(255,255,255,0.5)\' stroke-width=\'1.5\'/%3E%3C/svg%3E")',
  '#3b82f6': 'url("data:image/svg+xml,%3Csvg width=\'8\' height=\'8\' viewBox=\'0 0 8 8\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cline x1=\'0\' y1=\'8\' x2=\'8\' y2=\'0\' stroke=\'rgba(255,255,255,0.5)\' stroke-width=\'1.5\'/%3E%3Cline x1=\'0\' y1=\'0\' x2=\'8\' y2=\'8\' stroke=\'rgba(255,255,255,0.5)\' stroke-width=\'1.5\'/%3E%3C/svg%3E")',
  '#6366f1': 'url("data:image/svg+xml,%3Csvg width=\'6\' height=\'6\' viewBox=\'0 0 6 6\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Ccircle cx=\'3\' cy=\'3\' r=\'1\' fill=\'rgba(255,255,255,0.5)\'/%3E%3C/svg%3E")',
};

function getPatternForColor(color: string): string | undefined {
  const lc = color.toLowerCase();
  return COLORBLIND_PATTERNS[lc] || Object.values(COLORBLIND_PATTERNS)[Math.abs(hashCode(lc)) % Object.values(COLORBLIND_PATTERNS).length];
}
function hashCode(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  return h;
}

const LABEL_COLORS = [
  '#22c55e', '#a3a306', '#f97316', '#ef4444', '#8b5cf6', '#3b82f6',
  '#ec4899', '#14b8a6', '#64748b', '#000000',
];

const COVER_COLORS = [
  { id: 'blue', color: 'bg-blue-500' },
  { id: 'green', color: 'bg-green-500' },
  { id: 'yellow', color: 'bg-yellow-500' },
  { id: 'red', color: 'bg-red-500' },
  { id: 'purple', color: 'bg-purple-500' },
  { id: 'pink', color: 'bg-pink-500' },
  { id: 'orange', color: 'bg-orange-500' },
];

const REMINDER_OPTIONS = [
  { value: 'none', label: 'Sem lembrete' },
  { value: '5', label: '5 minutos antes' },
  { value: '15', label: '15 minutos antes' },
  { value: '30', label: '30 minutos antes' },
  { value: '60', label: '1 hora antes' },
  { value: '120', label: '2 horas antes' },
  { value: '1440', label: '1 dia antes' },
  { value: '2880', label: '2 dias antes' },
];

const ACTIVITY_ICONS: Record<string, any> = {
  move: Move,
  complete: CheckCircle2,
  label: Tag,
  assign: Users,
  create: Plus,
  automation: Zap,
};

// Simple rich text renderer for descriptions
function RichDescription({ text }: { text: string }) {
  const processLine = (line: string, idx: number) => {
    // attachments copied from a chat message ("📷 [name](url)" / "📎 [name](url)") open like in the chat
    const att = line.match(/^(📷|📎) \[(.+?)\]\((.+?)\)$/);
    if (att) return (
      <SignedStorageLink key={idx} url={att[3]} className="flex w-fit max-w-full items-center gap-2 rounded-[10px] border border-border bg-muted/40 px-2.5 py-1.5 text-sm hover:bg-muted">
        {att[1] === '📷' ? <SignedStorageImage url={att[3]} alt={att[2]} className="h-10 w-10 rounded-md object-cover" /> : <span className="flex h-8 w-8 items-center justify-center rounded-md bg-primary/10 text-[10px] font-bold uppercase text-primary">{att[2].split('.').pop()?.slice(0, 4) || 'ARQ'}</span>}
        <span className="min-w-0 truncate">{att[2]}</span>
      </SignedStorageLink>
    );
    const parts: React.ReactNode[] = [];
    let remaining = line;
    let key = 0;
    
    const regex = /(\*\*(.+?)\*\*|\*(.+?)\*|~~(.+?)~~|`(.+?)`)/g;
    let lastIndex = 0;
    let match;
    
    while ((match = regex.exec(remaining)) !== null) {
      if (match.index > lastIndex) {
        parts.push(<span key={key++}>{remaining.slice(lastIndex, match.index)}</span>);
      }
      if (match[2]) parts.push(<strong key={key++} className="font-bold">{match[2]}</strong>);
      else if (match[3]) parts.push(<em key={key++} className="italic">{match[3]}</em>);
      else if (match[4]) parts.push(<span key={key++} className="line-through text-muted-foreground">{match[4]}</span>);
      else if (match[5]) parts.push(<code key={key++} className="bg-muted px-1 py-0.5 rounded text-xs font-mono">{match[5]}</code>);
      lastIndex = match.index + match[0].length;
    }
    if (lastIndex < remaining.length) {
      parts.push(<span key={key++}>{remaining.slice(lastIndex)}</span>);
    }
    
    return <p key={idx} className="min-h-[1.5em]">{parts.length > 0 ? parts : line || '\u00A0'}</p>;
  };

  return (
    <div className="text-foreground text-[15px] leading-relaxed space-y-1.5">
      {text.split('\n').map((line, idx) => processLine(line, idx))}
    </div>
  );
}

// Trello-style description editor with toolbar and live preview
function DescriptionEditor({ value, onSave, onCancel }: { value: string; onSave: (v: string) => void; onCancel: () => void }) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(value);
  const [showPreview, setShowPreview] = useState(false);

  const wrapSelection = useCallback((before: string, after: string) => {
    const ta = textareaRef.current;
    if (!ta) return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const selected = text.slice(start, end);
    const newText = text.slice(0, start) + before + selected + after + text.slice(end);
    setText(newText);
    setTimeout(() => {
      ta.focus();
      ta.setSelectionRange(start + before.length, end + before.length);
    }, 0);
  }, [text]);

  const insertAtCursor = useCallback((insert: string) => {
    const ta = textareaRef.current;
    if (!ta) return;
    const start = ta.selectionStart;
    const newText = text.slice(0, start) + insert + text.slice(start);
    setText(newText);
    setTimeout(() => {
      ta.focus();
      ta.setSelectionRange(start + insert.length, start + insert.length);
    }, 0);
  }, [text]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.ctrlKey || e.metaKey) {
      if (e.key === 'b') { e.preventDefault(); wrapSelection('**', '**'); }
      else if (e.key === 'i') { e.preventDefault(); wrapSelection('*', '*'); }
      else if (e.key === 's') { e.preventDefault(); onSave(text); }
    }
  }, [wrapSelection, text, onSave]);

  return (
    <div className="border border-border rounded-lg overflow-hidden bg-background">
      {/* Toolbar */}
      <div className="flex items-center gap-0.5 px-2 py-1.5 border-b border-border bg-muted/40 flex-wrap">
        <Button variant="ghost" size="icon" className="h-7 w-7" title="Negrito (Ctrl+B)" onClick={() => wrapSelection('**', '**')}>
          <Bold className="h-3.5 w-3.5" />
        </Button>
        <Button variant="ghost" size="icon" className="h-7 w-7" title="Itálico (Ctrl+I)" onClick={() => wrapSelection('*', '*')}>
          <Italic className="h-3.5 w-3.5" />
        </Button>
        <Button variant="ghost" size="icon" className="h-7 w-7" title="Tachado" onClick={() => wrapSelection('~~', '~~')}>
          <Strikethrough className="h-3.5 w-3.5" />
        </Button>
        <div className="w-px h-5 bg-border mx-1" />
        <Button variant="ghost" size="icon" className="h-7 w-7" title="Lista" onClick={() => insertAtCursor('\n- ')}>
          <List className="h-3.5 w-3.5" />
        </Button>
        <Button variant="ghost" size="icon" className="h-7 w-7" title="Código" onClick={() => wrapSelection('`', '`')}>
          <Type className="h-3.5 w-3.5" />
        </Button>
        <Button variant="ghost" size="icon" className="h-7 w-7" title="Linha" onClick={() => insertAtCursor('\n---\n')}>
          <Minus className="h-3.5 w-3.5" />
        </Button>
        <div className="w-px h-5 bg-border mx-1" />
        <Button
          variant={showPreview ? "secondary" : "ghost"}
          size="sm"
          className="h-7 text-xs px-2"
          onClick={() => setShowPreview(!showPreview)}
        >
          <Eye className="h-3.5 w-3.5 mr-1" /> Pré-visualizar
        </Button>
      </div>
      {/* Editor or Preview */}
      {showPreview ? (
        <div className="w-full min-h-[160px] p-3 text-[15px] leading-relaxed bg-background">
          <RichDescription text={text || 'Nada para visualizar...'} />
        </div>
      ) : (
        <textarea
          ref={textareaRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          className="w-full min-h-[160px] p-3 text-[15px] leading-relaxed bg-background text-foreground resize-y outline-none placeholder:text-muted-foreground"
          placeholder="Adicione uma descrição mais detalhada..."
          autoFocus
        />
      )}
      {/* Actions */}
      <div className="flex items-center gap-2 px-3 py-2 border-t border-border bg-muted/20">
        <Button size="sm" onClick={() => onSave(text)}>Salvar</Button>
        <Button variant="ghost" size="sm" onClick={onCancel}>Cancelar</Button>
      </div>
    </div>
  );
}

interface TaskDetailDialogProps {
  task: BoardTask | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onUpdateTask?: (taskId: string, updates: Record<string, any>) => Promise<any>;
  taskLabels?: TaskLabel[];
  allLabels?: TaskLabel[];
  onToggleLabel?: (taskId: string, labelId: string) => void;
  onCreateLabel?: (name: string, color: string) => Promise<any>;
  onDeleteLabel?: (labelId: string) => Promise<any>;
  boardId?: string | null;
  onOpenAutomation?: (taskId: string) => void;
  columns?: { id: string; title: string; color: string }[];
  onDuplicateTemplate?: (template: BoardTask, targetColumnId: string) => void;
  onMakeTemplate?: (taskId: string) => void;
  boardMembers?: { id: string; user_id: string; profile_id: string; role: string; profile?: any }[];
  getTaskAssignees?: (taskId: string) => any[];
  onSetTaskAssignees?: (taskId: string, profileIds: string[]) => Promise<any>;
  allUsers?: { id: string; name: string; display_name: string | null; avatar_url: string | null }[];
  /** desktop: dark glass look (Personalização do quadro) */
  glass?: boolean;
  /** desktop: clicking a stage in the header moves the card to that column */
  onMoveColumn?: (columnId: string) => void;
}

export function TaskDetailDialog({ task, open, onOpenChange, onUpdateTask, taskLabels, allLabels, onToggleLabel, onCreateLabel, onDeleteLabel, boardId, onOpenAutomation, columns, onDuplicateTemplate, onMakeTemplate, boardMembers, getTaskAssignees, onSetTaskAssignees, allUsers, glass, onMoveColumn }: TaskDetailDialogProps) {
  const isMobile = useIsMobile();
  // extras (tempo, links, dependências) stay hidden until they have content or the person opens them in "Mais"
  const [extraOpen, setExtraOpen] = useState<Set<string>>(new Set());
  const [moreOpen, setMoreOpen] = useState(false);
  // desktop: the card opens as a compact side panel; comments/activity appear only when expanded (remembered)
  const [wide, setWide] = useState(() => { try { return localStorage.getItem('ewvon:card-wide') === '1'; } catch { return false; } });
  const toggleWide = () => setWide((w) => { const n = !w; try { localStorage.setItem('ewvon:card-wide', n ? '1' : '0'); } catch { /* storage blocked */ } return n; });
  const hasApprovals = useDbFeature('task_approvals');
  const extraTask = task?.id;
  const [extraFor, setExtraFor] = useState<string | undefined>(extraTask);
  if (extraFor !== extraTask) { setExtraFor(extraTask); setExtraOpen(new Set()); }
  const warLocks = useWarRoomLockedTasks();
  const warLocked = !!task && warLocks.has(task.id);
  const L = (node: React.ReactNode) => (warLocked ? <div className="wr-lock">{node}</div> : node);
  const lockedMsg = () => { toast.error('Card controlado pela War Room: só é possível concluir as subtarefas.'); return Promise.resolve(false as any); };
  const renderWarBanner = () => warLocked ? (
    <div className="mx-4 mt-3 flex items-center gap-2 rounded-md border border-[#C62828]/30 bg-[#FDECEC] px-3 py-2 text-xs font-medium text-[#C62828]">
      <Siren className="h-4 w-4 shrink-0" /> Card controlado por uma War Room ativa. Título, descrição e prazo vêm da sala; as subtarefas são a timeline e só podem ser concluídas. Ao encerrar a sala, o card vai para Concluída.
    </div>
  ) : null;
  const { comments, addComment, loading: commentsLoading } = useTaskComments(task?.id || null);
  // smooth opening: the slide runs first, the secondary blocks (time, approval, links, activity timeline) mount right after it
  const [heavy, setHeavy] = useState(false);
  useEffect(() => {
    if (!open) { setHeavy(false); return; }
    let t = 0; const r = requestAnimationFrame(() => { t = window.setTimeout(() => setHeavy(true), 560); });
    return () => { cancelAnimationFrame(r); window.clearTimeout(t); };
  }, [open, task?.id]);
  const { subtasks, addSubtask, toggleSubtask, deleteSubtask, updateSubtask, reorderSubtasks, completed, total, loading: subtasksLoading } = useSubtasks(task?.id || null, boardId);
  const { groups, addGroup, deleteGroup, loading: groupsLoading } = useSubtaskGroups(task?.id || null);
  const { activities, loading: activitiesLoading } = useTaskActivities(task?.id || null);
  const { uploadFile, uploading: uploadingCover } = useFileUpload();

  const [newComment, setNewComment] = useState('');
  const [newGroupSubtask, setNewGroupSubtask] = useState<Record<string, string>>({});
  const [newSubtask, setNewSubtask] = useState('');
  const [sending, setSending] = useState(false);
  const [showLabelPicker, setShowLabelPicker] = useState(false);
  const [showAddGroup, setShowAddGroup] = useState(false);
  const [newGroupTitle, setNewGroupTitle] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [activeAddItem, setActiveAddItem] = useState<string | null>(null);
  const [showActivity, setShowActivity] = useState(true);
  const [reminderValue, setReminderValue] = useState<string>('none');
  const [editingDescription, setEditingDescription] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleValue, setTitleValue] = useState('');
  const [labelSearch, setLabelSearch] = useState('');
  const [colorblindMode, setColorblindMode] = useState(false);
  const [creatingLabel, setCreatingLabel] = useState(false);
  const [newLabelName, setNewLabelName] = useState('');
  const [newLabelColor, setNewLabelColor] = useState('#22c55e');
  const [showDecisions, setShowDecisions] = useState(false);
  const [newDecisionText, setNewDecisionText] = useState('');
  const [newDecisionResponsible, setNewDecisionResponsible] = useState('');
  const [newDecisionDate, setNewDecisionDate] = useState('');

  const { decisions, addDecision, deleteDecision, loading: decisionsLoading } = useTaskDecisions(task?.id || null);

  // Checklists start CLOSED every time a card is opened (owner's request); the person opens the one they need.
  // Detalhes and Campos open CLOSED (like the checklists) every time a card is opened
  const [detOpen, setDetOpen] = useState(false);
  const [fldOpen, setFldOpen] = useState(false);
  useEffect(() => { setDetOpen(false); setFldOpen(false); }, [task?.id]);
  const collapsedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!task || !groups.length || collapsedFor.current === task.id) return;
    collapsedFor.current = task.id;
    setCollapsedGroups(new Set(groups.map((g) => g.id)));
  }, [task?.id, groups]);

  if (!task) return null;

  const handleAddComment = async () => {
    if (!newComment.trim()) return;
    setSending(true);
    await addComment(newComment.trim());
    setNewComment('');
    setSending(false);
  };

  const handleAddSubtask = async (groupId?: string | null) => {
    const text = groupId ? (newGroupSubtask[groupId] || '') : newSubtask;
    if (!text.trim()) return;
    await addSubtask(text.trim(), groupId);
    if (groupId) {
      setNewGroupSubtask(prev => ({ ...prev, [groupId]: '' }));
    } else {
      setNewSubtask('');
    }
  };

  const handleAddGroup = async () => {
    if (!newGroupTitle.trim()) return;
    await addGroup(newGroupTitle.trim());
    setNewGroupTitle('');
    setShowAddGroup(false);
  };

  const toggleGroupCollapse = (groupId: string) => {
    setCollapsedGroups(prev => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const handleSaveReminder = async (minutes: string) => {
    setReminderValue(minutes);
    if (onUpdateTask && task) {
      await onUpdateTask(task.id, { reminder_minutes: minutes === 'none' ? null : parseInt(minutes) });
    }
  };

  const cover = getCoverDisplay(task.cover_image);
  const ungroupedSubtasks = subtasks.filter(s => !s.group_id);
  const overallProgress = total > 0 ? Math.round((completed / total) * 100) : 0;

  // Merge comments and activities into timeline
  type TimelineItem =
    | { kind: 'comment'; id: string; content: string; created_at: string; author?: any }
    | { kind: 'activity'; id: string; description: string; created_at: string; user_name: string; action_type: string };

  const timeline: TimelineItem[] = [
    ...comments.map(c => ({ kind: 'comment' as const, ...c })),
    ...(showActivity ? activities.map(a => ({ kind: 'activity' as const, ...a })) : []),
  ].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

  // ===== Shared render sections =====

  const renderTemplateBanner = () => task.is_template ? (<>
    <div className="mx-4 mt-3 mb-1 rounded-lg bg-primary/5 border border-primary/20 p-3 flex items-center gap-3">
      <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
        <Layout className="h-5 w-5 text-primary" />
      </div>
      <div className="flex-1">
        <p className="text-sm font-medium text-foreground">Este é um template de cartão.</p>
        <p className="text-xs text-muted-foreground">Use-o como base para criar novos cartões.</p>
      </div>
      {columns && onDuplicateTemplate && (
        <Popover>
          <PopoverTrigger asChild>
            <Button size="sm" className="gap-1.5 rounded-md text-xs bg-primary text-primary-foreground hover:bg-primary/90">
              <Copy className="h-3.5 w-3.5" /> Criar cartão com base em template
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-48 p-1" align="end">
            {columns.map(c => (
              <button
                key={c.id}
                onClick={() => { onDuplicateTemplate(task, c.id); onOpenChange(false); }}
                className="flex items-center gap-2 w-full px-3 py-2 text-sm hover:bg-muted rounded-md transition-colors"
              >
                <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                {c.title}
              </button>
            ))}
          </PopoverContent>
        </Popover>
      )}
    </div>
    <div className="mx-4 mb-1"><TemplateOffsetEditor taskId={task.id} /></div>
  </>) : null;

  const renderCover = () => (
    <>
      {cover.type === 'color' && <div className={cn('h-3 rounded-t-lg', cover.value)} />}
      {cover.type === 'image' && (
        <div className={cn(isMobile ? 'h-28' : 'h-40', 'rounded-t-lg overflow-hidden')}>
          <SignedStorageImage url={cover.value} alt="Capa" className="w-full h-full object-cover" />
        </div>
      )}
    </>
  );

  const curCol = (columns || []).find((c) => c.id === task.status);
  const dueInfo = (() => {
    if (!task.due_date) return null;
    const d = new Date(task.due_date); const done = !!task.completed_at;
    const days = Math.ceil((d.getTime() - Date.now()) / 86400000);
    const txt = d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '');
    return { txt, cls: done ? 'ok' : days < 0 ? 'late' : days <= 2 ? 'soon' : '', hint: done ? 'Concluído' : days < 0 ? `${-days} dia${days === -1 ? '' : 's'} de atraso` : days === 0 ? 'Vence hoje' : `Faltam ${days} dia${days === 1 ? '' : 's'}` };
  })();
  const stages = (columns || []).filter((c) => !(c as { is_template_column?: boolean }).is_template_column);
  const stageIdx = stages.findIndex((c) => c.id === task.status);
  const renderStages = () => (!isMobile && onMoveColumn && !task.is_template && stages.length > 1 && stageIdx >= 0) ? (
    <div className="tdx-stages" role="group" aria-label="Etapa do card">
      {stages.map((c, i) => (
        <button key={c.id} type="button" disabled={warLocked}
          className={cn('tdx-stage', i < stageIdx && 'past', i === stageIdx && 'cur')}
          style={{ ['--sc' as string]: c.color || '#64748b' }}
          aria-current={i === stageIdx ? 'step' : undefined}
          title={i === stageIdx ? `Etapa atual: ${c.title}` : `Mover para ${c.title}`}
          onClick={() => { if (i !== stageIdx) onMoveColumn(c.id); }}>
          <span>{c.title}</span>
        </button>
      ))}
    </div>
  ) : null;
  const renderHeader = (imgBg = false) => (
    <div className={cn('tdx-head px-4 pt-3 pb-2', imgBg && cover.type === 'image' && 'tdx-head-img')} style={{ ['--colc' as string]: curCol?.color || 'hsl(var(--primary))' }}>
      {imgBg && cover.type === 'image' ? <div className="tdx-hbg" aria-hidden><SignedStorageImage url={cover.value} alt="" className="w-full h-full object-cover" /></div> : null}
      {renderStages()}
      <div className="flex items-center gap-2 flex-wrap mb-2">
        <Badge variant="outline" className="tlbl">#{task.task_number}</Badge>
        <Badge className={cn('tlbl',
          task.priority === 'urgent' && 'bg-red-500',
          task.priority === 'high' && 'bg-orange-500',
          task.priority === 'medium' && 'bg-blue-500',
          task.priority === 'low' && 'bg-gray-500', 'text-white'
        )}>
          {PRIORITIES.find(p => p.id === task.priority)?.label}
        </Badge>
        {taskLabels && taskLabels.map(l => (
          <Badge key={l.id} className="tlbl text-white" style={{ backgroundColor: l.color }}>{l.name}</Badge>
        ))}
      </div>
      {editingTitle ? (
        <div className="flex items-center gap-2">
          <Input
            value={titleValue}
            onChange={e => setTitleValue(e.target.value)}
            className="text-xl font-bold"
            autoFocus
            onKeyDown={e => {
              if (e.key === 'Enter') {
                if (titleValue.trim() && titleValue !== task.title) {
                  onUpdateTask?.(task.id, { title: titleValue.trim() });
                }
                setEditingTitle(false);
              }
              if (e.key === 'Escape') {
                setTitleValue(task.title);
                setEditingTitle(false);
              }
            }}
            onBlur={() => {
              if (titleValue.trim() && titleValue !== task.title) {
                onUpdateTask?.(task.id, { title: titleValue.trim() });
              }
              setEditingTitle(false);
            }}
          />
        </div>
      ) : (
        <h2
          className="tdx-title text-xl font-bold text-foreground cursor-pointer hover:bg-muted/50 rounded px-1 -mx-1 transition-colors"
          onDoubleClick={() => { setTitleValue(task.title); setEditingTitle(true); }}
        >
          {task.title}
        </h2>
      )}
    </div>
  );

  const filteredLabels = (allLabels || []).filter(l =>
    !labelSearch || l.name.toLowerCase().includes(labelSearch.toLowerCase())
  );

  const handleCreateNewLabel = async () => {
    if (!newLabelName.trim() || !onCreateLabel) return;
    const result = await onCreateLabel(newLabelName.trim(), newLabelColor);
    if (!result?.error) {
      setNewLabelName('');
      setNewLabelColor(LABEL_COLORS[0]);
      setCreatingLabel(false);
    }
  };

  const renderActionButtons = () => (
    <div className="px-4 py-2">
      <div className="flex flex-wrap gap-1.5">
        {/* Etiquetas Popover - Trello style */}
        <Popover open={showLabelPicker} onOpenChange={(o) => { setShowLabelPicker(o); if (!o) { setCreatingLabel(false); setLabelSearch(''); } }}>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="gap-1.5 rounded-md h-8 text-xs">
              <Tag className="h-3.5 w-3.5" /> Etiquetas
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-72 p-0" align="start" sideOffset={8}>
            {creatingLabel ? (
              /* Create new label view */
              <div className="p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setCreatingLabel(false)}>
                    <ChevronDown className="h-3.5 w-3.5 rotate-90" />
                  </Button>
                  <h4 className="text-sm font-semibold">Criar uma nova etiqueta</h4>
                  <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => { setShowLabelPicker(false); setCreatingLabel(false); }}>
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
                {/* Preview */}
                <div
                  className="h-10 rounded-md flex items-center px-3 relative overflow-hidden"
                  style={{ backgroundColor: newLabelColor }}
                >
                  {colorblindMode && (
                    <div className="absolute inset-0 opacity-60" style={{ backgroundImage: getPatternForColor(newLabelColor), backgroundSize: '8px 8px' }} />
                  )}
                  <span className="text-white text-sm font-medium relative z-10">{newLabelName || 'Pré-visualização'}</span>
                </div>
                <Input
                  value={newLabelName}
                  onChange={(e) => setNewLabelName(e.target.value)}
                  placeholder="Nome da etiqueta"
                  className="h-8 text-sm"
                  onKeyDown={(e) => e.key === 'Enter' && handleCreateNewLabel()}
                />
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-1.5">Selecione uma cor</p>
                  <div className="grid grid-cols-5 gap-1.5">
                    {LABEL_COLORS.map(c => (
                      <button
                        key={c}
                        onClick={() => setNewLabelColor(c)}
                        className={cn(
                          'h-7 rounded-md transition-all relative overflow-hidden',
                          newLabelColor === c && 'ring-2 ring-foreground ring-offset-2 ring-offset-background'
                        )}
                        style={{ backgroundColor: c }}
                      >
                        {colorblindMode && (
                          <div className="absolute inset-0 opacity-60" style={{ backgroundImage: getPatternForColor(c), backgroundSize: '8px 8px' }} />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
                <Button size="sm" className="w-full" onClick={handleCreateNewLabel} disabled={!newLabelName.trim()}>
                  Criar
                </Button>
              </div>
            ) : (
              /* Label list view */
              <div className="p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold">Etiquetas</h4>
                  <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setShowLabelPicker(false)}>
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    value={labelSearch}
                    onChange={(e) => setLabelSearch(e.target.value)}
                    placeholder="Buscar etiquetas..."
                    className="h-8 text-sm pl-8"
                  />
                </div>
                <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Etiquetas</div>
                <div className="space-y-1 max-h-[200px] overflow-y-auto">
                  {filteredLabels.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-2">Nenhuma etiqueta encontrada</p>
                  ) : filteredLabels.map(l => {
                    const isAssigned = taskLabels?.some(tl => tl.id === l.id);
                    return (
                      <div key={l.id} className="flex items-center gap-1.5">
                        <Checkbox
                          checked={isAssigned}
                          onCheckedChange={() => onToggleLabel?.(task.id, l.id)}
                          className="h-4 w-4"
                        />
                       <button
                          onClick={() => onToggleLabel?.(task.id, l.id)}
                          className="flex-1 h-8 rounded-md flex items-center px-2.5 relative overflow-hidden transition-all hover:opacity-80"
                          style={{ backgroundColor: l.color }}
                        >
                          {colorblindMode && (
                            <div className="absolute inset-0 opacity-60" style={{ backgroundImage: getPatternForColor(l.color), backgroundSize: '8px 8px' }} />
                          )}
                          <span className="text-white text-xs font-medium relative z-10">{l.name}</span>
                        </button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 flex-shrink-0 text-destructive hover:text-destructive"
                          onClick={(e) => { e.stopPropagation(); onDeleteLabel?.(l.id); }}
                          title="Excluir etiqueta"
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    );
                  })}
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  className="w-full text-xs"
                  onClick={() => setCreatingLabel(true)}
                >
                  Criar uma nova etiqueta
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full text-xs text-muted-foreground gap-1.5"
                  onClick={() => setColorblindMode(!colorblindMode)}
                >
                  <Eye className="h-3 w-3" />
                  {colorblindMode ? 'Desativar modo daltônico' : 'Ativar modo daltônico'}
                </Button>
              </div>
            )}
          </PopoverContent>
        </Popover>

        {!task.is_template && (
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="gap-1.5 rounded-md h-8 text-xs">
              <CalendarIcon className="h-3.5 w-3.5" /> Datas
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto space-y-3 p-3" align="start">
            <h4 className="font-semibold text-sm">Data de término</h4>
            <Calendar
              mode="single"
              selected={task.due_date ? new Date(task.due_date) : undefined}
              onSelect={async (date) => {
                if (onUpdateTask && task) {
                  // Preserve existing time if set
                  if (date) {
                    const existing = task.due_date ? new Date(task.due_date) : null;
                    if (existing) {
                      date.setHours(existing.getHours(), existing.getMinutes());
                    }
                  }
                  await onUpdateTask(task.id, { due_date: date ? date.toISOString() : null });
                }
              }}
              locale={ptBR}
              className="pointer-events-auto"
              initialFocus
            />
            {task.due_date && (
              <div className="text-xs text-muted-foreground text-center">
                Selecionada: {new Date(task.due_date).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })}
              </div>
            )}
            {/* Hour selector */}
            <div className="border-t border-border pt-3 space-y-1.5">
              <div className="flex items-center gap-2">
                <CalendarIcon className="h-3.5 w-3.5 text-muted-foreground" />
                <p className="text-xs font-medium">Horário limite</p>
              </div>
              <Input
                key={`time-${task.id}-${task.due_date || ''}`}
                type="time"
                className="h-8 text-xs w-full"
                defaultValue={task.due_date ? new Date(task.due_date).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : ''}
                onBlur={async (e) => {
                  if (!onUpdateTask || !task || !task.due_date || !e.target.value) return;
                  const [h, m] = e.target.value.split(':').map(Number);
                  const d = new Date(task.due_date);
                  if (d.getHours() === h && d.getMinutes() === m) return;
                  d.setHours(h, m, 0, 0);
                  await onUpdateTask(task.id, { due_date: d.toISOString() });
                }}
                disabled={!task.due_date}
              />
              {!task.due_date && <p className="text-[10px] text-muted-foreground">Selecione uma data primeiro</p>}
            </div>
            <div className="border-t border-border pt-3 space-y-1.5">
              <div className="flex items-center gap-2">
                <CalendarIcon className="h-3.5 w-3.5 text-muted-foreground" />
                <p className="text-xs font-medium">Data de início <span className="font-normal text-muted-foreground">(linha do tempo)</span></p>
              </div>
              <Input
                key={`start-${task.id}-${(task as { start_date?: string | null }).start_date || ''}`}
                type="date"
                className="h-8 text-xs w-full"
                defaultValue={(() => { const v = (task as { start_date?: string | null }).start_date; if (!v) return ''; const d = new Date(v); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })()}
                onChange={async (e) => { const v = e.target.value; await onUpdateTask?.(task.id, { start_date: v ? new Date(`${v}T09:00:00`).toISOString() : null }); }}
              />
            </div>
            <div className="border-t border-border pt-3 space-y-1.5">
              <div className="flex items-center gap-2">
                <Bell className="h-3.5 w-3.5 text-muted-foreground" />
                <p className="text-xs font-medium">Definir lembrete</p>
              </div>
              <Select value={reminderValue} onValueChange={handleSaveReminder}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {REMINDER_OPTIONS.map(o => (
                    <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[10px] text-muted-foreground">Lembretes serão enviados a todos os membros deste cartão</p>
            </div>
          </PopoverContent>
        </Popover>
        )}
        <Button variant="outline" size="sm" className="gap-1.5 rounded-md h-8 text-xs" onClick={() => setShowAddGroup(true)}>
          <CheckSquare className="h-3.5 w-3.5" /> Checklist
        </Button>

        {/* Membros Popover */}
        {!task.is_template && boardMembers && (
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="gap-1.5 rounded-md h-8 text-xs">
                <Users className="h-3.5 w-3.5" /> Membros
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-72 p-0" align="start" sideOffset={8}>
              <div className="p-3 space-y-2">
                <h4 className="text-sm font-semibold">Membros</h4>
                {/* Responsável padrão */}
                <div>
                  <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">Responsável padrão</p>
                  {task.assignee && (
                    <div className="flex items-center gap-2 p-1.5 rounded-md bg-muted/50 mb-1">
                      <Avatar className="h-7 w-7">
                        <AvatarImage src={task.assignee.avatar_url || ''} />
                        <AvatarFallback className="text-[9px] bg-primary text-primary-foreground">{getInitials(task.assignee.display_name || task.assignee.name)}</AvatarFallback>
                      </Avatar>
                      <span className="text-sm font-medium flex-1">{task.assignee.display_name || task.assignee.name}</span>
                    </div>
                  )}
                  {allUsers && (
                    <Select
                      value={task.assigned_to || ''}
                      onValueChange={(value) => {
                        if (value === 'none') {
                          onUpdateTask?.(task.id, { assigned_to: null });
                        } else {
                          onUpdateTask?.(task.id, { assigned_to: value });
                        }
                      }}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Alterar responsável" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">
                          <span className="text-muted-foreground">Sem responsável</span>
                        </SelectItem>
                        {allUsers.map(u => (
                          <SelectItem key={u.id} value={u.id}>
                            <div className="flex items-center gap-2">
                              <Avatar className="h-5 w-5">
                                <AvatarImage src={u.avatar_url || ''} />
                                <AvatarFallback className="text-[7px] bg-muted">{getInitials(u.display_name || u.name)}</AvatarFallback>
                              </Avatar>
                              <span>{u.display_name || u.name}</span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
                {/* Sub-responsáveis */}
                {(() => {
                  const extras = getTaskAssignees ? getTaskAssignees(task.id) : [];
                  return (
                    <div>
                      <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">Sub-responsáveis</p>
                      {extras.length === 0 ? (
                        <p className="text-xs text-muted-foreground py-1">Nenhum sub-responsável</p>
                      ) : (
                        <div className="space-y-1">
                          {extras.map((a: any) => (
                            <div key={a.id} className="flex items-center gap-2 p-1.5 rounded-md hover:bg-muted/50 group">
                              <Avatar className="h-7 w-7">
                                <AvatarImage src={a.profile?.avatar_url || ''} />
                                <AvatarFallback className="text-[9px] bg-muted">{getInitials(a.profile?.display_name || a.profile?.name || '?')}</AvatarFallback>
                              </Avatar>
                              <span className="text-sm flex-1">{a.profile?.display_name || a.profile?.name}</span>
                              <Button
                                variant="ghost" size="icon" className="h-6 w-6 opacity-0 group-hover:opacity-100"
                                onClick={() => onSetTaskAssignees?.(task.id, extras.filter((e: any) => e.profile_id !== a.profile_id).map((e: any) => e.profile_id))}
                              >
                                <X className="h-3 w-3 text-destructive" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
                {/* Adicionar membro */}
                {allUsers && (
                  <div>
                    <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1 mt-2">Adicionar membro</p>
                    <ScrollArea className="max-h-[150px]">
                      <div className="space-y-0.5">
                        {allUsers.filter(u => {
                          const extras = getTaskAssignees ? getTaskAssignees(task.id) : [];
                          return u.id !== task.assigned_to && !extras.some((e: any) => e.profile_id === u.id);
                        }).map(u => (
                          <button
                            key={u.id}
                            className="flex items-center gap-2 w-full p-1.5 rounded-md hover:bg-muted/50 text-left"
                            onClick={() => {
                              const extras = getTaskAssignees ? getTaskAssignees(task.id) : [];
                              onSetTaskAssignees?.(task.id, [...extras.map((e: any) => e.profile_id), u.id]);
                            }}
                          >
                            <Avatar className="h-6 w-6">
                              <AvatarImage src={u.avatar_url || ''} />
                              <AvatarFallback className="text-[8px] bg-muted">{getInitials(u.display_name || u.name)}</AvatarFallback>
                            </Avatar>
                            <span className="text-xs">{u.display_name || u.name}</span>
                          </button>
                        ))}
                      </div>
                    </ScrollArea>
                  </div>
                )}
              </div>
            </PopoverContent>
          </Popover>
        )}

        {/* Capa Popover */}
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="gap-1.5 rounded-md h-8 text-xs">
              <Palette className="h-3.5 w-3.5" /> Capa
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-72 p-3" align="start" sideOffset={8}>
            <h4 className="text-sm font-semibold mb-2">Cor da capa</h4>
            <div className="grid grid-cols-4 gap-1.5 mb-3">
              <button
                onClick={() => onUpdateTask?.(task.id, { cover_image: null })}
                className={cn('h-8 rounded-md border-2 border-dashed border-border flex items-center justify-center text-[10px] text-muted-foreground', !task.cover_image && 'ring-2 ring-foreground ring-offset-2 ring-offset-background')}
              >
                <X className="h-3 w-3" />
              </button>
              {COVER_COLORS.map(c => (
                <button
                  key={c.id}
                  onClick={() => onUpdateTask?.(task.id, { cover_image: c.id })}
                  className={cn('h-8 rounded-md transition-all', c.color, task.cover_image === c.id && 'ring-2 ring-foreground ring-offset-2 ring-offset-background')}
                />
              ))}
            </div>
            <h4 className="text-sm font-semibold mb-2">Imagem de capa</h4>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" className="text-xs gap-1.5 flex-1" disabled={uploadingCover} onClick={() => {
                const input = document.createElement('input');
                input.type = 'file';
                input.accept = 'image/*';
                input.onchange = async (e) => {
                  const file = (e.target as HTMLInputElement).files?.[0];
                  if (!file) return;
                  const result = await uploadFile(file);
                  if (result?.url) await onUpdateTask?.(task.id, { cover_image: result.url });
                };
                input.click();
              }}>
                {uploadingCover ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />} Enviar imagem
              </Button>
            </div>
          </PopoverContent>
        </Popover>

        {/* Priority Popover */}
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="gap-1.5 rounded-md h-8 text-xs">
              <Signal className="h-3.5 w-3.5" /> Prioridade
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-48 p-2" align="start" sideOffset={8}>
            <h4 className="text-sm font-semibold mb-2">Prioridade</h4>
            <div className="space-y-1">
              {PRIORITIES.map(p => (
                <button
                  key={p.id}
                  onClick={() => onUpdateTask?.(task.id, { priority: p.id })}
                  className={cn(
                    'w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-sm transition-colors hover:bg-muted',
                    task.priority === p.id && 'bg-muted ring-1 ring-foreground/20'
                  )}
                >
                  <div className={cn('w-3 h-3 rounded-full', p.color)} />
                  {p.label}
                </button>
              ))}
            </div>
          </PopoverContent>
        </Popover>

        {/* Decisões: inside "Mais" (one row of buttons); templates have no "Mais", so they keep the button */}
        {task.is_template ? <Button
          variant={showDecisions ? "default" : "outline"}
          size="sm"
          className="gap-1.5 rounded-md h-8 text-xs"
          onClick={() => setShowDecisions(!showDecisions)}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          Decisões {decisions.length > 0 && `(${decisions.length})`}
        </Button> : null}
        {!task.is_template ? (
          <Popover open={moreOpen} onOpenChange={setMoreOpen}>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="gap-1.5 rounded-md h-8 text-xs"><MoreHorizontal className="h-3.5 w-3.5" /> Mais</Button>
            </PopoverTrigger>
            <PopoverContent className="w-60 p-1" align="start">
              <button type="button" className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left hover:bg-muted" onClick={() => { setShowDecisions(true); setMoreOpen(false); }}>
                <CheckCircle2 className="mt-0.5 h-4 w-4 text-muted-foreground" /><span><span className="block text-sm font-medium">Decisões{decisions.length > 0 ? ` (${decisions.length})` : ''}</span><span className="block text-xs text-muted-foreground">Registre o que foi decidido no card</span></span>
              </button>
              {([['time', Timer, 'Tempo', 'Cronômetro e horas gastas'], ['links', LinkIcon2, 'Links e arquivos', 'Drive, OneDrive, Dropbox, Figma…'], ['deps', Link2, 'Dependências', 'Este card espera outro terminar'], ['approval', BadgeCheck, 'Aprovação', 'Peça o ok de alguém antes de seguir']] as const).filter(([k]) => k !== 'approval' || hasApprovals).map(([k, Ic, l, h]) => (
                <button key={k} type="button" className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left hover:bg-muted" onClick={() => { setExtraOpen((x) => new Set(x).add(k)); setMoreOpen(false); }}>
                  <Ic className="mt-0.5 h-4 w-4 text-muted-foreground" /><span><span className="block text-sm font-medium">{l}</span><span className="block text-xs text-muted-foreground">{h}</span></span>
                </button>))}
            </PopoverContent>
          </Popover>) : null}
      </div>
    </div>
  );

  const renderDetails = () => (
    <div className={`tdx-props ${detOpen ? 'open' : ''}`}>
      <button type="button" className="tdx-tog" onClick={() => setDetOpen((v) => !v)} aria-expanded={detOpen}>
        <ChevronRight className="tdx-chev h-4 w-4" />
        <span className="tdx-h">Detalhes</span>
        {!detOpen ? <span className="tdx-sum"><i className="tdx-dot" /><span className="tdx-sum-t">{curCol?.title || '—'}</span>{dueInfo ? <em className={`tdx-due ${dueInfo.cls}`}>{dueInfo.txt} · {dueInfo.hint}</em> : null}</span> : null}
      </button>
      {detOpen ? <>
      <div className="tdx-prop"><span>Situação</span><b><i className="tdx-dot" />{curCol?.title || '—'}</b></div>
      <div className="tdx-prop"><span>Entrega</span><b>{task.due_date ? <>{new Date(task.due_date).toLocaleDateString('pt-BR')}{(() => { const d = new Date(task.due_date!); return (d.getHours() || d.getMinutes()) ? ` às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''; })()}{dueInfo ? <em className={`tdx-due ${dueInfo.cls}`}>{dueInfo.hint}</em> : null}</> : <small>Sem prazo</small>}</b></div>
      <div className="tdx-prop"><span>Responsável</span><b>{task.assignee ? <><Avatar className="h-6 w-6"><AvatarImage src={task.assignee.avatar_url || ''} /><AvatarFallback className="text-[10px] bg-primary text-primary-foreground">{getInitials(task.assignee.display_name || task.assignee.name)}</AvatarFallback></Avatar><span className="truncate">{task.assignee.display_name || task.assignee.name}</span></> : <small>Ninguém</small>}</b></div>
      {total > 0 ? <div className="tdx-prop"><span>Checklist</span><b><span className="tdx-ring" style={{ ['--p' as string]: `${overallProgress}%` }} />{completed}/{total} itens</b></div> : null}
      </> : null}
    </div>
  );
  const renderInfoRow = () => (
    <div className="px-4 py-2">
      <div className="grid grid-cols-2 gap-4">
        {task.assignee && (
          <div className="flex items-center gap-2">
            <Avatar className="h-8 w-8">
              <AvatarImage src={task.assignee.avatar_url || ''} />
              <AvatarFallback className="text-xs bg-primary text-primary-foreground">{getInitials(task.assignee.display_name || task.assignee.name)}</AvatarFallback>
            </Avatar>
            <div>
              <p className="text-xs text-muted-foreground">Responsável</p>
              <p className="text-sm font-medium">{task.assignee.display_name || task.assignee.name}</p>
            </div>
          </div>
        )}
        {task.due_date && (
          <div className="flex items-center gap-2">
            <CalendarIcon className="h-4 w-4 text-muted-foreground" />
            <div>
              <p className="text-xs text-muted-foreground">Entrega</p>
              <p className="text-sm font-medium">
                {new Date(task.due_date).toLocaleDateString('pt-BR')}
                {(() => { const d = new Date(task.due_date!); return (d.getHours() || d.getMinutes()) ? ` às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''; })()}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  const handleSaveDescription = async (newDesc: string) => {
    if (onUpdateTask && task) {
      await onUpdateTask(task.id, { description: newDesc || null });
    }
    setEditingDescription(false);
  };

  const renderDescription = () => (
    <div className="px-4 py-2">
      <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">Descrição</h4>
      {editingDescription ? (
        <DescriptionEditor
          value={task.description || ''}
          onSave={handleSaveDescription}
          onCancel={() => setEditingDescription(false)}
        />
      ) : (
        <div
          className="bg-muted/30 border border-border rounded-lg p-3 cursor-pointer hover:bg-muted/50 transition-colors min-h-[60px]"
          onDoubleClick={() => setEditingDescription(true)}
        >
          {task.description ? (
            <RichDescription text={task.description} />
          ) : (
            <p className="text-[15px] text-muted-foreground">Clique duas vezes para adicionar uma descrição...</p>
          )}
        </div>
      )}
    </div>
  );

  const handleAddDecision = async () => {
    if (!newDecisionText.trim() || !newDecisionResponsible.trim() || !newDecisionDate) return;
    const result = await addDecision({
      decision_text: newDecisionText.trim(),
      responsible_name: newDecisionResponsible.trim(),
      decision_date: newDecisionDate,
    });
    if (!result.error) {
      setNewDecisionText('');
      setNewDecisionResponsible('');
      setNewDecisionDate('');
      toast.success('Decisão registrada!');
    }
  };

  const renderDecisions = () => {
    const hasDecisions = decisions.length > 0;
    // Always show decisions list if there are any; only show form when toggled
    if (!showDecisions && !hasDecisions) return null;

    return (
      <div className="px-4 py-2 space-y-3">
        <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Decisões {hasDecisions && <Badge variant="secondary" className="text-[10px] px-1.5 py-0">{decisions.length}</Badge>}
        </h4>
        {/* Form to add new decision - only when toggled */}
        {showDecisions && (
          <div className="border border-border rounded-lg p-3 space-y-2 bg-muted/20">
            <Input
              value={newDecisionText}
              onChange={(e) => setNewDecisionText(e.target.value)}
              placeholder="Qual decisão se refere?"
              className="h-8 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <Input
                value={newDecisionResponsible}
                onChange={(e) => setNewDecisionResponsible(e.target.value)}
                placeholder="Responsável pela decisão"
                className="h-8 text-sm"
              />
              <Input
                type="date"
                value={newDecisionDate}
                onChange={(e) => setNewDecisionDate(e.target.value)}
                className="h-8 text-sm"
              />
            </div>
            <Button
              size="sm"
              onClick={handleAddDecision}
              disabled={!newDecisionText.trim() || !newDecisionResponsible.trim() || !newDecisionDate}
            >
              Registrar Decisão
            </Button>
          </div>
        )}
        {/* List existing decisions - always visible when there are any */}
        {decisionsLoading ? (
          <div className="flex justify-center py-2"><Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /></div>
        ) : hasDecisions ? (
          <div className="space-y-2">
            {decisions.map(d => (
              <div key={d.id} className="border border-border rounded-lg p-3 bg-background group">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground">{d.decision_text}</p>
                    <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Users className="h-3 w-3" /> {d.responsible_name}
                      </span>
                      <span className="flex items-center gap-1">
                        <CalendarIcon className="h-3 w-3" /> {new Date(d.decision_date).toLocaleDateString('pt-BR')}
                      </span>
                    </div>
                    <span className="text-[10px] text-muted-foreground">
                      Registrado em {new Date(d.created_at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 opacity-0 group-hover:opacity-100 flex-shrink-0"
                    onClick={() => deleteDecision(d.id)}
                  >
                    <Trash2 className="h-3 w-3 text-destructive" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    );
  };

  const renderProgress = () => total > 0 && groups.length !== 1 ? (
    <div className="px-4 py-1">
      <div className="flex items-center justify-between mb-1">
        <span className="text-xs text-muted-foreground">Progresso geral</span>
        <span className="text-xs font-medium">{completed}/{total} ({overallProgress}%)</span>
      </div>
      <Progress value={overallProgress} className="h-1.5" />
    </div>
  ) : null;

  const renderAddChecklist = () => showAddGroup ? (
    <div className="border border-border rounded-lg p-3 space-y-2">
      <h4 className="font-medium text-sm">Adicionar Checklist</h4>
      <Input value={newGroupTitle} onChange={(e) => setNewGroupTitle(e.target.value)} placeholder="Título" className="h-8 text-sm" autoFocus onKeyDown={(e) => e.key === 'Enter' && handleAddGroup()} />
      <div className="flex gap-2">
        <Button size="sm" onClick={handleAddGroup} disabled={!newGroupTitle.trim()}>Adicionar</Button>
        <Button variant="ghost" size="sm" onClick={() => { setShowAddGroup(false); setNewGroupTitle(''); }}>Cancelar</Button>
      </div>
    </div>
  ) : null;

  const renderSubtasks = () => (
    <div className="px-4 py-2 space-y-3">
      <SubtaskList
        subtasks={subtasks}
        groups={groups}
        subtasksLoading={subtasksLoading}
        groupsLoading={groupsLoading}
        collapsedGroups={collapsedGroups}
        toggleGroupCollapse={toggleGroupCollapse}
        onToggleSubtask={toggleSubtask}
        onDeleteSubtask={warLocked ? (lockedMsg as any) : deleteSubtask}
        onUpdateSubtask={warLocked ? (lockedMsg as any) : updateSubtask}
        onReorderSubtasks={warLocked ? (lockedMsg as any) : reorderSubtasks}
        onAddSubtask={(gid, title) => warLocked ? lockedMsg() : addSubtask(title, gid)}
        onDeleteGroup={warLocked ? (lockedMsg as any) : deleteGroup}
      />
      {L(renderAddChecklist())}
    </div>
  );

  const renderTimeline = () => (
    <div className="py-3 space-y-3">
      {commentsLoading || activitiesLoading ? (
        <div className="flex justify-center py-4"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : timeline.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-6">Nenhum comentário</p>
      ) : timeline.map(item => {
        if (item.kind === 'comment') {
          return (
            <div key={item.id} className="flex gap-2 px-4">
              <Avatar className="h-7 w-7 flex-shrink-0">
                <AvatarImage src={item.author?.avatar_url || ''} />
                <AvatarFallback className="text-[9px] bg-muted">{getInitials(item.author?.display_name || item.author?.name || 'U')}</AvatarFallback>
              </Avatar>
              <div className="flex-1 bg-muted rounded-lg p-2.5">
                <div className="flex items-center justify-between mb-0.5">
                  <span className="text-xs font-medium">{item.author?.display_name || item.author?.name}</span>
                  <span className="text-[10px] text-muted-foreground">
                    {new Date(item.created_at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <p className="text-sm">{item.content}</p>
              </div>
            </div>
          );
        } else {
          const Icon = ACTIVITY_ICONS[item.action_type] || ArrowRight;
          return (
            <div key={item.id} className="flex items-start gap-2 px-4 py-1">
              <div className="w-7 h-7 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
                <Icon className="h-3.5 w-3.5 text-muted-foreground" />
              </div>
              <div className="flex-1">
                <p className="text-xs">
                  <span className="font-medium">{item.user_name}</span>{' '}
                  <span className="text-muted-foreground">{item.description}</span>
                </p>
                <span className="text-[10px] text-muted-foreground">
                  {new Date(item.created_at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            </div>
          );
        }
      })}
    </div>
  );

  const renderCommentInput = () => (
    <div className="p-3 border-t border-border">
      <div className="flex gap-2">
        <Input
          value={newComment}
          onChange={(e) => setNewComment(e.target.value)}
          placeholder="Escrever um comentário..."
          className="text-sm"
          onKeyDown={(e) => e.key === 'Enter' && handleAddComment()}
        />
        <Button onClick={handleAddComment} disabled={sending || !newComment.trim()} size="sm" className="rounded-md">
          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Enviar'}
        </Button>
      </div>
    </div>
  );

  const renderFooter = () => (
    <DialogFooter className="tdx-foot border-t border-border p-4 gap-2 flex-wrap">
      {/* PDF Report - always available */}
      <TaskCompletionReport
        task={task}
        activities={activities}
        columns={columns}
        subtasks={subtasks}
        comments={comments}
        boardName={boardId ? undefined : undefined}
      />
      {/* Undo completion */}
      {task.completed_at && onUpdateTask && (
        <Button
          variant="outline"
          className="gap-2 rounded-md text-orange-500 hover:text-orange-600"
          onClick={async () => {
            await onUpdateTask(task.id, {
              completed_at: null,
              completed_late: false,
              delay_days: 0,
            });
            toast.success('Conclusão desfeita!');
          }}
        >
          <ArrowRight className="h-4 w-4 rotate-180" /> Desfazer Conclusão
        </Button>
      )}
      {onOpenAutomation && (
        <Button variant="outline" className="gap-2 rounded-md" onClick={() => onOpenAutomation(task.id)}>
          <Zap className="h-4 w-4" /> Automações
        </Button>
      )}
      {!task.is_template && onMakeTemplate && (
        <Button variant="outline" className="gap-2 rounded-md" onClick={() => { onMakeTemplate(task.id); onOpenChange(false); }}>
          <Copy className="h-4 w-4" /> Tornar Template
        </Button>
      )}
      {/* Duplicar Card com seleção de coluna */}
      {columns && onDuplicateTemplate && !task.is_template && (
        <Popover modal={true}>
          <PopoverTrigger asChild>
            <Button variant="outline" className="gap-2 rounded-md">
              <Copy className="h-4 w-4" /> Duplicar Card
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-48 p-1 z-[9999]" align="start" side="top">
            <p className="text-xs font-semibold text-muted-foreground px-3 py-1.5">Duplicar para:</p>
            {columns.map(c => (
              <button
                key={c.id}
                onClick={() => { onDuplicateTemplate(task, c.id); onOpenChange(false); toast.success('Card duplicado!'); }}
                className="flex items-center gap-2 w-full px-3 py-2 text-sm hover:bg-muted rounded-md transition-colors"
              >
                <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                {c.title}
              </button>
            ))}
          </PopoverContent>
        </Popover>
      )}
      <div className="flex-1" />
      <Button variant="outline" className="tdx-close rounded-md" onClick={() => onOpenChange(false)}>Fechar</Button>
    </DialogFooter>
  );

  const commentsHeader = (
    <div className="flex items-center justify-between tdx-chead px-4 py-3 border-b border-border bg-muted/30">
      <div className="flex items-center gap-2">
        <MessageSquare className="h-4 w-4" />
        <h4 className="font-semibold text-sm">Comentários e atividade</h4>
      </div>
      <Button
        variant="ghost"
        size="sm"
        className="h-7 text-xs gap-1 rounded-md"
        onClick={() => setShowActivity(!showActivity)}
      >
        {showActivity ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
        {showActivity ? 'Ocultar detalhes' : 'Mostrar detalhes'}
      </Button>
    </div>
  );

  // ===== MOBILE LAYOUT =====
  if (isMobile) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="ui-center max-w-full w-full h-[95vh] max-h-[95vh] overflow-hidden flex flex-col p-0 gap-0">
          {renderCover()}
          {renderTemplateBanner()}
          {renderWarBanner()}
          <ScrollArea className="flex-1">
            {L(renderHeader())}
            <div className="h-px bg-border mx-4" />
            {L(renderActionButtons())}
            <div className="h-px bg-border mx-4" />
            {!task.is_template && L(renderInfoRow())}
            {L(renderDescription())}
            {L(renderDecisions())}
            {!task.is_template ? <TaskTimeTracker taskId={task.id} forceOpen={extraOpen.has('time')} /> : null}
            {!task.is_template && boardId && hasApprovals ? <CardApproval taskId={task.id} columns={(columns || []) as never} users={(allUsers || []) as never} readOnly={warLocked} forceOpen={extraOpen.has('approval')} onClose={() => setExtraOpen((x) => { const n = new Set(x); n.delete('approval'); return n; })} /> : null}
            {!task.is_template && boardId ? <CardExtrasPanel task={task as never} boardId={boardId} readOnly={warLocked} showLinks={extraOpen.has('links')} showDeps={extraOpen.has('deps')} columns={(columns || []) as never} conclusionIds={new Set((columns || []).filter((c) => (c as { is_conclusion?: boolean }).is_conclusion).map((c) => c.id))} /> : null}
            <div className="h-px bg-border mx-4" />
            {renderProgress()}
            {renderSubtasks()}
            <div className="h-px bg-border mx-4 my-2" />
            {commentsHeader}
            {renderTimeline()}
            {renderCommentInput()}
          </ScrollArea>
          {L(renderFooter())}
        </DialogContent>
      </Dialog>
    );
  }

  // ===== DESKTOP LAYOUT =====
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn('tdx tdx-sp max-w-none overflow-hidden flex flex-col p-0 gap-0', wide && 'tdx-wide', glass && 'tdx-glass')}>
        <button type="button" className="tdx-xbtn" onClick={toggleWide} title={wide ? 'Ocultar comentários' : 'Mostrar comentários e atividade'} aria-pressed={wide}>
          {wide ? <PanelRightClose className="h-4 w-4" /> : <PanelRightOpen className="h-4 w-4" />}
          <span className="sr-only">{wide ? 'Recolher' : 'Comentários'}</span>
          {!wide && comments.length > 0 ? <b>{comments.length}</b> : null}
        </button>
        {/* Two columns: title + content on the left; comments/activity take the whole height on the right */}
        {cover.type === 'image' ? null : renderCover()}
        {renderTemplateBanner()}
        {renderWarBanner()}
        <div className="flex flex-1 min-h-0">
          <div className="tdx-mcol flex flex-col flex-1 min-w-0 min-h-0">
          {L(renderHeader(true))}
          <ScrollArea className="tdx-canvas flex-1 min-w-0 border-t border-border">
            <div className="tdx-main pb-8" style={{ ['--colc' as string]: curCol?.color || 'hsl(var(--primary))' }}>
              <div className="tdx-sec">{L(renderActionButtons())}</div>
              {/* two columns inside the card: what the card is about (left) · its details (right), each subject in its own box */}
              {/* top: Detalhes and Campos side by side; below, full width: description, decisions, checklist, dependencies/links, time, approval */}
              <div className="tdx-top">
                {!task.is_template ? <div className="tdx-box">{renderDetails()}</div> : null}
                {boardId ? <CardExtrasPanel only="fields" fieldsOpen={fldOpen} onToggleFields={() => setFldOpen((v) => !v)} task={task as never} boardId={boardId} readOnly={warLocked} /> : null}
              </div>
              <div className="tdx-col tdx-full">
                <div className="tdx-box">{L(renderDescription())}</div>
                {showDecisions || decisions.length ? <div className="tdx-box">{L(renderDecisions())}</div> : null}
                {groups.length || subtasks.length ? <div className="tdx-box">{renderProgress()}{renderSubtasks()}</div> : <div className="tdx-hide">{renderSubtasks()}</div>}
              </div>
              {heavy ? <div className="tdx-col tdx-aside tdx-more">
                {!task.is_template && boardId ? <CardExtrasPanel only="rest" task={task as never} boardId={boardId} readOnly={warLocked} showLinks={extraOpen.has('links')} showDeps={extraOpen.has('deps')} columns={(columns || []) as never} conclusionIds={new Set((columns || []).filter((c) => (c as { is_conclusion?: boolean }).is_conclusion).map((c) => c.id))} /> : null}
                {!task.is_template ? <TaskTimeTracker taskId={task.id} forceOpen={extraOpen.has('time')} /> : null}
                {!task.is_template && boardId && hasApprovals ? <CardApproval taskId={task.id} columns={(columns || []) as never} users={(allUsers || []) as never} readOnly={warLocked} forceOpen={extraOpen.has('approval')} onClose={() => setExtraOpen((x) => { const n = new Set(x); n.delete('approval'); return n; })} /> : null}
              </div> : null}
            </div>
          </ScrollArea>
          </div>

          {/* always mounted: the panel width animates and this column slides in/out without remounting */}
          <aside className="tdx-side w-[380px] flex-shrink-0 flex flex-col min-h-0 border-l border-border" aria-hidden={!wide} {...(!wide ? { inert: '' } : {})}>
            {commentsHeader}
            <ScrollArea className="flex-1">
              {heavy || wide ? renderTimeline() : null}
            </ScrollArea>
            {renderCommentInput()}
          </aside>
        </div>

        {L(renderFooter())}
      </DialogContent>
    </Dialog>
  );
}
