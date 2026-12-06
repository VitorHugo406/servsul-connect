import { createPortal } from 'react-dom';
import { PublicLinkSection } from '@/components/tasks/PublicLinkSection';
import { DuplicateTemplatesDialog } from '@/components/tasks/DuplicateTemplatesDialog';
import { InboundKeySection } from '@/components/tasks/InboundKeySection';
import { BoardFormSection } from '@/components/tasks/BoardFormSection';
import { PortfolioView } from '@/components/tasks/PortfolioView';
import { BoardExtrasProvider, useBoardExtras, fieldText } from '@/hooks/useBoardExtras';
import { TemplatesDialog } from '@/components/tasks/TemplatesDialog';
import { CustomFieldsDialog } from '@/components/tasks/CustomFieldsDialog';
import { BoardAltView, type BoardViewMode } from '@/components/tasks/BoardAltViews';
import { List as ListIcon, CalendarDays as CalDaysIcon, Check, MoreHorizontal, SlidersHorizontal, GanttChart, Lock as LockIcon, BarChart3, Users2, Wand2, ChevronDown, Sparkles, ListPlus, Palette } from 'lucide-react';
import { BoardSummaryDialog, CardsFromTextDialog } from '@/components/tasks/BoardAiDialogs';
import { ImportBoardDialog } from '@/components/tasks/ImportBoardDialog';
import { PageHeader } from '@/components/common/PageHeader';
import { useWarRoomLockedTasks } from '@/hooks/useWarRooms';
import { useState, useRef, useEffect, useMemo, useLayoutEffect } from 'react';
import '@/styles/kanban.css';
import { BoardLookDialog } from '@/components/tasks/BoardLookDialog';
import { loadLook, saveLook, lookProps, type BoardLook } from '@/lib/boardLook';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import plannerEmptyIllustration from '@/assets/planner-empty-illustration.png';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus, MoreVertical, Calendar, Trash2, Edit, Loader2,
  GripVertical, ListTodo, X, AlertTriangle, Search,
  Clock4, Clock, Users, Settings, ArrowLeft, MoveRight,
  PlusCircle, FileDown, Zap, Upload, Tag, Copy, Repeat,
  Archive, ArchiveRestore, Pencil, Activity, Menu, Shield,
   Filter, Share2, UserPlus, Link2, Shuffle, Bell,
  Siren, Trophy
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useTaskBoards, useBoardMembers, useBoardColumns, TaskBoardColumn } from '@/hooks/useTaskBoards';
import { useBoardTasks, BoardTask } from '@/hooks/useBoardTasks';
import { useBoardTaskDetails } from '@/hooks/useBoardTaskDetails';
import { useActiveUsers } from '@/hooks/useDirectMessages';
import { useAuth } from '@/contexts/AuthContext';
import { useIsMobile } from '@/hooks/use-mobile';
import { useFileUpload } from '@/hooks/useFileUpload';
import { TaskDetailDialog } from '@/components/tasks/TaskDetailDialog';
import { ReportDialog } from '@/components/tasks/ReportDialog';
import { AutomationRulesPanel } from '@/components/tasks/AutomationRulesPanel';
import { OperationModePanel } from '@/components/tasks/OperationModePanel';
import { TaskFilterPanel, TaskFilter, emptyFilter, isFilterActive, applyFilter } from '@/components/tasks/TaskFilterPanel';
import { AutoSubtasksConfig } from '@/components/tasks/AutoSubtasksConfig';
import { useCardDuplications } from '@/hooks/useCardDuplications';
import { useWorkflowRules } from '@/hooks/useWorkflowRules';
import { useColumnAutoSubtasks } from '@/hooks/useColumnAutoSubtasks';
import { logTaskActivity } from '@/hooks/useTaskActivities';
import { useBoardScores } from '@/hooks/useBoardScores';
import { ScorePanel } from '@/components/tasks/ScorePanel';
import { SignedStorageImage } from '@/components/common/SignedStorageMedia';
import { MuralList } from '@/components/tasks/MuralList';
import { useCachedMedia } from '@/lib/mediaCache';
import {
  PRIORITIES, BACKGROUND_IMAGES, BACKGROUND_GROUPS, CARD_COVERS,
  getBoardBg, getBoardBgStyle, effectiveBoardBg, isBgImage, isPrivateStorageUrl, getInitials, getCoverDisplay, isBoardBgDark,
} from '@/components/tasks/taskConstants';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { CheckSquare, CheckCircle2, CalendarRange, Columns3, ArrowLeftRight, ChevronUp, Maximize2, Minimize2, CopyPlus } from 'lucide-react';
import { appConfirm } from '@/lib/appDialog';
import { TrashList } from '@/components/tasks/TrashList';
import { useDbFeature } from '@/hooks/useDbFeature';

const slugifyBoardName = (name: string) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function TaskBoardSection() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { boards, loading: boardsLoading, createBoard, updateBoard, deleteBoard, refetch: refetchBoards } = useTaskBoards();
  const [showImport, setShowImport] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const isMobile = useIsMobile();
  const boardSlugFromPath = location.pathname.match(/^\/tarefas\/([^/]+)$/)?.[1] || null;
  const [selectedBoardId, setSelectedBoardId] = useState<string | null>(null);
  const [showCreateBoard, setShowCreateBoard] = useState(false);
  const [boardName, setBoardName] = useState('');
  const [boardDesc, setBoardDesc] = useState('');
  const [creating, setCreating] = useState(false);
  const [editingBoard, setEditingBoard] = useState<{ id: string; name: string; description: string } | null>(null);
  const [boardOrder, setBoardOrder] = useState<string[]>([]);
  const [draggedBoardIdx, setDraggedBoardIdx] = useState<number | null>(null);

  // Deep link por slug do mural, com ID no final para evitar colisões de nomes.
  useEffect(() => {
    const legacyBoardId = searchParams.get('board');
    if (legacyBoardId) {
      const legacyBoard = boards.find(b => b.id === legacyBoardId);
      if (legacyBoard) {
        const keepTask = searchParams.get('task');
        navigate('/tarefas/' + slugifyBoardName(legacyBoard.name) + '-' + legacyBoard.id + (keepTask ? '?abrir=' + keepTask : ''), { replace: true });
        setSelectedBoardId(legacyBoard.id);
        return;
      }
    }
    if (!boardSlugFromPath) {
      if (selectedBoardId !== null) setSelectedBoardId(null);
      return;
    }
    const matchedBoard = boards.find(b => slugifyBoardName(b.name) + '-' + b.id === boardSlugFromPath);
    if (matchedBoard && matchedBoard.id !== selectedBoardId) setSelectedBoardId(matchedBoard.id);
  }, [boards, boardSlugFromPath, searchParams, navigate, selectedBoardId]);

  // Persist board order in localStorage
  const ORDER_KEY = 'board_order';
  useEffect(() => {
    if (boards.length === 0) return;
    const saved = localStorage.getItem(ORDER_KEY);
    if (saved) {
      try {
        const order = JSON.parse(saved) as string[];
        setBoardOrder(order);
      } catch { setBoardOrder(boards.map(b => b.id)); }
    } else {
      setBoardOrder(boards.map(b => b.id));
    }
  }, [boards]);

  const orderedBoards = useMemo(() => {
    if (!boardOrder.length) return boards;
    const orderMap = new Map(boardOrder.map((id, i) => [id, i]));
    const sorted = [...boards].sort((a, b) => {
      const ai = orderMap.get(a.id) ?? 999;
      const bi = orderMap.get(b.id) ?? 999;
      return ai - bi;
    });
    return sorted;
  }, [boards, boardOrder]);

  const saveBoardOrder = (ids: string[]) => {
    setBoardOrder(ids);
    localStorage.setItem(ORDER_KEY, JSON.stringify(ids));
  };

  const handleBoardDragStart = (e: React.DragEvent, index: number) => {
    setDraggedBoardIdx(index);
    e.dataTransfer.setData('text/plain', index.toString());
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleBoardDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (draggedBoardIdx === null || draggedBoardIdx === index) return;
    const newOrder = orderedBoards.map(b => b.id);
    const [moved] = newOrder.splice(draggedBoardIdx, 1);
    newOrder.splice(index, 0, moved);
    saveBoardOrder(newOrder);
    setDraggedBoardIdx(index);
  };

  const handleBoardDragEnd = () => {
    setDraggedBoardIdx(null);
  };

  const handleCreateBoard = async () => {
    if (!boardName.trim()) { toast.error('Nome é obrigatório'); return; }
    setCreating(true);
    const { error } = await createBoard(boardName.trim(), boardDesc.trim());
    setCreating(false);
    if (error) { toast.error('Erro ao criar mural'); return; }
    toast.success('Mural criado!');
    setBoardName(''); setBoardDesc(''); setShowCreateBoard(false);
  };

  /** after creating a mural from a template or an import: reload the list and open it by its slug URL */
  const openNewBoard = async (id: string) => {
    await refetchBoards();
    const { data } = await supabase.from('task_boards').select('id,name').eq('id', id).maybeSingle();
    if (data) navigate('/tarefas/' + slugifyBoardName((data as { name: string }).name) + '-' + id);
  };

  const handleDeleteBoard = async (id: string) => {
    if (!(await appConfirm({ title: 'Excluir este mural?', message: 'O mural e todas as suas tarefas serão apagados. Esta ação não pode ser desfeita.', confirmText: 'Excluir mural', danger: true }))) return;
    const { error } = await deleteBoard(id);
    if (error) { toast.error('Erro ao excluir mural'); return; }
    toast.success('Mural excluído com sucesso!');
    if (selectedBoardId === id) { setSelectedBoardId(null); navigate('/tarefas', { replace: true }); }
  };

  const handleEditBoard = async () => {
    if (!editingBoard) return;
    if (!editingBoard.name.trim()) { toast.error('Nome é obrigatório'); return; }
    await updateBoard(editingBoard.id, {
      name: editingBoard.name.trim(),
      description: editingBoard.description.trim() || null,
    });
    toast.success('Mural atualizado!');
    setEditingBoard(null);
  };

  if (boardsLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (location.pathname === '/tarefas/visao-geral') {
    const openB = (id: string, task?: string) => { const b = boards.find((x) => x.id === id); if (b) navigate('/tarefas/' + slugifyBoardName(b.name) + '-' + b.id + (task ? '?abrir=' + task : '')); };
    return <PortfolioView boards={boards} onBack={() => navigate('/tarefas')} onOpenBoard={(id) => openB(id)} onOpenTask={(bid, tid) => openB(bid, tid)} />;
  }
  // "Minhas tarefas" was removed (owner: today's cards already show in the Calendário); old links go back to the murals
  if (location.pathname === '/tarefas/minhas-tarefas') return <Navigate to="/tarefas" replace />;

  if (selectedBoardId) {
    const board = boards.find(b => b.id === selectedBoardId);
    if (!board) return <div className="flex h-full items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;
    return (
      <BoardView
        board={board}
        boards={boards}
        onBack={() => { setSelectedBoardId(null); navigate('/tarefas'); }}
        onSelectBoard={(id: string) => { const nextBoard = boards.find(b => b.id === id); if (nextBoard) { setSelectedBoardId(id); navigate('/tarefas/' + slugifyBoardName(nextBoard.name) + '-' + nextBoard.id); } }}
        onUpdateBoard={updateBoard}
        isOwner={board.owner_id === user?.id}
        currentUserId={user?.id || ''}
      />
    );
  }

  return (
    <>
      <TemplatesDialog open={showTemplates} onOpenChange={setShowTemplates} onDone={(id) => void openNewBoard(id)} />
      <ImportBoardDialog open={showImport} onOpenChange={setShowImport} onDone={(id) => void openNewBoard(id)} />
      <MuralList
        onImport={() => setShowImport(true)}
        onOverview={() => navigate('/tarefas/visao-geral')}
        onTemplates={() => setShowTemplates(true)}
        boards={boards as never}
        userId={user?.id}
        onOpen={(board) => { setSelectedBoardId(board.id); navigate('/tarefas/' + slugifyBoardName(board.name) + '-' + board.id); }}
        onCreate={async (name, description, cover) => {
          const { data, error } = await createBoard(name, description);
          if (error || !data) { toast.error('Erro ao criar mural'); return false; }
          if (cover) await updateBoard((data as { id: string }).id, { background_image: cover });
          void refetchBoards();
          toast.success('Mural criado!');
          return true;
        }}
        onSave={async (id, name, description, cover) => {
          const { error } = await updateBoard(id, { name, description: description || null, background_image: cover });
          if (error) { toast.error('Não foi possível salvar o mural'); return false; }
          void refetchBoards();
          toast.success('Mural atualizado!');
          return true;
        }}
        onDelete={(id) => void handleDeleteBoard(id)}
      />

      {/* Edit Board Dialog */}
      <Dialog open={!!editingBoard} onOpenChange={(open) => !open && setEditingBoard(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar Mural</DialogTitle>
            <DialogDescription>Altere o título e a descrição do mural</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Nome *</Label>
              <Input
                value={editingBoard?.name || ''}
                onChange={(e) => setEditingBoard(prev => prev ? { ...prev, name: e.target.value } : null)}
                placeholder="Nome do mural"
              />
            </div>
            <div className="space-y-2">
              <Label>Descrição</Label>
              <Textarea
                value={editingBoard?.description || ''}
                onChange={(e) => setEditingBoard(prev => prev ? { ...prev, description: e.target.value } : null)}
                placeholder="Descrição opcional"
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingBoard(null)}>Cancelar</Button>
            <Button onClick={handleEditBoard}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ============ Board View ============
/** BoardView with the mural's custom fields / dependencies available to every child (card dialog, cards, views). */
function BoardView(props: Parameters<typeof BoardViewInner>[0]) {
  return <BoardExtrasProvider boardId={props.board.id}><BoardViewInner {...props} /></BoardExtrasProvider>;
}

function BoardViewInner({ board, boards, onBack, onSelectBoard, onUpdateBoard, isOwner, currentUserId }: {
  board: any;
  boards: any[];
  onBack: () => void;
  onSelectBoard: (id: string) => void;
  onUpdateBoard: (id: string, updates: any) => Promise<any>;
  isOwner: boolean;
  currentUserId: string;
}) {
  const { profile } = useAuth();
  // Uploaded mural images live in the private attachments bucket: resolve a signed copy for the background.
  const privBgUrl = isPrivateStorageUrl(effectiveBoardBg(board)) ? effectiveBoardBg(board) : null;
  const { src: privBgSrc } = useCachedMedia(privBgUrl);
  const [searchParams, setSearchParams] = useSearchParams();
  const restrictedTaskId = searchParams.get('task');
  // Full screen: the board covers the whole window (sidebar and top bar hidden) and the browser goes
  // full screen when allowed. Dialogs and menus (z-50) still open above it.
  const [fullscreen, setFullscreen] = useState(false);
  const toggleFullscreen = () => {
    const next = !fullscreen;
    setFullscreen(next);
    try {
      if (next && !document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => {});
      if (!next && document.fullscreenElement) void document.exitFullscreen?.().catch(() => {});
    } catch { /* not supported: the in-page full screen still works */ }
  };
  useEffect(() => {
    if (!fullscreen) return;
    const onChange = () => { if (!document.fullscreenElement) setFullscreen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.fullscreenElement && !document.querySelector('[role="dialog"], [role="menu"]')) setFullscreen(false); };
    document.addEventListener('fullscreenchange', onChange);
    window.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('fullscreenchange', onChange); window.removeEventListener('keydown', onKey); };
  }, [fullscreen]);
  useEffect(() => () => { try { if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => {}); } catch { /* ignore */ } }, []);

  const { columns, addColumn, updateColumn, deleteColumn, refetch: refetchColumns } = useBoardColumns(board.id);
  const { tasks, archivedTasks, loading: tasksLoading, createTask, updateTask, deleteTask, moveTask, reorderInColumn, archiveTask, unarchiveTask, archiveColumnTasks, refetch: refetchTasks } = useBoardTasks(board.id, restrictedTaskId);
  const warLocks = useWarRoomLockedTasks();
  const extras = useBoardExtras();
  // text of every custom field of a card, so the search finds cards by their field values too
  const fieldHay = (taskId: string) => (extras ? extras.fields.map((f) => fieldText(f, extras.valueOf(taskId, f.id))).join(' ').toLowerCase() : '');
  const [showFields, setShowFields] = useState(false);
  const [look, setLookState] = useState<BoardLook>(() => loadLook(board.id));
  const [showLook, setShowLook] = useState(false);
  useEffect(() => { setLookState(loadLook(board.id)); }, [board.id]);
  const setLook = (l: BoardLook) => { setLookState(l); saveLook(board.id, l); };
  const lp = lookProps(look);
  /** open card this one depends on (blocks concluding it), or null */
  const openBlocker = (taskId: string) => {
    const ids = extras?.blockersOf(taskId) || [];
    for (const id of ids) { const b = tasks.find((x) => x.id === id); if (b && !b.completed_at && !columns.find((c) => c.id === b.status)?.is_conclusion) return b; }
    return null;
  };
  const { members, addMember, removeMember, updateMemberRole } = useBoardMembers(board.id);
  const {
    labels,
    counts: subtaskCounts,
    getTaskLabels,
    createLabel,
    deleteLabel,
    assignLabel,
    removeLabel,
    getTaskAssignees,
    setTaskAssignees: setTaskAssigneesDb,
    refetch: refetchDetails,
  } = useBoardTaskDetails(board.id);
  const { createDuplication, deleteDuplication, getTaskDuplication } = useCardDuplications(board.id);
  const { rules: workflowRules, canMoveToColumn } = useWorkflowRules(board.id);
  const { users: otherUsers } = useActiveUsers();
  // people who can be put on a card: everyone in the company INCLUDING the person using the screen (useActiveUsers
  // leaves yourself out for the chat) — so an admin/owner of the mural can assign themselves too
  const allUsers = useMemo(() => {
    if (!profile || otherUsers.some(u => u.id === profile.id)) return otherUsers;
    const me = { ...(profile as any), user_id: (profile as any).user_id } as (typeof otherUsers)[number];
    return [...otherUsers, me].sort((a, b) => (a.display_name || a.name || '').localeCompare(b.display_name || b.name || '', 'pt-BR'));
  }, [otherUsers, profile]);
  const { uploadFile, uploading: fileUploading } = useFileUpload();
  const isMobile = useIsMobile();
  const coverInputRef = useRef<HTMLInputElement>(null);
  const autoCoverInputRef = useRef<HTMLInputElement>(null);

  // Check if current user is admin of this board
  const currentMember = members.find(m => m.user_id === currentUserId);
  const isAdminOrOwner = isOwner || currentMember?.role === 'admin';

  const [showSettings, setShowSettings] = useState(false);
  const [showMembers, setShowMembers] = useState(false);
  const [mobileSelectedColumn, setMobileSelectedColumn] = useState<string | null>(null);
  const [showAddColumn, setShowAddColumn] = useState(false);
  const [showCreateTask, setShowCreateTask] = useState(false);
  const [showTaskDetail, setShowTaskDetail] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [showAiSummary, setShowAiSummary] = useState(false);
  const [showAiCards, setShowAiCards] = useState(false);
  const [showAutomation, setShowAutomation] = useState<TaskBoardColumn | null>(null);
  const [autoTab, setAutoTab] = useState<'appearance' | 'config' | 'subtasks'>('appearance');
  const [showLabelsManager, setShowLabelsManager] = useState(false);
  const [showLabelPicker, setShowLabelPicker] = useState<string | null>(null); // task id
  const [selectedTask, setSelectedTask] = useState<BoardTask | null>(null);
  const [targetColumn, setTargetColumn] = useState<string>('');
  // Drag state lives in refs + DOM classes: dragging never re-renders the board.
  const dragRef = useRef<{ task: BoardTask; gx: number; gy: number; el: HTMLElement } | null>(null);
  const overRef = useRef<{ col: HTMLElement | null; card: HTMLElement | null; cls: string }>({ col: null, card: null, cls: '' });
  const flyRef = useRef<{ id: string; x: number; y: number; t: number } | null>(null);
  const [showDuplication, setShowDuplication] = useState<BoardTask | null>(null);
  const [dupTargetColumn, setDupTargetColumn] = useState('');
  const [dupFrequency, setDupFrequency] = useState<string>('daily');
  const [dupWeekdays, setDupWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [dupMonthDay, setDupMonthDay] = useState<number>(1);
  const [showArchive, setShowArchive] = useState(false);
  const [editingColumnId, setEditingColumnId] = useState<string | null>(null);
  const [editColumnTitle, setEditColumnTitle] = useState('');
  const [expandedLabels, setExpandedLabels] = useState(false);
  const [showAutomationRules, setShowAutomationRules] = useState(false);
  const [automationTaskId, setAutomationTaskId] = useState<string | undefined>(undefined);
  const [showOperationMode, setShowOperationMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [archTab, setArchTab] = useState<'archive' | 'trash'>('archive');
  const hasTrash = useDbFeature('task_trash');
  const boardSearchRef = useRef<HTMLInputElement>(null);
  const [showKeys, setShowKeys] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [bgCategory, setBgCategory] = useState('color');
  const boardScrollRef = useRef<HTMLDivElement>(null);
  const [isDraggingBoard, setIsDraggingBoard] = useState(false);
  const dragStartRef = useRef<{ x: number; scrollLeft: number } | null>(null);
  const [taskFilter, setTaskFilter] = useState<TaskFilter>(emptyFilter);
  const [showFilter, setShowFilter] = useState(false);
  const [showPlanner, setShowPlanner] = useState(false);
  const [showBoard, setShowBoard] = useState(true);
  const viewKey = `ewvon:board-view:${board.id}`;
  const [boardView, setBoardViewState] = useState<BoardViewMode>(() => { try { const v = localStorage.getItem(viewKey); return v === 'list' || v === 'calendar' || v === 'timeline' || v === 'workload' || v === 'insights' ? v : 'board'; } catch { return 'board'; } });
  const setBoardView = (v: BoardViewMode) => { setBoardViewState(v); try { localStorage.setItem(viewKey, v); } catch { /* storage off */ } };
  const [showShareDialog, setShowShareDialog] = useState(false);
  const [showJoinRequests, setShowJoinRequests] = useState(false);
  const [shareLink, setShareLink] = useState<string | null>(null);
  const [joinRequests, setJoinRequests] = useState<any[]>([]);
  const [showDistribution, setShowDistribution] = useState(false);
  const [distributionColumnOverrides, setDistributionColumnOverrides] = useState<Record<string, string>>({});
  const [showScore, setShowScore] = useState(false);

  // Auto-open de um card específico via URL (?board=...&task=...)
  const didAutoOpenTaskRef = useRef(false);
  useEffect(() => {
    if (didAutoOpenTaskRef.current) return;

    const boardParam = searchParams.get('board');
    const taskParam = searchParams.get('task');

    if (!taskParam) return;
    if (boardParam !== board.id) return;

    const t = tasks.find(x => x.id === taskParam);
    if (!t) return;

    setSelectedTask(t);
    setShowTaskDetail(true);
    didAutoOpenTaskRef.current = true;

    const next = new URLSearchParams(searchParams);
    next.delete('task');
    setSearchParams(next, { replace: true });
  }, [tasks, board.id, searchParams, setSearchParams]);

  // "Minhas tarefas" / external links: ?abrir=<task id> opens that card once the board's cards are loaded
  useEffect(() => {
    const id = searchParams.get('abrir'); if (!id) return;
    const t = tasks.find(x => x.id === id) || archivedTasks.find(x => x.id === id); if (!t) return;
    setSelectedTask(t); setShowTaskDetail(true);
    const next = new URLSearchParams(searchParams); next.delete('abrir'); setSearchParams(next, { replace: true });
  }, [tasks, archivedTasks, searchParams, setSearchParams]);

  // Score system
  const memberProfileIds = members.map(m => m.profile_id);
  const { scores: boardScores, monthlyHistory: boardScoreHistory, loading: scoresLoading } = useBoardScores(board.id, memberProfileIds);

  // Sync selectedTask with latest tasks data after refetch
  useEffect(() => {
    if (selectedTask) {
      const updated = tasks.find(t => t.id === selectedTask.id);
      if (updated && updated.updated_at !== selectedTask.updated_at) {
        setSelectedTask(updated);
      }
    }
  }, [tasks, selectedTask]);

  const togglePlanner = () => {
    if (showPlanner) { setShowPlanner(false); setShowBoard(true); }
    else setShowPlanner(true);
  };
  const toggleBoard = () => {
    if (showBoard) { if (!showPlanner) return; setShowBoard(false); }
    else setShowBoard(true);
  };

  // Fetch share link and join requests
  useEffect(() => {
    if (!isAdminOrOwner) return;
    const fetchShareData = async () => {
      const { data: links } = await (supabase as any)
        .from('board_share_links')
        .select('*')
        .eq('board_id', board.id)
        .eq('is_active', true)
        .limit(1);
      if (links && links.length > 0) {
        setShareLink(`${window.location.origin}?join=${links[0].share_token}`);
      }
      
      const { data: requests } = await (supabase as any)
        .from('board_join_requests')
        .select('*, profile:profiles!board_join_requests_profile_id_fkey(id, name, display_name, avatar_url, email)')
        .eq('board_id', board.id)
        .eq('status', 'pending');
      setJoinRequests(requests || []);
    };
    fetchShareData();

    const channel = supabase
      .channel(`board-requests-${board.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'board_join_requests', filter: `board_id=eq.${board.id}` }, () => fetchShareData())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [board.id, isAdminOrOwner]);

  const generateShareLink = async () => {
    const { data, error } = await (supabase as any)
      .from('board_share_links')
      .insert({ board_id: board.id, created_by: currentUserId })
      .select()
      .single();
    if (!error && data) {
      const link = `${window.location.origin}?join=${data.share_token}`;
      setShareLink(link);
      navigator.clipboard.writeText(link);
      toast.success('Link copiado para a área de transferência!');
    }
  };

  const handleJoinRequest = async (requestId: string, approve: boolean) => {
    const request = joinRequests.find(r => r.id === requestId);
    if (!request) return;
    
    if (approve) {
      await addMember(request.user_id, request.profile_id);
    }
    
    await (supabase as any)
      .from('board_join_requests')
      .update({ status: approve ? 'approved' : 'rejected', resolved_at: new Date().toISOString(), resolved_by: currentUserId })
      .eq('id', requestId);
    
    setJoinRequests(prev => prev.filter(r => r.id !== requestId));
    toast.success(approve ? 'Usuário aprovado!' : 'Solicitação recusada');
  };

  // Auto-distribution recommendations
  const getDistributionRecommendations = () => {
    const memberWorkloads = members.map(m => {
      const memberTasks = tasks.filter(t => t.assigned_to === m.profile_id && !t.is_template && !columns.find(c => c.id === t.status)?.is_conclusion);
      return { ...m, taskCount: memberTasks.length, tasks: memberTasks };
    });
    const avg = memberWorkloads.reduce((s, m) => s + m.taskCount, 0) / Math.max(memberWorkloads.length, 1);
    const overloaded = memberWorkloads.filter(m => m.taskCount > avg + 1);
    const underloaded = memberWorkloads.filter(m => m.taskCount < avg);
    const threshold = board.overload_threshold || 5;
    
    const recommendations: { taskId: string; taskTitle: string; fromName: string; toName: string; toProfileId: string; reason: string; targetColumn: string; targetColumnId: string }[] = [];
    for (const over of overloaded) {
      const excess = over.tasks.slice(Math.ceil(avg));
      for (const task of excess) {
        const target = underloaded.find(u => u.taskCount < avg);
        if (target) {
          const fromProfile = allUsers.find(u => u.id === over.profile_id);
          const toProfile = allUsers.find(u => u.id === target.profile_id);
          const col = columns.find(c => c.id === task.status);
          const reason = over.taskCount > threshold
            ? `${fromProfile?.display_name || fromProfile?.name} está sobrecarregado(a) com ${over.taskCount} cards (limite: ${threshold}). ${toProfile?.display_name || toProfile?.name} possui apenas ${target.taskCount} cards ativos.`
            : `Redistribuição para equilibrar a carga: ${fromProfile?.display_name || fromProfile?.name} (${over.taskCount} cards) → ${toProfile?.display_name || toProfile?.name} (${target.taskCount} cards).`;
          recommendations.push({
            taskId: task.id,
            taskTitle: task.title,
            fromName: fromProfile?.display_name || fromProfile?.name || 'Sem nome',
            toName: toProfile?.display_name || toProfile?.name || 'Sem nome',
            toProfileId: target.profile_id,
            reason,
            targetColumn: col?.title || 'Mesma coluna',
            targetColumnId: task.status,
          });
          target.taskCount++;
        }
      }
    }
    return recommendations;
  };

  // Form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('medium');
  const [assignedTo, setAssignedTo] = useState('none');
  const [dueDate, setDueDate] = useState('');
  const [coverImage, setCoverImage] = useState('none');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [newColumnTitle, setNewColumnTitle] = useState('');
  const [newColumnColor, setNewColumnColor] = useState('#6366f1');
  const [customBgUrl, setCustomBgUrl] = useState('');
  const [autoAssign, setAutoAssign] = useState('none');
  const [autoCover, setAutoCover] = useState('none');
  const [autoConclusion, setAutoConclusion] = useState(false);
  const [autoTemplate, setAutoTemplate] = useState(false);
  const [newLabelName, setNewLabelName] = useState('');
  const [newLabelColor, setNewLabelColor] = useState('#6366f1');
  const [additionalAssignees, setAdditionalAssignees] = useState<string[]>([]);
  const [isCreatingTemplate, setIsCreatingTemplate] = useState(false);
  const [showTemplatePicker, setShowTemplatePicker] = useState<string | null>(null);

  const [creating, setCreating] = useState(false);
  const [editingTask, setEditingTask] = useState<BoardTask | null>(null);

  // people offered on a CARD (responsável, membros, aprovação): only the mural's members and its owner — never the
  // whole company (owner 06/12/2026). People already on the card stay listed so they can be removed.
  const cardUsers = useMemo(() => {
    const ids = new Set<string>();
    for (const m of members as { user_id?: string; profile_id?: string }[]) { if (m.user_id) ids.add(m.user_id); if (m.profile_id) ids.add(m.profile_id); }
    if (board.owner_id) ids.add(board.owner_id);
    const extra = new Set<string>([selectedTask?.assigned_to || '', ...(selectedTask ? getTaskAssignees(selectedTask.id).map(x => x.profile_id) : [])].filter(Boolean));
    return allUsers.filter(u => ids.has(u.id) || ids.has((u as { user_id?: string }).user_id || '') || extra.has(u.id));
  }, [allUsers, members, board.owner_id, selectedTask, getTaskAssignees]);
  const memberUserIds = new Set(members.map(m => m.user_id));
  const nonMembers = allUsers.filter(u => !memberUserIds.has(u.user_id));

  // Dynamic browser tab title
  useEffect(() => {
    const originalTitle = document.title;
    document.title = `${board.name} | Tarefas`;
    return () => { document.title = originalTitle; };
  }, [board.name]);

  // Update tab title when viewing a card
  useEffect(() => {
    if (showTaskDetail && selectedTask) {
      document.title = `${selectedTask.title} | ${board.name}`;
    } else {
      document.title = `${board.name} | Tarefas`;
    }
  }, [showTaskDetail, selectedTask, board.name]);

  // Dynamic favicon based on board background
  useEffect(() => {
    const bgStyle = getBoardBgStyle(board.background_image);
    if (bgStyle?.backgroundImage) {
      const link = document.querySelector("link[rel~='icon']") as HTMLLinkElement;
      if (link) {
        const originalHref = link.href;
        const urlMatch = (bgStyle.backgroundImage as string).match(/url\(["']?([^"')]+)/);
        if (urlMatch?.[1]) {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            try {
              const canvas = document.createElement('canvas');
              canvas.width = 32; canvas.height = 32;
              const ctx = canvas.getContext('2d');
              if (ctx) {
                const r = 8;
                ctx.beginPath();
                ctx.moveTo(r, 0);
                ctx.lineTo(32 - r, 0);
                ctx.quadraticCurveTo(32, 0, 32, r);
                ctx.lineTo(32, 32 - r);
                ctx.quadraticCurveTo(32, 32, 32 - r, 32);
                ctx.lineTo(r, 32);
                ctx.quadraticCurveTo(0, 32, 0, 32 - r);
                ctx.lineTo(0, r);
                ctx.quadraticCurveTo(0, 0, r, 0);
                ctx.closePath();
                ctx.clip();
                ctx.drawImage(img, 0, 0, 32, 32);
                link.href = canvas.toDataURL('image/png');
              }
            } catch (e) { /* CORS */ }
          };
          img.src = urlMatch[1];
        }
        return () => { link.href = originalHref; };
      }
    }
  }, [board.background_image]);

  // Apply filter to tasks
  const conclusionColumnIds = useMemo(() => columns.filter(c => c.is_conclusion).map(c => c.id), [columns]);
  const filteredTasks = useMemo(
    () => applyFilter(tasks, taskFilter, profile?.id, conclusionColumnIds, getTaskLabels, fieldHay).filter(t => !t.is_template),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tasks, taskFilter, profile?.id, conclusionColumnIds, getTaskLabels, extras?.fields, extras?.valueOf]
  );
  const [dupAllColumn, setDupAllColumn] = useState<(typeof columns)[number] | null>(null);
  const templateTasks = useMemo(() => tasks.filter(t => t.is_template && !t.is_archived), [tasks]);
  const tasksByColumn = useMemo(() => {
    const map = new Map<string, BoardTask[]>();
    filteredTasks.forEach((task) => {
      const list = map.get(task.status) || [];
      list.push(task);
      map.set(task.status, list);
    });
    map.forEach((list) => list.sort((a, b) => a.position - b.position));
    return map;
  }, [filteredTasks]);

  const getDueDateInfo = (dueDateStr: string | null, isCompleted?: boolean) => {
    if (!dueDateStr) return null;
    const due = new Date(dueDateStr);
    if (isCompleted) {
      return { label: due.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), color: 'text-green-600 bg-green-500/10', icon: CheckCircle2, st: 'done' };
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    due.setHours(0, 0, 0, 0);
    const diffDays = Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) return { label: due.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), color: 'text-red-500 bg-red-500/10', icon: AlertTriangle, st: 'late' };
    if (diffDays === 0) return { label: due.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), color: 'text-orange-500 bg-orange-500/10', icon: Clock4, st: 'today' };
    if (diffDays <= 2) return { label: due.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), color: 'text-yellow-500 bg-yellow-500/10', icon: Clock, st: 'soon' };
    return { label: due.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), color: 'text-muted-foreground bg-muted', icon: Calendar, st: 'normal' };
  };

  const resetForm = () => {
    setTitle(''); setDescription(''); setPriority('medium');
    setAssignedTo('none'); setDueDate(''); setCoverImage('none'); setCoverImageUrl('');
    setAdditionalAssignees([]); setIsCreatingTemplate(false);
  };

  const openCreateTask = async (columnId: string) => {
    const col = columns.find(c => c.id === columnId);
    const taskData: any = {
      title: 'Escreva um Título...',
      status: columnId,
      priority: 'medium' as const,
      assigned_to: col?.auto_assign_to || undefined,
      cover_image: col?.auto_cover || undefined,
      is_template: !!(col as any)?.is_template_column,
    };
    const result = await createTask(taskData);
    if (result.error) { toast.error('Erro ao criar tarefa'); return; }
    if (result.data) {
      const colName = col?.title || 'coluna';
      const userName = profile?.display_name || profile?.name || 'Usuário';
      await logTaskActivity(result.data.id, profile?.id || '', userName, 'create', `${userName} criou este card na coluna "${colName}"`);
      setSelectedTask(result.data as any);
      setShowTaskDetail(true);
    }
  };

  const openEditTask = (task: BoardTask) => {
    setTitle(task.title);
    setDescription(task.description || '');
    setPriority(task.priority);
    setAssignedTo(task.assigned_to || 'none');
    setDueDate(task.due_date ? (() => { const d = new Date(task.due_date); return `${d.getFullYear()}-${(d.getMonth()+1).toString().padStart(2,'0')}-${d.getDate().toString().padStart(2,'0')}T${d.getHours().toString().padStart(2,'0')}:${d.getMinutes().toString().padStart(2,'0')}`; })() : '');
    const cover = getCoverDisplay(task.cover_image);
    if (cover.type === 'image') {
      setCoverImage('custom');
      setCoverImageUrl(task.cover_image || '');
    } else {
      setCoverImage(task.cover_image || 'none');
      setCoverImageUrl('');
    }
    // Load existing additional assignees
    const existingAssignees = getTaskAssignees(task.id);
    setAdditionalAssignees(existingAssignees.map(a => a.profile_id));
    setTargetColumn(task.status);
    setEditingTask(task);
    setShowCreateTask(true);
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const result = await uploadFile(file);
    if (result) {
      setCoverImage('custom');
      setCoverImageUrl(result.url);
    }
  };

  const handleSaveTask = async () => {
    if (!title.trim()) { toast.error('Título é obrigatório'); return; }
    setCreating(true);

    const finalCover = coverImage === 'custom' ? coverImageUrl : (coverImage !== 'none' ? coverImage : undefined);

    const taskData = {
      title: title.trim(),
      description: description.trim() || undefined,
      status: targetColumn,
      priority,
      assigned_to: isCreatingTemplate ? undefined : (assignedTo !== 'none' ? assignedTo : undefined),
      due_date: isCreatingTemplate ? undefined : (dueDate ? new Date(dueDate).toISOString() : undefined),
      cover_image: finalCover,
      is_template: isCreatingTemplate || !!(columns.find(c => c.id === targetColumn) as any)?.is_template_column,
    };

    let result;
    let taskId: string | null = null;
    if (editingTask) {
      result = await updateTask(editingTask.id, {
        ...taskData,
        assigned_to: assignedTo !== 'none' ? assignedTo : null,
        due_date: dueDate ? new Date(dueDate).toISOString() : null,
        cover_image: finalCover || null,
        description: description.trim() || null,
      } as any);
      taskId = editingTask.id;
    } else {
      result = await createTask(taskData);
      taskId = result.data?.id || null;
    }

    setCreating(false);
    if (result.error) { toast.error('Erro ao salvar tarefa'); return; }

    // Save additional assignees
    if (taskId && additionalAssignees.length > 0) {
      await setTaskAssigneesDb(taskId, additionalAssignees);
    } else if (taskId && additionalAssignees.length === 0) {
      await setTaskAssigneesDb(taskId, []);
    }

    toast.success(editingTask ? 'Tarefa atualizada!' : 'Tarefa criada!');
    resetForm();
    setShowCreateTask(false);
    setEditingTask(null);
  };

  const openCreateTemplate = async (columnId: string) => {
    const taskData: any = {
      title: 'Escreva um Título...',
      status: columnId,
      priority: 'medium' as const,
      is_template: true,
    };
    const result = await createTask(taskData);
    if (result.error) { toast.error('Erro ao criar template'); return; }
    if (result.data) {
      const col = columns.find(c => c.id === columnId);
      const userName = profile?.display_name || profile?.name || 'Usuário';
      await logTaskActivity(result.data.id, profile?.id || '', userName, 'create', `${userName} criou este template na coluna "${col?.title || 'coluna'}"`);
      setSelectedTask(result.data as any);
      setShowTaskDetail(true);
    }
  };

  const duplicateTemplateAsCard = async (template: BoardTask, targetColumnId: string) => {
    const taskData = {
      title: template.title,
      description: template.description || undefined,
      status: targetColumnId,
      priority: template.priority,
      cover_image: template.cover_image || undefined,
      is_template: false,
    };
    const result = await createTask(taskData);
    if (result.error) {
      toast.error('Erro ao criar card a partir do template');
    } else {
      // Copy the template's checklists: groups first (new ids), then every item in ONE insert
      if (result.data) {
        const [{ data: groups }, { data: subtasks }] = await Promise.all([
          supabase.from('subtask_groups').select('id,title,position').eq('task_id', template.id),
          supabase.from('task_subtasks').select('title,position,group_id').eq('task_id', template.id).order('position'),
        ]);
        const gmap = new Map<string, string>();
        if (groups && groups.length) {
          const { data: ng } = await supabase.from('subtask_groups').insert(groups.map((g) => ({ task_id: result.data!.id, title: g.title, position: g.position }))).select('id,title,position');
          for (const g of groups) { const n = (ng || []).find((x) => x.title === g.title && x.position === g.position); if (n) gmap.set(g.id, n.id); }
        }
        if (subtasks && subtasks.length) {
          await supabase.from('task_subtasks').insert(subtasks.map((st) => ({ task_id: result.data!.id, title: st.title, position: st.position, group_id: st.group_id ? gmap.get(st.group_id) || null : null })));
        }
      }
      toast.success('Card criado a partir do template!');
    }
    setShowTemplatePicker(null);
  };

  // Atalhos de teclado do mural (PC): N novo card na 1ª coluna · F pesquisar · 1–6 visões · ? lista de atalhos.
  // Ignored while typing or when a dialog is open.
  useEffect(() => {
    if (isMobile) return;
    const VIEWS: BoardViewMode[] = ['board', 'list', 'calendar', 'timeline', 'workload', 'insights'];
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (document.querySelector('[role="dialog"], [role="menu"], [role="listbox"]')) return;
      const k = e.key;
      if (k === 'n' || k === 'N') { const first = [...columns].sort((a, b) => (a.position ?? 0) - (b.position ?? 0))[0]; if (first) { e.preventDefault(); openCreateTask(first.id); } }
      else if (k === 'f' || k === 'F' || k === '/') { e.preventDefault(); boardSearchRef.current?.focus(); }
      else if (/^[1-6]$/.test(k)) { e.preventDefault(); setBoardView(VIEWS[Number(k) - 1]); if (!showBoard) toggleBoard(); }
      else if (k === '?') { e.preventDefault(); setShowKeys(true); }
    };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }); // re-bound every render so it always sees the current columns/handlers

  const handleDeleteTask = async (taskId: string, isTemplate = false) => {
    if (!(await appConfirm(isTemplate ? { title: 'Excluir este template?', message: 'Templates não vão para a lixeira: a exclusão é definitiva.', confirmText: 'Excluir', danger: true } : { title: 'Excluir este card?', message: hasTrash ? 'Ele vai para a Lixeira do mural (em Arquivados) e pode ser restaurado por 30 dias.' : 'Esta ação não pode ser desfeita.', confirmText: 'Excluir', danger: true }))) return;
    const { error } = await deleteTask(taskId);
    if (error) { toast.error(/CARD_WAR_ROOM/.test(error.message || '') ? 'Este card está ligado a uma War Room ativa.' : 'Erro ao excluir o card'); return; }
    toast.success(isTemplate ? 'Template excluído' : hasTrash ? 'Card enviado para a lixeira' : 'Card excluído');
    await refetchTasks();
  };

  const handleAddColumn = async () => {
    if (!newColumnTitle.trim()) return;
    const { error } = await addColumn(newColumnTitle.trim(), newColumnColor);
    if (error) toast.error('Erro ao criar coluna');
    else { toast.success('Coluna criada!'); setNewColumnTitle(''); setShowAddColumn(false); }
  };

  const handleDeleteColumn = async (colId: string) => {
    const colTasks = tasks.filter(t => t.status === colId);
    if (colTasks.length > 0) { toast.error('Remova as tarefas antes de excluir a coluna'); return; }
    if (!(await appConfirm({ title: 'Excluir esta coluna?', confirmText: 'Excluir', danger: true }))) return;
    const { error } = await deleteColumn(colId);
    if (error) { toast.error('Erro ao excluir coluna'); return; }
    toast.success('Coluna excluída');
    await refetchColumns();
  };

  const handleArchiveTask = async (taskId: string) => {
    const { error } = await archiveTask(taskId);
    if (error) { toast.error('Erro ao arquivar'); return; }
    toast.success('Card arquivado');
  };

  const handleToggleEmergency = async (taskId: string, currentState: boolean) => {
    const { error } = await updateTask(taskId, { is_emergency: !currentState } as any);
    if (error) { toast.error('Erro ao alterar modo emergente'); return; }
    toast.success(!currentState ? 'Modo Emergente ativado' : 'Modo Emergente desativado');
  };

  const handleMakeTemplate = async (taskId: string) => {
    if (!(await appConfirm({ title: 'Tornar este card um template?', message: 'Ele passará a servir de modelo para novos cards.', confirmText: 'Tornar template' }))) return;
    const { error } = await updateTask(taskId, { is_template: true } as any);
    if (error) { toast.error('Erro ao converter'); return; }
    toast.success('Card convertido em template!');
  };


  const handleArchiveColumn = async (colId: string) => {
    const colTasks = tasks.filter(t => t.status === colId);
    if (colTasks.length === 0) { toast.info('Nenhum card para arquivar'); return; }
    if (!(await appConfirm({ title: `Arquivar ${colTasks.length} card(s) desta coluna?`, message: 'Os cards podem ser recuperados depois em Arquivados.', confirmText: 'Arquivar' }))) return;
    const { error } = await archiveColumnTasks(colId);
    if (error) { toast.error('Erro ao arquivar'); return; }
    toast.success(`${colTasks.length} card(s) arquivado(s)`);
  };

  const handleUnarchiveTask = async (taskId: string) => {
    const { error } = await unarchiveTask(taskId);
    if (error) { toast.error('Erro ao desarquivar'); return; }
    toast.success('Card restaurado');
  };

  const handleRenameColumn = async (colId: string) => {
    if (!editColumnTitle.trim()) return;
    const { error } = await updateColumn(colId, { title: editColumnTitle.trim() } as any);
    if (error) { toast.error('Erro ao renomear'); return; }
    toast.success('Coluna renomeada');
    setEditingColumnId(null);
    setEditColumnTitle('');
    refetchColumns();
  };

  const handleMoveColumn = async (colId: string, direction: 'left' | 'right') => {
    const idx = columns.findIndex(c => c.id === colId);
    if (idx < 0) return;
    const swapIdx = direction === 'left' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= columns.length) return;
    const colA = columns[idx];
    const colB = columns[swapIdx];
    await Promise.all([
      updateColumn(colA.id, { position: colB.position } as any),
      updateColumn(colB.id, { position: colA.position } as any),
    ]);
    toast.success('Coluna movida');
    refetchColumns();
  };

  const handleAddMember = async (user: any) => {
    const { error } = await addMember(user.user_id, user.id);
    if (error) toast.error('Erro ao adicionar');
    else toast.success('Membro adicionado!');
  };

  const handleRemoveMember = async (memberId: string) => {
    const { error } = await removeMember(memberId);
    if (error) toast.error('Erro ao remover');
    else toast.success('Membro removido');
  };

  const handleChangeBg = async (bgId: string) => {
    await onUpdateBoard(board.id, { background_image: bgId });
    toast.success('Fundo atualizado!');
  };

  const handleCustomBg = async () => {
    if (!customBgUrl.trim()) return;
    await onUpdateBoard(board.id, { background_image: customBgUrl.trim() });
    toast.success('Fundo personalizado aplicado!');
    setCustomBgUrl('');
  };

  const handleSaveAutomation = async () => {
    if (!showAutomation) return;
    const updates: Record<string, string | boolean | null> = {
      auto_assign_to: autoAssign !== 'none' ? autoAssign : null,
      auto_cover: autoCover !== 'none' ? autoCover : null,
      is_conclusion: autoConclusion,
      is_template_column: autoTemplate,
    };
    const { error } = await updateColumn(showAutomation.id, updates as any);
    if (error) { toast.error('Erro ao salvar automação'); return; }

    // If template column is toggled, update all existing cards in this column
    const colTasks = tasks.filter(t => t.status === showAutomation.id);
    if (colTasks.length > 0) {
      for (const t of colTasks) {
        if (t.is_template !== autoTemplate) {
          await updateTask(t.id, { is_template: autoTemplate } as any);
        }
      }
    }

    // The column's automations also apply to the cards ALREADY in it (owner 06/12/2026), not only to new ones:
    // cover, responsável (fills an empty one; otherwise the person becomes co-responsável, nobody is removed) and the
    // automatic checklist (only on cards without a checklist). Templates and War Room-locked cards are skipped.
    let applied = 0;
    if (!autoTemplate) {
      const cover = autoCover !== 'none' ? autoCover : null;
      const who = autoAssign !== 'none' ? autoAssign : null;
      for (const t of colTasks) {
        if (t.is_template || warLocks.has(t.id)) continue;
        let touched = false;
        const up: Record<string, unknown> = {};
        if (cover && t.cover_image !== cover) up.cover_image = cover;
        if (who && !t.assigned_to) up.assigned_to = who;
        if (Object.keys(up).length) { await updateTask(t.id, up as any); touched = true; }
        if (who && t.assigned_to && t.assigned_to !== who && !getTaskAssignees(t.id).some(x => x.profile_id === who)) {
          const { error: ae } = await supabase.from('task_assignees').insert({ task_id: t.id, profile_id: who });
          if (!ae) touched = true;
        }
        const before = applied;
        await applyColumnAutoSubtasksQuiet(t.id, showAutomation.id).then((ok) => { if (ok && applied === before) touched = true; });
        if (touched) applied++;
      }
    }
    toast.success(applied ? `Automação salva e aplicada em ${applied} card${applied === 1 ? '' : 's'} que já estavam na coluna.` : 'Automação salva!');
    setShowAutomation(null);
    refetchColumns();
    refetchTasks();
  };

  const openAutomation = (col: TaskBoardColumn) => {
    setAutoAssign(col.auto_assign_to || 'none');
    setAutoCover(col.auto_cover || 'none');
    setAutoConclusion(col.is_conclusion || false);
    setAutoTemplate((col as any).is_template_column || false);
    setAutoTab('appearance');
    setShowAutomation(col);
  };

  const handleAutoCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const result = await uploadFile(file);
    if (result) {
      setAutoCover(result.url);
    }
  };

  const handleCreateLabel = async () => {
    if (!newLabelName.trim()) return;
    const { error } = await createLabel(newLabelName.trim(), newLabelColor);
    if (error) toast.error('Erro ao criar etiqueta');
    else { toast.success('Etiqueta criada!'); setNewLabelName(''); }
  };

  const handleToggleLabel = async (taskId: string, labelId: string) => {
    const tLabels = getTaskLabels(taskId);
    const hasLabel = tLabels.some(l => l.id === labelId);
    const label = labels.find(l => l.id === labelId);
    if (hasLabel) {
      await removeLabel(taskId, labelId);
    } else {
      await assignLabel(taskId, labelId);
    }
    if (profile && label) {
      await logTaskActivity(
        taskId,
        profile.id,
        profile.display_name || profile.name,
        'label',
        hasLabel ? `removeu a etiqueta "${label.name}"` : `adicionou a etiqueta "${label.name}"`
      );
    }
  };

  const handleQuickComplete = async (task: BoardTask) => {
    const conclusionCol = columns.find(c => c.is_conclusion);
    if (!conclusionCol) { toast.error('Nenhuma coluna de conclusão configurada'); return; }
    { const b = openBlocker(task.id); if (b) { toast.error(`Este card depende do #${b.task_number} "${b.title}", que ainda não foi concluído.`); return; } }
    const moveCheck = canMoveToColumn(task.status, conclusionCol.id);
    if (!moveCheck.allowed) { toast.error(moveCheck.reason || 'Movimento bloqueado'); return; }
    await moveTask(task.id, conclusionCol.id, 0);
    await updateTask(task.id, {
      completed_at: new Date().toISOString(),
      completed_late: task.due_date ? new Date() > new Date(task.due_date) : false,
      delay_days: task.due_date ? Math.max(0, Math.ceil((new Date().getTime() - new Date(task.due_date).getTime()) / (1000 * 60 * 60 * 24))) : 0,
    });
    toast.success('Tarefa concluída!');
    if (profile) {
      await logTaskActivity(task.id, profile.id, profile.display_name || profile.name, 'complete', 'marcou como concluída');
    }
  };

  /** Same as applyColumnAutoSubtasks without the notice; true when a checklist was added. */
  const applyColumnAutoSubtasksQuiet = async (taskId: string, columnId: string): Promise<boolean> => {
    try {
      const { data: autoSubs } = await supabase.from('column_auto_subtasks').select('*').eq('column_id', columnId).order('group_title').order('position');
      if (!autoSubs || autoSubs.length === 0) return false;
      const { data: existing } = await supabase.from('task_subtasks').select('id').eq('task_id', taskId).limit(1);
      if (existing && existing.length > 0) return false;
      const groupMap = new Map<string, any[]>();
      autoSubs.forEach((x: any) => { if (!groupMap.has(x.group_title)) groupMap.set(x.group_title, []); groupMap.get(x.group_title)!.push(x); });
      let pos = 0;
      for (const [title, items] of groupMap) {
        const { data: group } = await supabase.from('subtask_groups').insert({ task_id: taskId, title, position: pos++ }).select().single();
        if (group) await supabase.from('task_subtasks').insert(items.map((item: any, idx: number) => ({ task_id: taskId, title: item.title, position: idx, group_id: group.id })));
      }
      return true;
    } catch { return false; }
  };

  const applyColumnAutoSubtasks = async (taskId: string, columnId: string) => {
    try {
      const { data: autoSubs } = await supabase.from('column_auto_subtasks').select('*').eq('column_id', columnId).order('group_title').order('position');
      if (!autoSubs || autoSubs.length === 0) return;
      const { data: existing } = await supabase.from('task_subtasks').select('id').eq('task_id', taskId).limit(1);
      if (existing && existing.length > 0) return;
      const groupMap = new Map<string, any[]>();
      autoSubs.forEach((s: any) => {
        if (!groupMap.has(s.group_title)) groupMap.set(s.group_title, []);
        groupMap.get(s.group_title)!.push(s);
      });
      let pos = 0;
      for (const [title, items] of groupMap) {
        const { data: group } = await supabase.from('subtask_groups').insert({ task_id: taskId, title, position: pos++ }).select().single();
        if (group) {
          await supabase.from('task_subtasks').insert(items.map((item: any, idx: number) => ({ task_id: taskId, title: item.title, position: idx, group_id: group.id })));
        }
      }
      toast.info('Subtarefas automáticas aplicadas');
    } catch (err) { console.error('Error applying auto subtasks:', err); }
  };

  // Drag and drop (no React state while dragging: highlights are DOM classes, the drop is optimistic)
  const clearOver = () => {
    const o = overRef.current;
    o.col?.classList.remove('kb-col-over');
    if (o.card && o.cls) o.card.classList.remove(o.cls);
    overRef.current = { col: null, card: null, cls: '' };
  };
  const handleDragStart = (e: React.DragEvent, task: BoardTask) => {
    if (warLocks.has(task.id)) { e.preventDefault(); toast.error('Card controlado pela War Room: não pode ser movido enquanto ela estiver ativa.'); return; }
    const el = e.currentTarget as HTMLElement;
    const r = el.getBoundingClientRect();
    dragRef.current = { task, gx: e.clientX - r.left, gy: e.clientY - r.top, el };
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', task.id);
    try { e.dataTransfer.setDragImage(el, e.clientX - r.left, e.clientY - r.top); } catch { /* old browsers */ }
    // after the browser took the drag snapshot
    requestAnimationFrame(() => { if (dragRef.current?.el === el) el.classList.add('kb-src'); });
  };
  /** Insert index for a drop on a card: before it in the upper half, after it in the lower half. */
  const dropIndex = (e: React.DragEvent, index: number) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return e.clientY > r.top + r.height / 2 ? index + 1 : index;
  };
  const handleDragOver = (e: React.DragEvent, _colId: string, position?: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const target = e.currentTarget as HTMLElement;
    const col = target.closest('[data-kb-col]') as HTMLElement | null;
    const o = overRef.current;
    if (o.col !== col) { o.col?.classList.remove('kb-col-over'); col?.classList.add('kb-col-over'); o.col = col; }
    const card = position !== undefined ? target : null;
    const cls = card ? (dropIndex(e, position!) > position! ? 'kb-ins-after' : 'kb-ins-before') : '';
    if (o.card !== card || o.cls !== cls) {
      if (o.card && o.cls) o.card.classList.remove(o.cls);
      if (card && cls && card !== dragRef.current?.el) card.classList.add(cls);
      o.card = card; o.cls = cls;
    }
  };
  const handleDragLeave = (e: React.DragEvent) => {
    const col = e.currentTarget as HTMLElement;
    const to = e.relatedTarget as Node | null;
    if (to && col.contains(to)) return;
    if (overRef.current.col === col) clearOver();
  };
  const handleDrop = (e: React.DragEvent, colId: string, position?: number) => {
    e.preventDefault();
    clearOver();
    const d = dragRef.current;
    if (!d) return;
    dragRef.current = null;
    d.el.classList.remove('kb-src');
    const task = d.task;
    // The card lands where it was released and glides into its slot (transform only).
    flyRef.current = { id: task.id, x: e.clientX - d.gx, y: e.clientY - d.gy, t: performance.now() };

    if (task.status === colId && position !== undefined) {
      const list = tasksByColumn.get(colId) || [];
      const cur = list.findIndex((t) => t.id === task.id);
      const to = cur >= 0 && position > cur ? position - 1 : position;
      if (to === cur) { flyRef.current = { ...flyRef.current, t: performance.now() }; setFlyTick((n) => n + 1); return; }
      void reorderInColumn(task.id, to);
      return;
    }
    if (task.status === colId) { setFlyTick((n) => n + 1); return; }
    moveToColumn(task, colId, position);
  };
  /** Same move the kanban drag does (workflow rules, column automations, conclusion data, activity log). */
  const moveToColumn = (task: BoardTask, colId: string, position?: number) => {
    if (task.status === colId) return;
    if (warLocks.has(task.id)) { toast.error('Card controlado pela War Room: não pode ser movido enquanto ela estiver ativa.'); return; }
    if (columns.find((c) => c.id === colId)?.is_conclusion) { const b = openBlocker(task.id); if (b) { toast.error(`Este card depende do #${b.task_number} "${b.title}", que ainda não foi concluído.`); return; } }

    // Workflow rule check
    const moveCheck = canMoveToColumn(task.status, colId);
    if (!moveCheck.allowed) {
      toast.error(moveCheck.reason || 'Movimento bloqueado por regra de workflow');
      return;
    }

    const sourceCol = columns.find(c => c.id === task.status);
    const targetCol = columns.find(c => c.id === colId);
    const colTasks = tasks.filter(t => t.status === colId);

    // Optimistic move (updates local state synchronously inside the hook)
    const movePromise = moveTask(task.id, colId, position ?? colTasks.length);

    const autoUpdates: Record<string, any> = {};
    if (targetCol) {
      if (targetCol.auto_assign_to) autoUpdates.assigned_to = targetCol.auto_assign_to;
      if (targetCol.auto_cover) autoUpdates.cover_image = targetCol.auto_cover;
      if ((targetCol as any).is_template_column) autoUpdates.is_template = true;

      if (targetCol.is_conclusion) {
        autoUpdates.completed_at = new Date().toISOString();
        if (task.due_date) {
          const due = new Date(task.due_date);
          const now = new Date();
          due.setHours(0, 0, 0, 0);
          now.setHours(0, 0, 0, 0);
          const diffDays = Math.ceil((now.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));
          autoUpdates.completed_late = diffDays > 0;
          autoUpdates.delay_days = diffDays > 0 ? diffDays : 0;
        } else {
          autoUpdates.completed_late = false;
          autoUpdates.delay_days = 0;
        }
      }

      if (Object.keys(autoUpdates).length > 0) {
        if (targetCol.is_conclusion) {
          toast.info(autoUpdates.completed_late ? `Concluída com ${autoUpdates.delay_days} dia(s) de atraso` : 'Concluída no prazo!');
        } else {
          toast.info('Automações da coluna aplicadas');
        }
      }
    }

    void (async () => {
      try {
        await movePromise;
        if (profile && targetCol) {
          void logTaskActivity(
            task.id,
            profile.id,
            profile.display_name || profile.name,
            'move',
            `moveu de "${sourceCol?.title || '?'}" para "${targetCol.title}"`
          );
        }
        if (targetCol) {
          if (Object.keys(autoUpdates).length > 0) await updateTask(task.id, autoUpdates);
          await applyColumnAutoSubtasks(task.id, colId);
        }
      } catch (err) {
        console.error('Erro ao concluir movimentação do card:', err);
      }
    })();
  };

  const handleDragEnd = () => {
    clearOver();
    const d = dragRef.current;
    if (d) { d.el.classList.remove('kb-src'); dragRef.current = null; }
  };
  const [, setFlyTick] = useState(0);
  useLayoutEffect(() => {
    const f = flyRef.current;
    if (!f) return;
    if (performance.now() - f.t > 1200) { flyRef.current = null; return; }
    const el = document.querySelector(`[data-task-id="${f.id}"]`) as HTMLElement | null;
    if (!el) return;
    flyRef.current = null;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const r = el.getBoundingClientRect();
    const dx = f.x - r.left, dy = f.y - r.top;
    if (Math.abs(dx) + Math.abs(dy) < 2) return;
    el.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) rotate(1.2deg) scale(1.02)`, boxShadow: '0 18px 36px -12px rgba(15,23,42,.35)' },
        { transform: 'none', boxShadow: '0 1px 2px rgba(15,23,42,.05)' },
      ],
      { duration: 300, easing: 'cubic-bezier(.22,1,.36,1)' },
    );
  });

  const effBg = effectiveBoardBg(board);
  const boardBg = getBoardBg(effBg);
  const boardBgStyle = privBgUrl ? (privBgSrc ? { backgroundImage: `url(${privBgSrc})`, backgroundSize: 'cover', backgroundPosition: 'center' } : {}) : getBoardBgStyle(effBg);
  const isDarkBg = isBoardBgDark(effBg);

  // Drag-to-scroll handlers for desktop board
  const handleBoardMouseDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    // Cards stay draggable/clickable; controls stay interactive
    if (target.closest('[draggable="true"], button, a, input, textarea, select, [role="menu"], [role="dialog"], [contenteditable="true"]')) return;
    if (!boardScrollRef.current) return;
    setIsDraggingBoard(true);
    dragStartRef.current = { x: e.clientX, scrollLeft: boardScrollRef.current.scrollLeft };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
  };
  const handleBoardMouseMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current || !boardScrollRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    boardScrollRef.current.scrollLeft = dragStartRef.current.scrollLeft - dx;
  };
  const handleBoardMouseUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    setIsDraggingBoard(false);
    dragStartRef.current = null;
  };

  return (
    <div className={cn('flex flex-col h-full relative', fullscreen && 'fixed inset-0 z-[45] h-[100dvh] w-screen bg-background', boardBg)} style={boardBgStyle} data-board-fullscreen={fullscreen ? 'true' : undefined}>
      {/* Dark overlay for image backgrounds to improve readability */}
      {isDarkBg && <div className="absolute inset-0 bg-black/40 pointer-events-none z-0" />}
      {/* Search is now inline in header */}

      {/* Header */}
      <div className={cn("flex items-center gap-2 p-3 border-b border-border backdrop-blur-sm relative z-10", isDarkBg ? "bv-dark bg-black/50 text-white" : "bg-background/80")}>
        <Button variant="ghost" size="icon" onClick={onBack} className={isDarkBg ? "text-white hover:bg-white/20" : ""}><ArrowLeft className="h-5 w-5" /></Button>
        <div className="flex-1 min-w-0">
          <h2 className={cn("font-semibold truncate", isDarkBg ? "text-white" : "text-foreground")}>{board.name}</h2>
          <p className={cn("text-xs", isDarkBg ? "text-white/70" : "text-muted-foreground")}>{tasks.filter(t => !t.is_template).length} tarefas</p>
        </div>

        {/* Member avatars - only on desktop */}
        {!isMobile && (
          <TooltipProvider>
            <div className="flex items-center -space-x-2 mr-1">
              {members.slice(0, 5).map(m => (
                <Tooltip key={m.id}>
                  <TooltipTrigger asChild>
                    <Avatar className="h-7 w-7 border-2 border-background">
                      <AvatarImage src={m.profile?.avatar_url || ''} />
                      <AvatarFallback className="text-[9px] bg-primary text-primary-foreground">
                        {getInitials(m.profile?.display_name || m.profile?.name || 'U')}
                      </AvatarFallback>
                    </Avatar>
                  </TooltipTrigger>
                  <TooltipContent>{m.profile?.display_name || m.profile?.name}</TooltipContent>
                </Tooltip>
              ))}
              {members.length > 5 && (
                <Avatar className="h-7 w-7 border-2 border-background">
                  <AvatarFallback className="text-[9px] bg-muted text-muted-foreground">
                    +{members.length - 5}
                  </AvatarFallback>
                </Avatar>
              )}
            </div>
          </TooltipProvider>
        )}

        <div className="flex items-center gap-1">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              ref={boardSearchRef}
              placeholder="Pesquisar... (F)"
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setShowSearch(true); }}
              onFocus={() => { if (searchQuery) setShowSearch(true); }}
              onBlur={() => setTimeout(() => setShowSearch(false), 200)}
              className={cn("pl-8 h-8 text-xs bg-muted/50 focus-visible:ring-primary", isMobile ? "w-28" : "w-52")}
            />
            {/* Dropdown results */}
            {showSearch && searchQuery.trim() && !isMobile && (() => {
              const q = searchQuery.toLowerCase().trim();
              const allSearchTasks = [...tasks, ...archivedTasks].filter(t =>
                t.title.toLowerCase().includes(q) || t.description?.toLowerCase().includes(q) || `#${t.task_number}`.includes(q) || fieldHay(t.id).includes(q)
              );
              // portal: the board columns create their own layers, so an absolute list under the header got hidden behind them
              const r = boardSearchRef.current?.getBoundingClientRect();
              const w = Math.max(r?.width || 0, 340);
              return createPortal(
                <div style={{ position: 'fixed', top: (r?.bottom || 0) + 6, left: Math.min(r?.left || 0, window.innerWidth - w - 12), width: w, zIndex: 80 }} className="rounded-[10px] border border-border bg-card shadow-xl overflow-hidden max-h-80 overflow-y-auto">
                  {allSearchTasks.length === 0 ? (
                    <div className="p-4 text-center text-sm text-muted-foreground">Nenhum card encontrado</div>
                  ) : (
                    allSearchTasks.slice(0, 10).map(t => {
                      const col = columns.find(c => c.id === t.status);
                      return (
                        <button
                          key={t.id}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setSelectedTask(t); setShowTaskDetail(true); setShowSearch(false); setSearchQuery('');
                          }}
                          className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-muted/50 transition-colors border-b border-border last:border-b-0"
                        >
                          <div className="w-2.5 h-2.5 rounded-full flex-shrink-0 mt-1" style={{ backgroundColor: col?.color || 'hsl(var(--muted-foreground))' }} />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-foreground truncate">#{t.task_number} {t.title}</p>
                            <p className="text-xs text-muted-foreground truncate">{col?.title || 'Sem coluna'}{t.is_archived ? ' • Arquivado' : ''}{(() => { if (!extras || t.title.toLowerCase().includes(q)) return null; const f = extras.fields.find((ff) => fieldText(ff, extras.valueOf(t.id, ff.id)).toLowerCase().includes(q)); return f ? ` • ${f.name}: ${fieldText(f, extras.valueOf(t.id, f.id))}` : null; })()}</p>
                          </div>
                          <Badge className={cn('text-[9px] text-white flex-shrink-0 mt-0.5', PRIORITIES.find(p => p.id === t.priority)?.color)}>
                            {PRIORITIES.find(p => p.id === t.priority)?.label}
                          </Badge>
                        </button>
                      );
                    })
                  )}
                </div>, document.body
              );
            })()}
          </div>

          {isMobile ? (
            /* Mobile: Hamburger menu for all options */
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className={isDarkBg ? "text-white hover:bg-white/20" : ""}>
                  <Menu className="h-5 w-5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem onClick={() => setShowFilter(true)}>
                  <Filter className="h-4 w-4 mr-2" /> Filtro {isFilterActive(taskFilter) && '●'}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setShowReport(true)}>
                  <FileDown className="h-4 w-4 mr-2" /> Relatório
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setShowMembers(true)}>
                  <Users className="h-4 w-4 mr-2" /> Membros
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setShowFields(true)}>
                  <SlidersHorizontal className="h-4 w-4 mr-2" /> Campos personalizados
                </DropdownMenuItem>
                {isAdminOrOwner && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => setShowDistribution(true)}>
                      <Shuffle className="h-4 w-4 mr-2" /> Auto-distribuição
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setShowScore(true)}>
                      <Trophy className="h-4 w-4 mr-2" /> Score
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setShowShareDialog(true)}>
                      <Share2 className="h-4 w-4 mr-2" /> Compartilhar
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setShowJoinRequests(true)}>
                      <UserPlus className="h-4 w-4 mr-2" /> Solicitações {joinRequests.length > 0 && `(${joinRequests.length})`}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => setShowArchive(true)}>
                      <Archive className="h-4 w-4 mr-2" /> Arquivados
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setShowSettings(true)}>
                      <Settings className="h-4 w-4 mr-2" /> Configurações
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <>
              {/* Sempre à vista: filtro, membros e compartilhar. O resto fica em 3 menus por tipo de função. */}
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setShowFilter(true)}
                title="Filtro"
                className={cn('relative', isFilterActive(taskFilter) && "text-primary")}
              >
                <Filter className="h-4 w-4" />
                {isFilterActive(taskFilter) && <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-primary" />}
              </Button>
              <Button variant="ghost" size="icon" onClick={() => setShowMembers(true)} title="Membros">
                <Users className="h-4 w-4" />
              </Button>
              {isAdminOrOwner && (
                <Button variant="ghost" size="icon" onClick={() => setShowShareDialog(true)} title="Compartilhar quadro">
                  <Share2 className="h-4 w-4" />
                </Button>
              )}
              <span className={cn('mx-1 h-5 w-px', isDarkBg ? 'bg-white/30' : 'bg-border')} aria-hidden />
              <BoardToolMenu label="Organizar" icon={Wand2} dark={isDarkBg} items={[
                { icon: Activity, label: 'Modo Operação', hint: 'Ordena as colunas e sobe a prioridade do que vence', onClick: () => setShowOperationMode(true) },
                ...(isAdminOrOwner ? [{ icon: Shuffle, label: 'Auto-distribuição', hint: 'Divide os cards entre os membros', onClick: () => setShowDistribution(true) }] : []),
                { icon: Zap, label: 'Automações', hint: 'Regras SE → ENTÃO do mural', onClick: () => { setAutomationTaskId(undefined); setShowAutomationRules(true); } },
                { icon: ListPlus, label: 'Criar cards de um texto', hint: 'A IA transforma uma ata ou e-mail em cards', onClick: () => setShowAiCards(true) },
              ]} />
              <BoardToolMenu label="Acompanhar" icon={BarChart3} dark={isDarkBg} badge={isAdminOrOwner ? joinRequests.length : 0} items={[
                { icon: FileDown, label: 'Relatório em PDF', hint: 'Resumo do mural para imprimir ou enviar', onClick: () => setShowReport(true) },
                { icon: Sparkles, label: 'Resumo com IA', hint: 'Situação, atrasos e próximos prazos', onClick: () => setShowAiSummary(true) },
                ...(isAdminOrOwner ? [
                  { icon: Trophy, label: 'Score', hint: 'Pontuação mensal de cada membro', onClick: () => setShowScore(true) },
                  { icon: UserPlus, label: 'Solicitações', hint: 'Pedidos para entrar no mural', onClick: () => setShowJoinRequests(true), badge: joinRequests.length },
                ] : []),
              ]} />
              <BoardToolMenu label="Configurar" icon={Settings} dark={isDarkBg} items={[
                { icon: Tag, label: 'Etiquetas', hint: 'Criar e editar as etiquetas', onClick: () => setShowLabelsManager(true) },
                { icon: SlidersHorizontal, label: 'Campos personalizados', hint: 'Valor, cliente, tipo… em cada card', onClick: () => setShowFields(true) },
                { icon: Palette, label: 'Personalização', hint: 'Cor das colunas, vidro e cards', onClick: () => setShowLook(true) },
                ...(isAdminOrOwner ? [
                  { icon: Archive, label: 'Arquivados e lixeira', hint: 'Recuperar cards guardados ou excluídos', onClick: () => setShowArchive(true) },
                  { icon: Settings, label: 'Configurações do mural', hint: 'Nome, fundo, colunas e permissões', onClick: () => setShowSettings(true) },
                ] : []),
              ]} />
            </>
          )}
        </div>
        {!isMobile && (
          <Button variant="ghost" size="icon" onClick={toggleFullscreen} title={fullscreen ? 'Sair da tela cheia (Esc)' : 'Tela cheia'} aria-pressed={fullscreen} className={isDarkBg ? 'text-white hover:bg-white/20' : ''}>
            {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </Button>
        )}
      </div>

      {/* Board area with optional planner */}
      <div className="flex-1 overflow-hidden relative z-10 flex transition-all duration-300">
        {/* Planner sidebar - Trello style */}
        <AnimatePresence>
        {showPlanner && (
          <motion.div
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: showBoard ? 300 : '100%', opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: 'easeInOut' }}
            className="overflow-hidden flex-shrink-0 p-2"
          >
            <div className={cn(
              "h-full overflow-y-auto p-4 space-y-4 rounded-xl",
              "bg-muted/60 backdrop-blur-sm text-foreground border border-border/50"
            )}>
              {/* Header */}
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Calendar className="h-4 w-4 text-primary" />
                  </div>
                  <div>
                    <h3 className="font-display font-semibold text-sm text-foreground">
                      Planejador
                    </h3>
                    <p className="text-[11px] text-muted-foreground capitalize">
                      {new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}
                    </p>
                  </div>
                </div>
              </div>

              {(() => {
                const todayTasks = tasks.filter(t => {
                  if (!t.due_date) return false;
                  return new Date(t.due_date).toDateString() === new Date().toDateString();
                }).sort((a, b) => new Date(a.due_date!).getTime() - new Date(b.due_date!).getTime());

                const completedCount = todayTasks.filter(t => !!t.completed_at || conclusionColumnIds.includes(t.status)).length;

                return todayTasks.length === 0 ? (
                  <div className="flex flex-col items-center py-6 text-center px-4">
                    <img src={plannerEmptyIllustration} alt="Planejador" className="w-36 h-auto mb-4 opacity-80 rounded-lg" />
                    <h4 className="text-sm font-semibold text-foreground mb-2">Seu planejador diário</h4>
                    <p className="text-xs text-muted-foreground leading-relaxed mb-3">
                      Aqui você visualiza todas as tarefas programadas para o dia de hoje, organizadas por horário.
                    </p>
                    <div className="space-y-1.5 text-left w-full">
                      <div className="flex items-start gap-2 text-xs text-muted-foreground">
                        <Clock4 className="h-3.5 w-3.5 mt-0.5 text-orange-400 flex-shrink-0" />
                        <span>Defina <strong className="text-foreground">datas de entrega</strong> nos cards para que apareçam aqui</span>
                      </div>
                      <div className="flex items-start gap-2 text-xs text-muted-foreground">
                        <ListTodo className="h-3.5 w-3.5 mt-0.5 text-primary flex-shrink-0" />
                        <span>Veja suas tarefas do dia em <strong className="text-foreground">uma única visão</strong></span>
                      </div>
                      <div className="flex items-start gap-2 text-xs text-muted-foreground">
                        <Activity className="h-3.5 w-3.5 mt-0.5 text-green-500 flex-shrink-0" />
                        <span>Clique em qualquer card para abrir os <strong className="text-foreground">detalhes</strong></span>
                      </div>
                    </div>
                    <p className="text-[10px] text-muted-foreground/60 mt-4">Nenhuma tarefa agendada para hoje</p>
                  </div>
                ) : (
                  <>
                    {/* Progress summary */}
                    <div className="rounded-lg bg-background/80 border border-border/50 p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-foreground">{completedCount}/{todayTasks.length} concluídas</span>
                        <span className="text-[10px] text-muted-foreground">
                          {todayTasks.length > 0 ? Math.round((completedCount / todayTasks.length) * 100) : 0}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                        <motion.div
                          className="h-full rounded-full bg-gradient-to-r from-primary to-primary/70"
                          initial={{ width: 0 }}
                          animate={{ width: `${todayTasks.length > 0 ? (completedCount / todayTasks.length) * 100 : 0}%` }}
                          transition={{ duration: 0.6, ease: 'easeOut' }}
                        />
                      </div>
                    </div>

                    <div className="h-px bg-border/50" />

                    {/* Task cards */}
                    <div className="space-y-2">
                      {todayTasks.map((t, idx) => {
                        const col = columns.find(c => c.id === t.status);
                        const isCompleted = !!t.completed_at || conclusionColumnIds.includes(t.status);
                        const dueInfo = getDueDateInfo(t.due_date, isCompleted);
                        const taskLabelsForCard = getTaskLabels(t.id);
                        const sc = subtaskCounts[t.id];
                        const extraAssignees = getTaskAssignees(t.id);
                        const priorityData = PRIORITIES.find(p => p.id === t.priority);

                        return (
                          <motion.div
                            key={t.id}
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: idx * 0.04, duration: 0.25 }}
                            className={cn(
                              "group relative rounded-lg bg-background border border-border/60 cursor-pointer overflow-hidden",
                              "hover:shadow-md hover:border-border transition-all duration-200",
                              isCompleted && "opacity-60"
                            )}
                            onClick={() => { setSelectedTask(t); setShowTaskDetail(true); }}
                          >
                            {/* Priority color bar */}
                            <div className={cn('h-1 w-full', priorityData?.color || 'bg-blue-500')} />

                            <div className="p-3 space-y-2">
                              {/* Labels */}
                              {taskLabelsForCard.length > 0 && (
                                <div className="flex flex-wrap gap-1">
                                  {taskLabelsForCard.map(l => (
                                    <span
                                      key={l.id}
                                      className="inline-block h-1.5 w-8 rounded-full"
                                      style={{ backgroundColor: l.color }}
                                      title={l.name}
                                    />
                                  ))}
                                </div>
                              )}

                              {/* Title */}
                              <p className={cn(
                                "text-sm font-medium text-foreground leading-snug",
                                isCompleted && "line-through text-muted-foreground"
                              )}>
                                {t.title}
                              </p>

                              {/* Meta row */}
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {/* Column badge */}
                                <div className="flex items-center gap-1 rounded-md bg-muted/80 px-1.5 py-0.5">
                                  <div className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: col?.color }} />
                                  <span className="text-[10px] text-muted-foreground font-medium truncate max-w-[80px]">{col?.title}</span>
                                </div>

                                {/* Due time */}
                                {dueInfo && (() => {
                                  const DI = dueInfo.icon;
                                  return (
                                    <div className={cn('flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded-md font-medium', dueInfo.color)}>
                                      <DI className="h-3 w-3" />
                                      {t.due_date && new Date(t.due_date).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                                    </div>
                                  );
                                })()}

                                {/* Subtask progress */}
                                {sc && sc.total > 0 && (
                                  <div className={cn(
                                    'flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-md',
                                    sc.completed === sc.total ? 'text-green-600 bg-green-500/10' : 'text-muted-foreground bg-muted/80'
                                  )}>
                                    <ListTodo className="h-3 w-3" />
                                    {sc.completed}/{sc.total}
                                  </div>
                                )}

                                {/* Priority badge */}
                                {t.priority !== 'medium' && priorityData && (
                                  <Badge className={cn('text-[9px] text-white h-4 px-1.5', priorityData.color)}>
                                    {priorityData.label}
                                  </Badge>
                                )}
                              </div>

                              {/* Footer: Assignees */}
                              {(t.assignee || extraAssignees.length > 0) && (
                                <div className="flex items-center justify-end -space-x-1.5 pt-0.5">
                                  {t.assignee && (
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <Avatar className="h-5 w-5 ring-1 ring-background">
                                          <AvatarImage src={t.assignee.avatar_url || ''} />
                                          <AvatarFallback className="text-[7px] bg-primary/80 text-primary-foreground">
                                            {getInitials(t.assignee.display_name || t.assignee.name)}
                                          </AvatarFallback>
                                        </Avatar>
                                      </TooltipTrigger>
                                      <TooltipContent side="bottom" className="text-xs">
                                        {t.assignee.display_name || t.assignee.name}
                                      </TooltipContent>
                                    </Tooltip>
                                  )}
                                  {extraAssignees.slice(0, 2).map(ea => (
                                    <Tooltip key={ea.profile_id}>
                                      <TooltipTrigger asChild>
                                        <Avatar className="h-5 w-5 ring-1 ring-background">
                                          <AvatarImage src={ea.profile?.avatar_url || ''} />
                                          <AvatarFallback className="text-[7px] bg-muted text-muted-foreground">
                                            {getInitials(ea.profile?.display_name || ea.profile?.name || '?')}
                                          </AvatarFallback>
                                        </Avatar>
                                      </TooltipTrigger>
                                      <TooltipContent side="bottom" className="text-xs">
                                        {ea.profile?.display_name || ea.profile?.name}
                                      </TooltipContent>
                                    </Tooltip>
                                  ))}
                                  {extraAssignees.length > 2 && (
                                    <Avatar className="h-5 w-5 ring-1 ring-background">
                                      <AvatarFallback className="text-[7px] bg-muted text-muted-foreground">+{extraAssignees.length - 2}</AvatarFallback>
                                    </Avatar>
                                  )}
                                </div>
                              )}
                            </div>
                          </motion.div>
                        );
                      })}
                    </div>
                  </>
                );
              })()}
            </div>
          </motion.div>
        )}
        </AnimatePresence>
        {showBoard && !isMobile && boardView !== 'board' ? (
          <div className={cn('bvx-full relative z-[1] flex-1 overflow-hidden', lp.className.replace('kb-board', 'kb-alt'))} style={lp.style}><BoardAltView mode={boardView} boardName={board.name} tasks={filteredTasks as never} columns={columns as never} dark={isDarkBg} labelsOf={getTaskLabels as never} coOf={(id: string) => getTaskAssignees(id).map((a) => a.profile_id)}
            locked={warLocks}
            onDeleteMany={async (ids) => {
              if (!(await appConfirm({ title: `Excluir ${ids.length} card(s)?`, message: hasTrash ? 'Eles vão para a Lixeira do mural (em Arquivados) e podem ser restaurados por 30 dias.' : 'Esta ação não pode ser desfeita.', confirmText: 'Excluir', danger: true }))) return false;
              let fail = 0; for (const id of ids) { const { error } = await deleteTask(id); if (error) fail++; }
              await refetchTasks();
              if (fail) toast.error(`${fail} card(s) não puderam ser excluídos.`); else toast.success(hasTrash ? `${ids.length} card(s) enviados para a lixeira` : `${ids.length} card(s) excluídos`);
              return true;
            }}
            onMove={(t, colId) => { const full = tasks.find((x) => x.id === t.id); if (full) moveToColumn(full, colId); }}
            onComplete={(t) => { const full = tasks.find((x) => x.id === t.id); if (full) void handleQuickComplete(full); }}
            onUpdate={async (t, upd) => { if (warLocks.has(t.id)) { toast.error('Card controlado pela War Room.'); return; } const { error } = await updateTask(t.id, upd as never) as { error?: unknown }; if (error) toast.error('Não foi possível alterar o card.'); }}
            onOpen={(t) => { const full = tasks.find((x) => x.id === t.id); if (full) { setSelectedTask(full); setShowTaskDetail(true); } }} /></div>
        ) : null}
        {showBoard && (isMobile || boardView === 'board') && (
        <div className="flex-1 overflow-hidden">
          <div
            ref={boardScrollRef}
            className={cn(isMobile ? 'overflow-y-auto' : 'overflow-x-auto overflow-y-hidden h-full px-4 pt-3 pb-1 scrollbar-none')}
            onPointerDown={!isMobile ? handleBoardMouseDown : undefined}
            onPointerMove={!isMobile ? handleBoardMouseMove : undefined}
            onPointerUp={!isMobile ? handleBoardMouseUp : undefined}
            onPointerCancel={!isMobile ? handleBoardMouseUp : undefined}
            style={!isMobile ? { cursor: isDraggingBoard ? 'grabbing' : 'grab', userSelect: isDraggingBoard ? 'none' : undefined } : undefined}
          >
          <TooltipProvider delayDuration={200}>
          {isMobile ? (
            /* Mobile: Column selector panel */
            mobileSelectedColumn ? (
              <div className="p-3 space-y-3 overflow-y-auto" style={{ maxHeight: 'calc(100vh - 180px)' }}>
                <div className="flex items-center gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setMobileSelectedColumn(null)}>
                    <ArrowLeft className="h-4 w-4 mr-1" /> Colunas
                  </Button>
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: columns.find(c => c.id === mobileSelectedColumn)?.color }} />
                  <span className="font-semibold text-sm">{columns.find(c => c.id === mobileSelectedColumn)?.title}</span>
                  <Badge variant="secondary" className="text-xs">{tasksByColumn.get(mobileSelectedColumn)?.length || 0}</Badge>
                </div>
                <div className="space-y-2">
                  {(tasksByColumn.get(mobileSelectedColumn) || []).map((task) => {
                    const cover = getCoverDisplay(task.cover_image);
                    const isTaskCompleted = !!task.completed_at || conclusionColumnIds.includes(task.status);
                    const dueInfo = getDueDateInfo(task.due_date, isTaskCompleted);
                    const taskLabelsForCard = getTaskLabels(task.id);
                    return (
                      <div key={task.id} className={cn("bg-card rounded-lg border border-border p-3 relative", task.is_emergency && "emergency-card")}
                        onClick={() => { setSelectedTask(task); setShowTaskDetail(true); }}
                      >
                        {cover.type === 'color' && <div className={cn('h-2 rounded-t-lg -mx-3 -mt-3 mb-2', cover.value)} />}
                        {cover.type === 'image' && (
                          <div className="h-20 rounded-t-lg -mx-3 -mt-3 mb-2 overflow-hidden">
                            <SignedStorageImage url={cover.value} alt="" className="w-full h-full object-cover" />
                          </div>
                        )}
                        {taskLabelsForCard.length > 0 && (
                          <div className="flex flex-wrap gap-1 mb-1.5 cursor-pointer" onClick={(e) => { e.stopPropagation(); setExpandedLabels(!expandedLabels); }}>
                            {taskLabelsForCard.map(l => (
                              <span
                                key={l.id}
                                className={cn(
                                  'rounded-[4px] transition-all',
                                  expandedLabels
                                    ? 'inline-flex items-center h-5 px-2 text-[11px] font-bold text-white'
                                    : 'inline-block w-10 h-2'
                                )}
                                style={{ backgroundColor: l.color }}
                                title={l.name}
                              >
                                {expandedLabels && l.name}
                              </span>
                            ))}
                          </div>
                        )}
                        <h4 className="font-normal text-sm text-foreground mb-1.5">{task.title}</h4>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {dueInfo && (() => {
                            const DI = dueInfo.icon;
                            return (
                              <div className={cn('flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded font-medium', dueInfo.color)}>
                                <DI className="h-3 w-3" />
                                {task.due_date && new Date(task.due_date).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}
                                {task.due_date && (() => { const d = new Date(task.due_date); return d.getHours() !== 0 || d.getMinutes() !== 0 ? ` ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''; })()}
                              </div>
                            );
                          })()}
                          {subtaskCounts[task.id] && subtaskCounts[task.id].total > 0 && (
                            <div className={cn("flex items-center gap-0.5 text-[10px] px-1 py-0.5 rounded",
                              subtaskCounts[task.id].completed === subtaskCounts[task.id].total ? "bg-green-500/10 text-green-600" : "text-muted-foreground"
                            )}>
                              <CheckSquare className="h-3 w-3" />
                              <span>{subtaskCounts[task.id].completed}/{subtaskCounts[task.id].total}</span>
                            </div>
                          )}
                          <div className="flex-1" />
                          {task.assignee && (
                            <Avatar className="h-6 w-6 ring-1 ring-border">
                              <AvatarImage src={task.assignee.avatar_url || ''} />
                              <AvatarFallback className="text-[8px] bg-primary/80 text-primary-foreground">
                                {getInitials(task.assignee.display_name || task.assignee.name)}
                              </AvatarFallback>
                            </Avatar>
                          )}
                        </div>
                        {/* Quick actions */}
                        <div className={cn("absolute top-2 right-2", warLocks.has(task.id) && "hidden")}>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                              <Button variant="secondary" size="icon" className="h-6 w-6 rounded-full shadow-sm">
                                <Edit className="h-3 w-3" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); setSelectedTask(task); setShowTaskDetail(true); }}>
                                <Edit className="h-4 w-4 mr-2" /> Abrir
                              </DropdownMenuItem>
                                <DropdownMenuItem onClick={(e) => { e.stopPropagation(); duplicateTemplateAsCard(task, task.status); }}>
                                  <Copy className="h-4 w-4 mr-2" /> Duplicar Card
                                </DropdownMenuItem>
                              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); duplicateTemplateAsCard(task, task.status); }}>
                                <Copy className="h-4 w-4 mr-2" /> Duplicar Card
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); handleArchiveTask(task.id); }}>
                                <Archive className="h-4 w-4 mr-2" /> Arquivar
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); setAutomationTaskId(task.id); setShowAutomationRules(true); }}>
                                <Zap className="h-4 w-4 mr-2" /> Automações
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); handleMakeTemplate(task.id); }}>
                                <Copy className="h-4 w-4 mr-2" /> Tornar Template
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={(e) => {
                                e.stopPropagation();
                                setShowDuplication(task);
                                setDupTargetColumn(columns[0]?.id || '');
                                setDupFrequency('daily');
                              }}>
                                <Repeat className="h-4 w-4 mr-2" /> Auto-duplicar
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); handleToggleEmergency(task.id, task.is_emergency); }}>
                                <Siren className="h-4 w-4 mr-2" /> {task.is_emergency ? 'Desativar Emergente' : 'Ativar Modo Emergente'}
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              {columns.filter(c => c.id !== mobileSelectedColumn).map(c => (
                                <DropdownMenuItem key={c.id} onClick={async (e) => {
                                  e.stopPropagation();
                                  await moveTask(task.id, c.id, 0);
                                  toast.success(`Movido para ${c.title}`);
                                }}>
                                  <div className="w-2 h-2 rounded-full mr-2" style={{ backgroundColor: c.color }} />
                                  {c.title}
                                </DropdownMenuItem>
                              ))}
                              <DropdownMenuSeparator />
                              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); handleDeleteTask(task.id); }} className="text-destructive">
                                <Trash2 className="h-4 w-4 mr-2" /> Excluir
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </div>
                    );
                  })}
                  {/* Mobile template cards */}
                  {templateTasks.filter(t => t.status === mobileSelectedColumn).map(template => (
                    <div key={template.id} className="bg-card/60 rounded-lg border border-dashed border-primary/30 p-3 relative">
                      <Badge className="bg-primary/10 text-primary border-primary/20 text-[9px] h-4 mb-1">
                        <Copy className="h-2.5 w-2.5 mr-0.5" /> Template
                      </Badge>
                      <h4 className="font-normal text-sm text-foreground">{template.title}</h4>
                      <div className="flex gap-1 mt-2">
                        {columns.map(c => (
                          <Button key={c.id} size="sm" variant="outline" className="h-6 text-[10px] px-2" onClick={() => duplicateTemplateAsCard(template, c.id)}>
                            <div className="w-1.5 h-1.5 rounded-full mr-1" style={{ backgroundColor: c.color }} />
                            {c.title}
                          </Button>
                        ))}
                      </div>
                    </div>
                  ))}
                  <div className="flex items-center gap-1 mt-1">
                    <Button variant="ghost" size="sm" className="flex-1 text-xs gap-1" onClick={() => openCreateTask(mobileSelectedColumn)}>
                      <Plus className="h-3 w-3" /> Adicionar Tarefa
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground" onClick={() => openCreateTemplate(mobileSelectedColumn)}>
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              /* Mobile: Column list panel */
              <div className="p-3 space-y-2 relative">
                {/* Search results overlay - above columns */}
                {showSearch && searchQuery.trim() && (() => {
                  const q = searchQuery.toLowerCase().trim();
                  const allSearchTasks = [...tasks, ...archivedTasks].filter(t =>
                    t.title.toLowerCase().includes(q) || t.description?.toLowerCase().includes(q) || `#${t.task_number}`.includes(q) || fieldHay(t.id).includes(q)
                  );
                  return (
                    <div className="absolute left-3 right-3 top-0 z-50 rounded-lg border border-border bg-card shadow-lg overflow-hidden max-h-72 overflow-y-auto">
                      {allSearchTasks.length === 0 ? (
                        <div className="p-4 text-center text-sm text-muted-foreground">Nenhum card encontrado</div>
                      ) : (
                        allSearchTasks.slice(0, 10).map(t => {
                          const col = columns.find(c => c.id === t.status);
                          return (
                            <button
                              key={t.id}
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setSelectedTask(t); setShowTaskDetail(true); setShowSearch(false); setSearchQuery('');
                              }}
                              className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-muted/50 transition-colors border-b border-border last:border-b-0"
                            >
                              <div className="w-2.5 h-2.5 rounded-full flex-shrink-0 mt-1" style={{ backgroundColor: col?.color || 'hsl(var(--muted-foreground))' }} />
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-foreground truncate">#{t.task_number} {t.title}</p>
                                <p className="text-xs text-muted-foreground truncate">{col?.title || 'Sem coluna'}{t.is_archived ? ' • Arquivado' : ''}{(() => { if (!extras || t.title.toLowerCase().includes(q)) return null; const f = extras.fields.find((ff) => fieldText(ff, extras.valueOf(t.id, ff.id)).toLowerCase().includes(q)); return f ? ` • ${f.name}: ${fieldText(f, extras.valueOf(t.id, f.id))}` : null; })()}</p>
                              </div>
                              <Badge className={cn('text-[9px] text-white flex-shrink-0 mt-0.5', PRIORITIES.find(p => p.id === t.priority)?.color)}>
                                {PRIORITIES.find(p => p.id === t.priority)?.label}
                              </Badge>
                            </button>
                          );
                        })
                      )}
                    </div>
                  );
                })()}
                {columns.map(col => {
                  const colTasks = tasksByColumn.get(col.id) || [];
                  return (
                    <button
                      key={col.id}
                      onClick={() => setMobileSelectedColumn(col.id)}
                      className="w-full flex items-center gap-3 p-3 rounded-xl border border-border bg-card hover:bg-muted transition-colors text-left"
                    >
                      <div className="w-4 h-4 rounded-full flex-shrink-0" style={{ backgroundColor: col.color }} />
                      <div className="flex-1 min-w-0">
                        <h4 className="font-semibold text-sm text-foreground">{col.title}</h4>
                        <p className="text-xs text-muted-foreground">{colTasks.length} tarefa(s)</p>
                      </div>
                      {col.is_conclusion && (
                        <Badge variant="outline" className="text-[9px] border-green-500 text-green-600">✓</Badge>
                      )}
                    </button>
                  );
                })}
                <Button variant="outline" className="w-full gap-2 mt-2" onClick={() => setShowAddColumn(true)}>
                  <PlusCircle className="h-4 w-4" /> Nova Coluna
                </Button>
              </div>
            )
          ) : (
            /* Desktop: horizontal scroll */
            <div className={cn('inline-flex gap-4 h-full items-start', lp.className)} style={lp.style}>
            {columns.map((column) => {
              const colTasks = tasksByColumn.get(column.id) || [];
              const colLate = column.is_conclusion ? 0 : colTasks.reduce((n, t) => n + (!t.completed_at && t.due_date && new Date(t.due_date).setHours(23, 59, 59, 999) < Date.now() ? 1 : 0), 0);
              return (
                <div
                  key={column.id}
                  data-kb-col={column.id}
                  style={{ '--c': column.color || '#64748b' } as React.CSSProperties}
                  className={cn(
                    'kb-col flex flex-col overflow-hidden',
                    isMobile ? 'w-full' : 'w-[284px] flex-shrink-0 max-h-full',
                  )}
                  onDragOver={(e) => handleDragOver(e, column.id)}
                  onDragLeave={handleDragLeave}
                  onDrop={(e) => handleDrop(e, column.id)}
                >
                  <div className="kb-head">
                    <span className="kb-dot" />
                    {editingColumnId === column.id ? (
                      <div className="flex items-center gap-1 flex-1">
                        <Input
                          value={editColumnTitle}
                          onChange={(e) => setEditColumnTitle(e.target.value)}
                          className="h-6 text-sm py-0 px-1"
                          autoFocus
                          onKeyDown={(e) => { if (e.key === 'Enter') handleRenameColumn(column.id); if (e.key === 'Escape') setEditingColumnId(null); }}
                        />
                        <Button variant="ghost" size="icon" className="h-5 w-5" onClick={() => handleRenameColumn(column.id)}>
                          <CheckSquare className="h-3 w-3" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-5 w-5" onClick={() => setEditingColumnId(null)}>
                          <X className="h-3 w-3" />
                        </Button>
                      </div>
                    ) : (
                      <h3
                        className={cn("kb-title", isAdminOrOwner && "cursor-pointer")}
                        onDoubleClick={() => { if (isAdminOrOwner) { setEditingColumnId(column.id); setEditColumnTitle(column.title); } }}
                        title={isAdminOrOwner ? "Clique duplo para renomear" : column.title}
                      >
                        <span className="truncate">{column.title}</span>
                        <span className="kb-count">{colTasks.length}</span>
                        {colLate > 0 && <span className="kb-sub kb-late" title={`${colLate} card${colLate > 1 ? 's' : ''} atrasado${colLate > 1 ? 's' : ''} nesta coluna`}><AlertTriangle className="h-3 w-3 mr-0.5" />{colLate}</span>}
                      </h3>
                    )}
                    {column.is_conclusion && (
                      <span className="kb-tag kb-tag-done" title="Coluna de conclusão"><Check className="h-3 w-3" /></span>
                    )}
                    {(column as any).is_template_column && (
                      <span className="kb-tag kb-tag-tpl">Modelo</span>
                    )}
                    {!(column as any).is_template_column && (
                      <button type="button" className="kb-iconbtn" title="Adicionar card" onClick={() => openCreateTask(column.id)}><Plus className="h-3.5 w-3.5" /></button>
                    )}
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button type="button" className="kb-iconbtn" title="Opções da coluna"><MoreHorizontal className="h-3.5 w-3.5" /></button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => openCreateTask(column.id)}>
                          <Plus className="h-4 w-4 mr-2" /> Adicionar Tarefa
                        </DropdownMenuItem>
                        {(column as any).is_template_column && (
                          <DropdownMenuItem onClick={() => setDupAllColumn(column)}>
                            <Copy className="h-4 w-4 mr-2" /> Duplicar todos os cards
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem onClick={() => { setEditingColumnId(column.id); setEditColumnTitle(column.title); }}>
                          <Pencil className="h-4 w-4 mr-2" /> Renomear Coluna
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => openAutomation(column)}>
                          <Zap className="h-4 w-4 mr-2" /> Automações
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleArchiveColumn(column.id)}>
                          <Archive className="h-4 w-4 mr-2" /> Arquivar Todos os Cards
                        </DropdownMenuItem>
                        {columns.indexOf(column) > 0 && (
                          <DropdownMenuItem onClick={() => handleMoveColumn(column.id, 'left')}>
                            <ArrowLeft className="h-4 w-4 mr-2" /> Mover para Esquerda
                          </DropdownMenuItem>
                        )}
                        {columns.indexOf(column) < columns.length - 1 && (
                          <DropdownMenuItem onClick={() => handleMoveColumn(column.id, 'right')}>
                            <MoveRight className="h-4 w-4 mr-2" /> Mover para Direita
                          </DropdownMenuItem>
                        )}
                        {isAdminOrOwner && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => handleDeleteColumn(column.id)} className="text-destructive">
                              <Trash2 className="h-4 w-4 mr-2" /> Excluir Coluna
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>

                  <div className="kb-list min-h-[110px] flex-1 overflow-y-auto task-col-scroll">
                    {colTasks.map((task, index) => {
                      const cover = getCoverDisplay(task.cover_image);
                      const isTaskCompleted = !!task.completed_at || conclusionColumnIds.includes(task.status);
                      const dueInfo = getDueDateInfo(task.due_date, isTaskCompleted);
                      const taskLabelsForCard = getTaskLabels(task.id);
                      return (
                        <div
                          key={task.id}
                          data-task-id={task.id}
                          draggable={!warLocks.has(task.id)}
                          onDragStart={(e) => handleDragStart(e, task)}
                          onDragEnd={handleDragEnd}
                          onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); handleDragOver(e, column.id, index); }}
                          onDrop={(e) => { e.stopPropagation(); handleDrop(e, column.id, dropIndex(e, index)); }}
                          onClick={() => { setSelectedTask(task); setShowTaskDetail(true); }}
                          className={cn(
                            'kb-card group/card',
                            cover.type !== 'none' && 'kb-has-cover',
                            isTaskCompleted && 'kb-done',
                            task.is_emergency && 'emergency-card'
                          )}
                        >
                          {/* Cover on top of the card (Trello style): colour band or image */}
                          {cover.type === 'color' && <div aria-hidden className={cn('kb-cover-c', cover.value)} />}
                          {cover.type === 'image' && (
                            <div aria-hidden className="kb-cover-i">
                              <SignedStorageImage url={cover.value} alt="" className="w-full h-full object-cover" />
                            </div>
                          )}

                          <div className="kb-body">
                            {/* Meta: number + due date */}
                            <div className="kb-meta">
                              <span className="kb-num">#{task.task_number}</span>
                              {dueInfo && (
                                <span className={cn('kb-due', dueInfo.color)} data-st={dueInfo.st}>
                                  <dueInfo.icon className="h-3 w-3" />
                                  {dueInfo.label}
                                </span>
                              )}
                            </div>

                            {/* Labels */}
                            {taskLabelsForCard.length > 0 && (
                              <div className="flex flex-wrap gap-1 mb-1.5 cursor-pointer" onClick={(e) => { e.stopPropagation(); setExpandedLabels(!expandedLabels); }}>
                                {taskLabelsForCard.map(l => (
                                  <span
                                    key={l.id}
                                    className={cn(
                                      'rounded-[4px]',
                                      expandedLabels
                                        ? 'inline-flex items-center h-5 px-2 text-[11px] font-bold text-white'
                                        : 'inline-block w-9 h-[6px]'
                                    )}
                                    style={{ backgroundColor: l.color }}
                                    title={l.name}
                                  >
                                    {expandedLabels && l.name}
                                  </span>
                                ))}
                              </div>
                            )}

                            {/* Title with completion button */}
                            <div className="kb-titlerow">
                              {isTaskCompleted ? (
                                <span className="kb-check kb-check-on" title="Concluída"><Check className="h-3 w-3" /></span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => { e.stopPropagation(); handleQuickComplete(task); }}
                                  className="kb-check"
                                  title="Marcar como concluída"
                                ><Check className="h-3 w-3" /></button>
                              )}
                              <h4 className="kb-ttl">{task.title}</h4>
                            </div>

                            {/* Footer: indicators + people */}
                            <div className="kb-foot">
                              {(() => { const sc = subtaskCounts[task.id]; return sc && sc.total > 0 ? (
                                <span className={cn('kb-chip', sc.completed === sc.total && 'kb-chip-ok')} title="Checklist">
                                  <CheckCircle2 className="h-3 w-3" /> {sc.completed}/{sc.total}
                                </span>
                              ) : null; })()}
                              {!isTaskCompleted && openBlocker(task.id) ? (
                                <span className="kb-chip kb-chip-warn" title={`Bloqueado: espera o card #${openBlocker(task.id)?.task_number}`}><LockIcon className="h-3 w-3" /></span>
                              ) : null}
                              {extras?.approvals.has(task.id) ? (
                                <span className="kb-chip kb-chip-warn" title="Aguardando aprovação">Aprovação</span>
                              ) : null}
                              {extras?.fields.filter((f) => f.show_on_card).map((f) => ({ f, v: fieldText(f, extras.valueOf(task.id, f.id)) })).filter((x) => x.v).slice(0, 1).map(({ f, v }) => <span key={f.id} className="kb-chip !shrink min-w-0 max-w-[130px]" title={`${f.name}: ${v}`}><span className="truncate">{v}</span></span>)}
                              <div className="flex-1" />
                              {/* Additional Assignees */}
                              {(() => {
                                const extraAssignees = getTaskAssignees(task.id);
                                if (extraAssignees.length === 0) return null;
                                return (
                                  <div className="flex -space-x-1.5">
                                    {extraAssignees.slice(0, 2).map(a => (
                                      <Avatar key={a.id} className="h-6 w-6 kb-av" title={a.profile?.display_name || a.profile?.name || ''}>
                                        <AvatarImage src={a.profile?.avatar_url || ''} />
                                        <AvatarFallback className="text-[8px] bg-primary/80 text-primary-foreground">
                                          {getInitials(a.profile?.display_name || a.profile?.name || 'U')}
                                        </AvatarFallback>
                                      </Avatar>
                                    ))}
                                    {extraAssignees.length > 2 && (
                                      <Avatar className="h-6 w-6 kb-av">
                                        <AvatarFallback className="text-[8px] bg-muted text-muted-foreground">+{extraAssignees.length - 2}</AvatarFallback>
                                      </Avatar>
                                    )}
                                  </div>
                                );
                              })()}
                              {task.assignee && (
                                <Avatar className="h-6 w-6 kb-av" title={task.assignee.display_name || task.assignee.name}>
                                  <AvatarImage src={task.assignee.avatar_url || ''} />
                                  <AvatarFallback className="text-[8px] bg-primary/80 text-primary-foreground">
                                    {getInitials(task.assignee.display_name || task.assignee.name)}
                                  </AvatarFallback>
                                </Avatar>
                              )}
                            </div>
                          </div>

                          {/* Quick action on hover */}
                          <div className={cn("kb-more", warLocks.has(task.id) && "hidden")}>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                                <button type="button" className="kb-iconbtn kb-iconbtn-card" title="Ações do card">
                                  <MoreHorizontal className="h-3.5 w-3.5" />
                                </button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                                <DropdownMenuItem onClick={(e) => { e.stopPropagation(); setSelectedTask(task); setShowTaskDetail(true); }}>
                                  <Edit className="h-4 w-4 mr-2" /> Abrir
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={(e) => { e.stopPropagation(); duplicateTemplateAsCard(task, task.status); }}>
                                  <Copy className="h-4 w-4 mr-2" /> Duplicar Card
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={(e) => { e.stopPropagation(); setShowLabelPicker(task.id); }}>
                                  <Tag className="h-4 w-4 mr-2" /> Etiquetas
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={(e) => {
                                  e.stopPropagation();
                                  setShowDuplication(task);
                                  setDupTargetColumn(columns[0]?.id || '');
                                  setDupFrequency('daily');
                                }}>
                                <Repeat className="h-4 w-4 mr-2" /> Auto-duplicar
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={(e) => { e.stopPropagation(); handleArchiveTask(task.id); }}>
                                  <Archive className="h-4 w-4 mr-2" /> Arquivar
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={(e) => { e.stopPropagation(); setAutomationTaskId(task.id); setShowAutomationRules(true); }}>
                                  <Zap className="h-4 w-4 mr-2" /> Automações
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={(e) => { e.stopPropagation(); handleMakeTemplate(task.id); }}>
                                  <Copy className="h-4 w-4 mr-2" /> Tornar Template
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={(e) => { e.stopPropagation(); handleToggleEmergency(task.id, task.is_emergency); }}>
                                  <Siren className="h-4 w-4 mr-2" /> {task.is_emergency ? 'Desativar Emergente' : 'Ativar Modo Emergente'}
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem className="text-xs font-medium text-muted-foreground" disabled>
                                  Mover para:
                                </DropdownMenuItem>
                                {columns.filter(c => c.id !== column.id).map(c => (
                                  <DropdownMenuItem key={c.id} onClick={async (e) => {
                                    e.stopPropagation();
                                    await moveTask(task.id, c.id, 0);
                                    const autoUpdates: Record<string, any> = {};
                                    if (c.auto_assign_to) autoUpdates.assigned_to = c.auto_assign_to;
                                    if (c.auto_cover) autoUpdates.cover_image = c.auto_cover;
                                    if ((c as any).is_template_column) autoUpdates.is_template = true;
                                    if (c.is_conclusion) {
                                      autoUpdates.completed_at = new Date().toISOString();
                                      if (task.due_date) {
                                        const due = new Date(task.due_date);
                                        const now = new Date();
                                        due.setHours(0, 0, 0, 0);
                                        now.setHours(0, 0, 0, 0);
                                        const diffDays = Math.ceil((now.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));
                                        autoUpdates.completed_late = diffDays > 0;
                                        autoUpdates.delay_days = diffDays > 0 ? diffDays : 0;
                                      } else {
                                        autoUpdates.completed_late = false;
                                        autoUpdates.delay_days = 0;
                                      }
                                    }
                                    if (Object.keys(autoUpdates).length > 0) {
                                      await updateTask(task.id, autoUpdates);
                                      if (c.is_conclusion) {
                                        toast.info(autoUpdates.completed_late ? `Concluída com ${autoUpdates.delay_days} dia(s) de atraso` : 'Concluída no prazo!');
                                      } else {
                                        toast.info('Automações aplicadas');
                                      }
                                    }
                                  }}>
                                    <div className="w-2 h-2 rounded-full mr-2" style={{ backgroundColor: c.color }} />
                                    {c.title}
                                  </DropdownMenuItem>
                                ))}
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={(e) => { e.stopPropagation(); handleDeleteTask(task.id); }} className="text-destructive">
                                  <Trash2 className="h-4 w-4 mr-2" /> Excluir
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </div>
                      );
                    })}
                    {colTasks.length === 0 && !(column as any).is_template_column && (
                      <div className="kb-empty">Solte um card aqui</div>
                    )}
                  {/* Template cards */}
                  {(() => {
                    const colTemplates = templateTasks.filter(t => t.status === column.id);
                    if (colTemplates.length === 0) return null;
                    return (
                      <>
                        <p className="kb-sep">Templates</p>
                        {colTemplates.map(template => (
                          <div
                            key={template.id}
                            draggable
                            onDragStart={(e) => handleDragStart(e, template)}
                            onDragEnd={handleDragEnd}
                            data-task-id={template.id}
                            className="kb-tpl group/tpl"
                            onClick={() => { setSelectedTask(template); setShowTaskDetail(true); }}
                          >
                            <div className="px-2.5 py-2">
                              <h4 className="font-normal text-sm text-foreground leading-snug">{template.title}</h4>
                              <div className="flex items-center gap-1 mt-1">
                                <span className="flex items-center gap-1 text-blue-400 text-[9px] font-medium"><ListTodo className="h-3 w-3" />Este cartão é um template.</span>
                              </div>
                            </div>
                            <div className="absolute top-1 right-1 opacity-0 group-hover/tpl:opacity-100 transition-opacity">
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                                  <Button variant="secondary" size="icon" className="h-6 w-6 rounded-full shadow-sm">
                                    <MoreVertical className="h-3 w-3" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                                  <DropdownMenuItem className="text-xs font-medium text-muted-foreground" disabled>
                                    Duplicar como card em:
                                  </DropdownMenuItem>
                                  {columns.map(c => (
                                    <DropdownMenuItem key={c.id} onClick={(e) => { e.stopPropagation(); duplicateTemplateAsCard(template, c.id); }}>
                                      <div className="w-2 h-2 rounded-full mr-2" style={{ backgroundColor: c.color }} />
                                      {c.title}
                                    </DropdownMenuItem>
                                  ))}
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem onClick={(e) => { e.stopPropagation(); setSelectedTask(template as any); setShowTaskDetail(true); }}>
                                    <Edit className="h-4 w-4 mr-2" /> Abrir Template
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={(e) => {
                                    e.stopPropagation();
                                    setShowDuplication(template);
                                    setDupTargetColumn(columns[0]?.id || '');
                                    setDupFrequency('daily');
                                  }}>
                                    <Repeat className="h-4 w-4 mr-2" /> Auto-duplicar
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={(e) => { e.stopPropagation(); handleDeleteTask(template.id, true); }} className="text-destructive">
                                    <Trash2 className="h-4 w-4 mr-2" /> Excluir Template
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </div>
                        ))}
                      </>
                    );
                  })()}
                  </div>
                  {/* Footer: add card / template */}
                  <div className="kb-colfoot">
                    {(column as any).is_template_column ? (
                      <>
                        <button type="button" className="kb-addbtn" onClick={() => openCreateTemplate(column.id)}>
                          <Plus className="h-3.5 w-3.5 shrink-0" /> Adicionar template
                        </button>
                        {templateTasks.some(t => t.status === column.id) && (
                          <button type="button" className="kb-addbtn kb-addbtn-ic" title="Duplicar todos os cards" aria-label="Duplicar todos os cards" onClick={() => setDupAllColumn(column)}>
                            <CopyPlus className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </>
                    ) : (
                      <>
                        <button type="button" className="kb-addbtn" onClick={() => openCreateTask(column.id)}>
                          <Plus className="h-3.5 w-3.5 shrink-0" /> Adicionar card
                        </button>
                        <button type="button" className="kb-addbtn kb-addbtn-ic" title="Criar template" onClick={() => openCreateTemplate(column.id)}>
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
            {/* Add column button */}
            <div className={cn('flex-shrink-0', isMobile ? 'w-full' : 'w-[280px]')}>
              {showAddColumn ? (
                <div className="bg-background/60 backdrop-blur-sm rounded-xl p-3 space-y-2">
                  <Input value={newColumnTitle} onChange={(e) => setNewColumnTitle(e.target.value)} placeholder="Nome da coluna" autoFocus />
                  <div className="flex items-center gap-2">
                    <input type="color" value={newColumnColor} onChange={(e) => setNewColumnColor(e.target.value)} className="w-8 h-8 rounded cursor-pointer" />
                    <Button size="sm" onClick={handleAddColumn} className="flex-1">Criar</Button>
                    <Button size="sm" variant="ghost" onClick={() => setShowAddColumn(false)}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ) : (
                <Button variant="outline" className="w-full gap-2 bg-background/40" onClick={() => setShowAddColumn(true)}>
                  <PlusCircle className="h-4 w-4" /> Nova Coluna
                </Button>
              )}
            </div>
          </div>
          )}
          </TooltipProvider>
        </div>
        </div>
        )}
      </div>

      {/* Bottom bar: Planner / Board / Switch board, same look as the header pills and the mobile app tab bar */}
      {!isMobile && (
        <div className={showBoard && boardView !== 'board' ? 'pointer-events-none absolute inset-x-0 bottom-3 z-20 flex items-center justify-center' : 'relative z-10 flex items-center justify-center pb-3 pt-1'}>
          <div className="ewvon-segbar pointer-events-auto" role="toolbar" aria-label="Visualização do mural">
            <button type="button" onClick={togglePlanner} className="ewvon-segbar-item" data-on={showPlanner ? 'true' : undefined} aria-pressed={showPlanner}>
              <CalendarRange className="h-4 w-4" strokeWidth={1.9} />Planejador
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" className="ewvon-segbar-item" data-on={showBoard ? 'true' : undefined} aria-pressed={showBoard} title="Escolher como ver o mural">
                  {(() => { const Ic = boardView === 'list' ? ListIcon : boardView === 'calendar' ? CalDaysIcon : boardView === 'timeline' ? GanttChart : boardView === 'workload' ? Users2 : boardView === 'insights' ? BarChart3 : Columns3; return <Ic className="h-4 w-4" strokeWidth={1.9} />; })()}
                  {({ board: 'Quadro', list: 'Lista', calendar: 'Calendário', timeline: 'Linha do tempo', workload: 'Carga de trabalho', insights: 'Relatórios' } as Record<string, string>)[boardView]}<ChevronUp className="h-3.5 w-3.5 opacity-60" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="center" className="w-56">
                {([['board', 'Quadro', 'Colunas com os cards', Columns3], ['list', 'Lista', 'Tabela com status, prazo e campos', ListIcon], ['calendar', 'Calendário', 'Cards no dia do prazo', CalDaysIcon], ['timeline', 'Linha do tempo', 'Barras de início a prazo e dependências', GanttChart], ['workload', 'Carga de trabalho', 'Cards de cada pessoa por semana', Users2], ['insights', 'Relatórios', 'Gráficos e PDF do mural', BarChart3]] as const).map(([v, label, hint, Ic]) => (
                  <DropdownMenuItem key={v} onClick={() => { setBoardView(v); if (!showBoard) toggleBoard(); }} className="flex items-center gap-3 p-2">
                    <Ic className="h-4 w-4 shrink-0" />
                    <span className="flex min-w-0 flex-1 flex-col"><span className="text-sm font-medium">{label}</span><span className="text-xs text-muted-foreground">{hint}</span></span>
                    {boardView === v ? <Check className="h-4 w-4 text-primary" /> : null}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setShowKeys(true)} className="flex items-center gap-3 p-2 text-sm text-muted-foreground"><span className="w-4 text-center font-semibold">?</span>Atalhos do teclado</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <span className="ewvon-segbar-sep" aria-hidden="true" />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" className="ewvon-segbar-item">
                  <ArrowLeftRight className="h-4 w-4" strokeWidth={1.9} />Mudar de quadro<ChevronUp className="h-3.5 w-3.5 opacity-60" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-64">
                {boards.filter(b => b.id !== board.id).map(b => (
                  <DropdownMenuItem key={b.id} onClick={() => onSelectBoard(b.id)} className="flex items-center gap-3 p-2">
                    <div className={cn("w-12 h-8 rounded flex-shrink-0 overflow-hidden border border-border", !isBgImage(effectiveBoardBg(b)) && getBoardBg(effectiveBoardBg(b)))}>
                      {isBgImage(effectiveBoardBg(b)) ? <img src={effectiveBoardBg(b)} alt="" loading="lazy" className="h-full w-full object-cover" /> : null}
                    </div>
                    <span className="text-sm font-medium truncate">{b.name}</span>
                  </DropdownMenuItem>
                ))}
                {boards.filter(b => b.id !== board.id).length === 0 && (
                  <div className="p-3 text-sm text-muted-foreground text-center">Nenhum outro quadro</div>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      )}

      {/* Create/Edit Task Dialog */}
      <Dialog open={showCreateTask} onOpenChange={(o) => { if (!o) { setShowCreateTask(false); setEditingTask(null); resetForm(); } }}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
           <DialogTitle>
              {isCreatingTemplate ? 'Novo Template' : editingTask?.is_template ? `Editar Template #${editingTask.task_number}` : editingTask ? `Editar Tarefa #${editingTask.task_number}` : 'Nova Tarefa'}
            </DialogTitle>
            {isCreatingTemplate && (
              <DialogDescription className="text-xs">
                Templates não possuem responsável nem data de entrega. Duplique-os como cards normais.
              </DialogDescription>
            )}
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Título *</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Título da tarefa" />
            </div>
            <div className="space-y-2">
              <Label>Descrição</Label>
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Adicione uma descrição mais detalhada..." rows={6} className="min-h-[140px] text-sm" />

            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Prioridade</Label>
                <Select value={priority} onValueChange={setPriority}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {PRIORITIES.map(p => (
                      <SelectItem key={p.id} value={p.id}>
                        <div className="flex items-center gap-2">
                          <div className={cn('w-2 h-2 rounded-full', p.color)} />
                          {p.label}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {!isCreatingTemplate && !editingTask?.is_template && (
              <div className="space-y-2">
                <Label>Responsável</Label>
                <Select value={assignedTo} onValueChange={setAssignedTo}>
                  <SelectTrigger><SelectValue placeholder="Selecionar" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Nenhum</SelectItem>
                    {members.map(m => (
                      <SelectItem key={m.profile_id} value={m.profile_id}>
                        {m.profile?.display_name || m.profile?.name || 'Membro'}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              )}
            </div>
            {!isCreatingTemplate && !editingTask?.is_template && (
            <>
            <div className="space-y-2">
              <Label>Responsáveis adicionais</Label>
              <ScrollArea className="border border-border rounded-lg max-h-[120px]">
                <div className="p-1">
                  {members.filter(m => m.profile_id !== assignedTo).map(m => (
                    <label key={m.profile_id} className="flex items-center gap-2 px-3 py-1.5 cursor-pointer hover:bg-muted/50 border-b border-border last:border-0">
                      <Checkbox
                        checked={additionalAssignees.includes(m.profile_id)}
                        onCheckedChange={(checked) => {
                          setAdditionalAssignees(prev => checked ? [...prev, m.profile_id] : prev.filter(id => id !== m.profile_id));
                        }}
                      />
                      <Avatar className="h-5 w-5">
                        <AvatarImage src={m.profile?.avatar_url || ''} />
                        <AvatarFallback className="text-[8px] bg-primary text-primary-foreground">{getInitials(m.profile?.display_name || m.profile?.name || 'U')}</AvatarFallback>
                      </Avatar>
                      <span className="text-xs truncate">{m.profile?.display_name || m.profile?.name}</span>
                    </label>
                  ))}
                </div>
              </ScrollArea>
              <p className="text-[10px] text-muted-foreground">Selecione colaboradores adicionais para acompanhar esta tarefa</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Data de Entrega</Label>
                <Input type="date" value={dueDate.split('T')[0] || dueDate} onChange={(e) => {
                  const time = dueDate.includes('T') ? dueDate.split('T')[1] : '';
                  setDueDate(time ? `${e.target.value}T${time}` : e.target.value);
                }} />
              </div>
              <div className="space-y-2">
                <Label>Hora de Entrega</Label>
                <Input type="time" value={dueDate.includes('T') ? dueDate.split('T')[1] : ''} onChange={(e) => {
                  const date = dueDate.split('T')[0] || dueDate;
                  setDueDate(date ? `${date}T${e.target.value}` : '');
                }} />
              </div>
            </div>
            </>
            )}
            <div className="space-y-2">
              <Label>Capa do Card</Label>
              <div className="flex flex-wrap gap-2">
                {CARD_COVERS.map(c => (
                  <button
                    key={c.id}
                    onClick={() => { setCoverImage(c.id); setCoverImageUrl(''); }}
                    className={cn(
                      'w-10 h-6 rounded border-2 transition-all',
                      c.id === 'none' ? 'bg-muted border-dashed' : c.color,
                      coverImage === c.id ? 'border-primary ring-2 ring-primary/30' : 'border-transparent'
                    )}
                    title={c.name}
                  />
                ))}
                <button
                  onClick={() => coverInputRef.current?.click()}
                  className={cn(
                    'w-10 h-6 rounded border-2 border-dashed flex items-center justify-center transition-all',
                    coverImage === 'custom' ? 'border-primary ring-2 ring-primary/30' : 'border-border hover:border-primary/50'
                  )}
                  title="Enviar imagem"
                >
                  <Upload className="h-3 w-3 text-muted-foreground" />
                </button>
              </div>
              <input
                ref={coverInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleCoverUpload}
              />
              {coverImage === 'custom' && coverImageUrl && (
                <div className="mt-2 rounded-lg overflow-hidden h-20">
                  <img src={coverImageUrl} alt="Capa preview" className="w-full h-full object-cover" />
                </div>
              )}
              {fileUploading && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Loader2 className="h-3 w-3 animate-spin" /> Enviando imagem...
                </div>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setShowCreateTask(false); resetForm(); setEditingTask(null); }}>Cancelar</Button>
            <Button onClick={handleSaveTask} disabled={creating || fileUploading}>
              {creating && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              {editingTask ? 'Salvar' : 'Criar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Task Detail Dialog */}
      <TaskDetailDialog
        task={selectedTask}
        open={showTaskDetail}
        onOpenChange={(o) => { setShowTaskDetail(o); if (!o) setSelectedTask(null); }}
        onUpdateTask={async (id, updates) => { await updateTask(id, updates); }}
        taskLabels={selectedTask ? getTaskLabels(selectedTask.id) : []}
        allLabels={labels}
        onToggleLabel={handleToggleLabel}
        onCreateLabel={createLabel}
        onDeleteLabel={deleteLabel}
        boardId={board.id}
        onOpenAutomation={(id) => { setShowTaskDetail(false); setAutomationTaskId(id); setShowAutomationRules(true); }}
        columns={columns.map(c => ({ id: c.id, title: c.title, color: c.color, is_conclusion: c.is_conclusion, is_template_column: !!(c as { is_template_column?: boolean }).is_template_column }))}
        onDuplicateTemplate={duplicateTemplateAsCard}
        onMakeTemplate={handleMakeTemplate}
        boardMembers={members}
        getTaskAssignees={getTaskAssignees}
        onSetTaskAssignees={setTaskAssigneesDb}
        allUsers={cardUsers}
        glass={look.glassCard}
        onMoveColumn={(colId) => { if (selectedTask && selectedTask.status !== colId) { moveToColumn(selectedTask, colId); setSelectedTask({ ...selectedTask, status: colId }); } }}
      />
      <BoardLookDialog open={showLook} onOpenChange={setShowLook} look={look} onChange={setLook} />

      {/* Label Picker Dialog */}
      <Dialog open={!!showLabelPicker} onOpenChange={(o) => { if (!o) setShowLabelPicker(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Tag className="h-5 w-5 text-primary" /> Etiquetas
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2 py-2">
            {labels.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-3">Nenhuma etiqueta criada. Use o botão de etiquetas no cabeçalho para criar.</p>
            ) : (
              labels.map(l => {
                const isAssigned = showLabelPicker ? getTaskLabels(showLabelPicker).some(tl => tl.id === l.id) : false;
                return (
                  <button
                    key={l.id}
                    onClick={() => showLabelPicker && handleToggleLabel(showLabelPicker, l.id)}
                    className={cn(
                      'w-full flex items-center gap-3 p-2 rounded-lg border-2 transition-all text-left',
                      isAssigned ? 'border-primary bg-primary/5' : 'border-transparent hover:bg-muted'
                    )}
                  >
                    <div className="w-8 h-5 rounded" style={{ backgroundColor: l.color }} />
                    <span className="text-sm font-medium flex-1">{l.name}</span>
                    {isAssigned && <div className="w-2 h-2 rounded-full bg-primary" />}
                  </button>
                );
              })
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Labels Manager Dialog */}
      <Dialog open={showLabelsManager} onOpenChange={setShowLabelsManager}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Tag className="h-5 w-5 text-primary" /> Gerenciar Etiquetas
            </DialogTitle>
            <DialogDescription>Crie e gerencie etiquetas para organizar suas tarefas</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="flex items-center gap-2">
              <input type="color" value={newLabelColor} onChange={(e) => setNewLabelColor(e.target.value)} className="w-8 h-8 rounded cursor-pointer flex-shrink-0" />
              <Input
                value={newLabelName}
                onChange={(e) => setNewLabelName(e.target.value)}
                placeholder="Nome da etiqueta"
                className="flex-1"
                onKeyDown={(e) => e.key === 'Enter' && handleCreateLabel()}
              />
              <Button size="sm" onClick={handleCreateLabel} disabled={!newLabelName.trim()}>
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            <div className="space-y-1.5 max-h-60 overflow-y-auto task-col-scroll">
              {labels.map(l => (
                <div key={l.id} className="flex items-center gap-2 p-2 rounded-lg hover:bg-muted group">
                  <div className="w-6 h-4 rounded" style={{ backgroundColor: l.color }} />
                  <span className="text-sm flex-1">{l.name}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
                    onClick={() => deleteLabel(l.id)}
                  >
                    <Trash2 className="h-3 w-3 text-destructive" />
                  </Button>
                </div>
              ))}
              {labels.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-4">Nenhuma etiqueta ainda</p>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Members Dialog */}
      <Dialog open={showMembers} onOpenChange={setShowMembers}>
        <DialogContent className="max-w-md max-h-[80vh] overflow-hidden flex flex-col">
          <DialogHeader><DialogTitle>Membros do Mural</DialogTitle></DialogHeader>
          <ScrollArea className="flex-1 -mx-6 px-6">
            <div className="space-y-2 pb-4">
              {members.map(m => (
                <div key={m.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted">
                  <Avatar className="h-8 w-8">
                    <AvatarImage src={m.profile?.avatar_url || ''} />
                    <AvatarFallback className="text-xs bg-primary text-primary-foreground">
                      {getInitials(m.profile?.display_name || m.profile?.name || 'U')}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{m.profile?.display_name || m.profile?.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {m.role === 'owner' ? 'Dono' : m.role === 'admin' ? '⭐ Administrador' : 'Membro'}
                    </p>
                  </div>
                  {isAdminOrOwner && m.role !== 'owner' && (
                    <div className="flex items-center gap-1">
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant={m.role === 'admin' ? 'default' : 'outline'}
                              size="icon"
                              className="h-7 w-7"
                              onClick={async () => {
                                const newRole = m.role === 'admin' ? 'member' : 'admin';
                                await updateMemberRole(m.id, newRole);
                                toast.success(newRole === 'admin' ? 'Promovido a administrador!' : 'Rebaixado a membro');
                              }}
                            >
                              <Shield className="h-3.5 w-3.5" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>
                            {m.role === 'admin' ? 'Remover admin' : 'Promover a administrador'}
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleRemoveMember(m.id)}>
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
            {isAdminOrOwner && nonMembers.length > 0 && (
              <div className="border-t border-border pt-3">
                <h4 className="text-xs font-medium text-muted-foreground mb-2">Adicionar Colaboradores</h4>
                <div className="space-y-1">
                  {nonMembers.map(u => (
                    <div key={u.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted">
                      <Avatar className="h-8 w-8">
                        <AvatarImage src={u.avatar_url || ''} />
                        <AvatarFallback className="text-xs bg-muted">{getInitials(u.display_name || u.name)}</AvatarFallback>
                      </Avatar>
                      <span className="text-sm flex-1 truncate">{u.display_name || u.name}</span>
                      <Button size="sm" variant="outline" onClick={() => handleAddMember(u)}>
                        <Plus className="h-3 w-3 mr-1" /> Adicionar
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </ScrollArea>
        </DialogContent>
      </Dialog>

      {/* Settings Dialog (Background) */}
      <Dialog open={showSettings} onOpenChange={setShowSettings}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Configurações do Mural</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            {isAdminOrOwner && (
              <div className="space-y-2">
                <Label className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-orange-500" />
                  Limiar de Sobrecarga (cards ativos)
                </Label>
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    min={1}
                    max={50}
                    defaultValue={board.overload_threshold || 5}
                    className="w-24"
                    onBlur={async (e) => {
                      const val = parseInt(e.target.value);
                      if (val >= 1 && val <= 50) {
                        await onUpdateBoard(board.id, { overload_threshold: val } as any);
                        toast.success(`Limiar de sobrecarga: ${val} cards`);
                      }
                    }}
                    onKeyDown={async (e) => {
                      if (e.key === 'Enter') {
                        const val = parseInt((e.target as HTMLInputElement).value);
                        if (val >= 1 && val <= 50) {
                          await onUpdateBoard(board.id, { overload_threshold: val } as any);
                          toast.success(`Limiar de sobrecarga: ${val} cards`);
                        }
                      }
                    }}
                  />
                  <span className="text-sm text-muted-foreground">cards por membro</span>
                </div>
                <p className="text-xs text-muted-foreground">Quando um membro tiver este número de cards ativos, será considerado sobrecarregado</p>
              </div>
            )}
            <div>
              <Label className="mb-2 block">Estilo de Fundo</Label>
              <div className="flex gap-2 mb-3">
                {BACKGROUND_GROUPS.map(g => (
                  <Button key={g.id} variant={bgCategory === g.id ? 'default' : 'outline'} size="sm" onClick={() => setBgCategory(g.id)}>
                    {g.name}
                  </Button>
                ))}
              </div>
              <div className="grid grid-cols-4 gap-2">
                {BACKGROUND_GROUPS.find(g => g.id === bgCategory)?.items.map(bg => (
                  <button
                    key={bg.id}
                    onClick={() => handleChangeBg(bg.id)}
                    className={cn(
                      'relative h-16 rounded-lg border-2 transition-all overflow-hidden',
                      bg.preview || '',
                      board.background_image === bg.id ? 'border-primary ring-2 ring-primary/30' : 'border-border hover:border-primary/50'
                    )}
                    style={bg.id.startsWith('http') ? { backgroundImage: `url(${bg.id})`, backgroundSize: 'cover', backgroundPosition: 'center' } : {}}
                  >
                    {bg.id.startsWith('http')
                      ? <span className="absolute inset-x-0 bottom-0 bg-black/55 px-1 py-0.5 text-[10px] font-medium text-white truncate">{bg.name}</span>
                      : <span className="text-[10px] font-medium text-foreground/70">{bg.name}</span>}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <Label>Imagem personalizada (URL)</Label>
              <div className="flex gap-2">
                <Input value={customBgUrl} onChange={(e) => setCustomBgUrl(e.target.value)} placeholder="https://..." className="flex-1" />
                <Button size="sm" onClick={handleCustomBg} disabled={!customBgUrl.trim()}>Aplicar</Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Automation Dialog */}
      <Dialog open={!!showAutomation} onOpenChange={(o) => { if (!o) setShowAutomation(null); }}>
        <DialogContent className="max-w-md max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Zap className="h-5 w-5 text-primary" />
              Automações: {showAutomation?.title}
            </DialogTitle>
            <DialogDescription>
              Configure ações automáticas para esta coluna
            </DialogDescription>
          </DialogHeader>
          {/* Tab buttons */}
          <div className="flex gap-1 border-b border-border pb-0">
            {[
              { id: 'appearance', label: 'Capa e Responsável' },
              { id: 'config', label: 'Configuração' },
              { id: 'subtasks', label: 'Subtarefas' },
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setAutoTab(tab.id as any)}
                className={cn(
                  'flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-t-md transition-colors border-b-2 -mb-[1px]',
                  autoTab === tab.id
                    ? 'border-primary text-primary bg-primary/5'
                    : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
          {/* Tab content with scroll */}
          <ScrollArea className="flex-1 max-h-[50vh]">
            <div className="space-y-4 py-2 pr-2">
              {/* Tab: Capa e Responsável */}
              {autoTab === 'appearance' && (
                <>
                  <div className="space-y-2">
                    <Label>Auto-atribuir responsável</Label>
                    <Select value={autoAssign} onValueChange={setAutoAssign}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Nenhum</SelectItem>
                        {members.map(m => (
                          <SelectItem key={m.profile_id} value={m.profile_id}>
                            {m.profile?.display_name || m.profile?.name || 'Membro'}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">Os cards desta coluna (os que já estão e os que entrarem) terão este responsável; quem já tem responsável ganha esta pessoa como co-responsável</p>
                  </div>
                  <div className="space-y-2">
                    <Label>Auto-capa padrão</Label>
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => setAutoCover('none')}
                        className={cn('w-10 h-6 rounded border-2 bg-muted border-dashed', autoCover === 'none' && 'border-primary ring-2 ring-primary/30')}
                        title="Nenhuma"
                      />
                      {CARD_COVERS.filter(c => c.id !== 'none').map(c => (
                        <button
                          key={c.id}
                          onClick={() => setAutoCover(c.id)}
                          className={cn('w-10 h-6 rounded border-2 transition-all', c.color, autoCover === c.id ? 'border-primary ring-2 ring-primary/30' : 'border-transparent')}
                          title={c.name}
                        />
                      ))}
                      <button
                        onClick={() => autoCoverInputRef.current?.click()}
                        className={cn(
                          'w-10 h-6 rounded border-2 border-dashed flex items-center justify-center transition-all',
                          autoCover.startsWith('http') ? 'border-primary ring-2 ring-primary/30' : 'border-border hover:border-primary/50'
                        )}
                        title="Enviar imagem"
                      >
                        <Upload className="h-3 w-3 text-muted-foreground" />
                      </button>
                    </div>
                    <input
                      ref={autoCoverInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleAutoCoverUpload}
                    />
                    {autoCover.startsWith('http') && (
                      <div className="mt-2 rounded-lg overflow-hidden h-16">
                        <img src={autoCover} alt="Auto-capa preview" className="w-full h-full object-cover" />
                      </div>
                    )}
                    <p className="text-xs text-muted-foreground">Os cards desta coluna (os que já estão e os que entrarem) terão esta capa</p>
                  </div>
                </>
              )}
              {/* Tab: Configuração */}
              {autoTab === 'config' && (
                <>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <Label>Coluna de Conclusão</Label>
                        <p className="text-xs text-muted-foreground">Marca tarefas como concluídas e registra atrasos</p>
                      </div>
                      <button
                        onClick={() => setAutoConclusion(!autoConclusion)}
                        className={cn(
                          'relative inline-flex h-6 w-11 items-center rounded-full transition-colors flex-shrink-0',
                          autoConclusion ? 'bg-primary' : 'bg-muted'
                        )}
                      >
                        <span className={cn(
                          'inline-block h-4 w-4 rounded-full bg-white transition-transform',
                          autoConclusion ? 'translate-x-6' : 'translate-x-1'
                        )} />
                      </button>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <Label>Coluna de Template</Label>
                        <p className="text-xs text-muted-foreground">Todos os cards desta coluna serão marcados como template. Automações e duplicações existentes serão preservadas.</p>
                      </div>
                      <button
                        onClick={() => setAutoTemplate(!autoTemplate)}
                        className={cn(
                          'relative inline-flex h-6 w-11 items-center rounded-full transition-colors flex-shrink-0',
                          autoTemplate ? 'bg-primary' : 'bg-muted'
                        )}
                      >
                        <span className={cn(
                          'inline-block h-4 w-4 rounded-full bg-white transition-transform',
                          autoTemplate ? 'translate-x-6' : 'translate-x-1'
                        )} />
                      </button>
                    </div>
                  </div>
                </>
              )}
              {/* Tab: Subtarefas */}
              {autoTab === 'subtasks' && showAutomation && (
                <AutoSubtasksConfig columnId={showAutomation.id} />
              )}
            </div>
          </ScrollArea>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAutomation(null)}>Cancelar</Button>
            <Button onClick={handleSaveAutomation}>Salvar Automação</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Card Duplication Dialog */}
      <Dialog open={!!showDuplication} onOpenChange={(o) => { if (!o) setShowDuplication(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Repeat className="h-5 w-5 text-primary" />
              Auto-duplicar Card
            </DialogTitle>
            <DialogDescription>
              Duplique automaticamente o card &quot;{showDuplication?.title}&quot; com todos os dados (exceto título com prefixo [Cópia])
            </DialogDescription>
          </DialogHeader>
          {showDuplication && (() => {
            const existing = getTaskDuplication(showDuplication.id);
            const WEEKDAY_NAMES = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
            return existing ? (
              <div className="space-y-3 py-2">
                <div className="rounded-lg border border-border p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <Repeat className="h-4 w-4 text-primary" />
                    <span className="text-sm font-medium">Duplicação ativa</span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Frequência: <span className="font-medium">{existing.frequency === 'daily' ? 'Diário' : existing.frequency === 'weekly' ? 'Semanal' : 'Mensal'}</span>
                  </p>
                  {existing.frequency === 'daily' && (existing as any).weekdays && (
                    <p className="text-xs text-muted-foreground">
                      Dias: <span className="font-medium">{((existing as any).weekdays as number[]).map(d => WEEKDAY_NAMES[d]).join(', ')}</span>
                    </p>
                  )}
                  {existing.frequency === 'monthly' && (existing as any).month_day && (
                    <p className="text-xs text-muted-foreground">
                      Dia do mês: <span className="font-medium">{(existing as any).month_day}</span>
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    Coluna destino: <span className="font-medium">{columns.find(c => c.id === existing.target_column_id)?.title || 'Desconhecida'}</span>
                  </p>
                  {existing.last_duplicated_at && (
                    <p className="text-xs text-muted-foreground">
                      Última duplicação: {new Date(existing.last_duplicated_at).toLocaleDateString('pt-BR')}
                    </p>
                  )}
                </div>
                <Button
                  variant="destructive"
                  className="w-full"
                  onClick={async () => {
                    await deleteDuplication(existing.id);
                    toast.success('Auto-duplicação removida');
                    setShowDuplication(null);
                  }}
                >
                  <Trash2 className="h-4 w-4 mr-2" /> Remover Auto-duplicação
                </Button>
              </div>
            ) : (
              <div className="space-y-4 py-2">
                <div className="space-y-2">
                  <Label>Coluna destino</Label>
                  <Select value={dupTargetColumn} onValueChange={setDupTargetColumn}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {columns.map(c => (
                        <SelectItem key={c.id} value={c.id}>
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: c.color }} />
                            {c.title}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Frequência</Label>
                  <Select value={dupFrequency} onValueChange={setDupFrequency}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="daily">Diariamente</SelectItem>
                      <SelectItem value="weekly">Semanalmente</SelectItem>
                      <SelectItem value="monthly">Mensalmente</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {/* Weekday selector for daily */}
                {dupFrequency === 'daily' && (
                  <div className="space-y-2">
                    <Label>Dias da semana</Label>
                    <div className="flex flex-wrap gap-1.5">
                      {WEEKDAY_NAMES.map((name, idx) => (
                        <button
                          key={idx}
                          onClick={() => setDupWeekdays(prev => prev.includes(idx) ? prev.filter(d => d !== idx) : [...prev, idx].sort())}
                          className={cn(
                            'w-10 h-8 rounded-lg text-xs font-medium border transition-all',
                            dupWeekdays.includes(idx) 
                              ? 'bg-primary text-primary-foreground border-primary' 
                              : 'bg-muted text-muted-foreground border-border hover:border-primary/50'
                          )}
                        >
                          {name}
                        </button>
                      ))}
                    </div>
                    <p className="text-[10px] text-muted-foreground">Selecione os dias em que o card será duplicado</p>
                  </div>
                )}
                {/* Month day selector for monthly */}
                {dupFrequency === 'monthly' && (
                  <div className="space-y-2">
                    <Label>Dia do mês</Label>
                    <Select value={dupMonthDay.toString()} onValueChange={v => setDupMonthDay(parseInt(v))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {Array.from({ length: 28 }, (_, i) => i + 1).map(d => (
                          <SelectItem key={d} value={d.toString()}>Dia {d}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-[10px] text-muted-foreground">O card será duplicado neste dia de cada mês</p>
                  </div>
                )}
                <DialogFooter>
                  <Button variant="outline" onClick={() => setShowDuplication(null)}>Cancelar</Button>
                  <Button onClick={async () => {
                    if (!dupTargetColumn) { toast.error('Selecione a coluna'); return; }
                    if (dupFrequency === 'daily' && dupWeekdays.length === 0) { toast.error('Selecione ao menos um dia'); return; }
                    const { error } = await createDuplication(
                      showDuplication.id, dupTargetColumn, dupFrequency,
                      dupFrequency === 'daily' ? dupWeekdays : undefined,
                      dupFrequency === 'monthly' ? dupMonthDay : undefined
                    );
                    if (error) { toast.error('Erro ao criar auto-duplicação'); return; }
                    toast.success('Auto-duplicação configurada!');
                    setShowDuplication(null);
                  }}>
                    Ativar Auto-duplicação
                  </Button>
                </DialogFooter>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>

      <Dialog open={showKeys} onOpenChange={setShowKeys}>
        <DialogContent className="max-w-sm">
          <DialogTitle>Atalhos do mural</DialogTitle>
          <div className="space-y-1.5 text-sm">
            {([['N', 'Novo card na primeira coluna'], ['F ou /', 'Pesquisar no mural'], ['1', 'Quadro'], ['2', 'Lista'], ['3', 'Calendário'], ['4', 'Linha do tempo'], ['5', 'Carga de trabalho'], ['6', 'Relatórios'], ['Ctrl + K', 'Busca geral (qualquer tela)'], ['?', 'Esta lista']] as const).map(([k, l]) => (
              <div key={k} className="flex items-center justify-between gap-3"><span className="text-muted-foreground">{l}</span><kbd className="rounded-md border border-border bg-muted/50 px-1.5 py-0.5 text-xs font-medium">{k}</kbd></div>))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Archive Sidebar */}
      <Sheet open={showArchive} onOpenChange={setShowArchive}>
        <SheetContent side="right" className="w-[320px] sm:w-[360px] p-0 flex flex-col">
          <SheetHeader className="p-4 border-b border-border">
            <SheetTitle className="flex items-center gap-2">
              <Archive className="h-5 w-5 text-primary" /> {hasTrash ? 'Arquivados e lixeira' : 'Arquivados'}
            </SheetTitle>
            {hasTrash ? <div className="mt-2 flex gap-1 rounded-lg bg-muted p-1" role="group" aria-label="Mostrar">
              {(['archive', 'trash'] as const).map((k) => <button key={k} type="button" aria-pressed={archTab === k} onClick={() => setArchTab(k)} className={`h-8 flex-1 rounded-md text-sm font-medium ${archTab === k ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'}`}>{k === 'archive' ? `Arquivados (${archivedTasks.length})` : 'Lixeira'}</button>)}
            </div> : null}
          </SheetHeader>
          {archTab === 'trash' && hasTrash ? <div className="min-w-0 flex-1 overflow-y-auto overflow-x-hidden px-4 py-3"><TrashList boardId={board.id} onRestored={() => void refetchTasks()} /></div> : <>
          {archivedTasks.length > 0 && (
            <div className="px-4 pt-3 space-y-2">
              <Button
                variant="destructive"
                size="sm"
                className="w-full gap-2"
                onClick={async () => {
                  if (!(await appConfirm({ title: `Excluir ${archivedTasks.length} card(s) arquivado(s)?`, message: hasTrash ? 'Eles vão para a Lixeira e podem ser restaurados por 30 dias.' : 'Esta ação não pode ser desfeita.', confirmText: 'Excluir todos', danger: true }))) return;
                  for (const task of archivedTasks) {
                    await deleteTask(task.id);
                  }
                  await refetchTasks();
                  toast.success('Todos os cards arquivados foram excluídos');
                }}
              >
                <Trash2 className="h-4 w-4" /> Excluir Todos ({archivedTasks.length})
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="w-full gap-2"
                onClick={async () => {
                  if (!(await appConfirm({ title: `Recuperar ${archivedTasks.length} card(s) arquivado(s)?`, message: 'Eles voltam para as colunas de origem.', confirmText: 'Recuperar' }))) return;
                  for (const task of archivedTasks) {
                    await unarchiveTask(task.id);
                  }
                  await refetchTasks();
                  toast.success('Todos os cards foram recuperados');
                }}
              >
                <ArchiveRestore className="h-4 w-4" /> Recuperar Todos ({archivedTasks.length})
              </Button>
            </div>
          )}
          <div className="flex-1 overflow-y-auto overflow-x-hidden px-4 py-3 min-w-0">
            {archivedTasks.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">Nenhum card arquivado</p>
            ) : (
              <div className="space-y-2 w-full">
                {archivedTasks.map(task => (
                  <div key={task.id} className="flex items-center gap-2 p-3 rounded-lg border border-border bg-muted/30 w-full min-w-0">
                    <div className="flex-1 min-w-0 overflow-hidden">
                      <p className="text-sm font-medium truncate">#{task.task_number} {task.title}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {columns.find(c => c.id === task.status)?.title || 'Sem coluna'}
                      </p>
                    </div>
                    <Button variant="ghost" size="icon" className="h-7 w-7 flex-shrink-0" onClick={() => handleUnarchiveTask(task.id)} title="Restaurar">
                      <ArchiveRestore className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7 flex-shrink-0 text-destructive" onClick={() => handleDeleteTask(task.id)} title={hasTrash ? "Excluir (vai para a lixeira)" : "Excluir permanentemente"}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
          </>}
        </SheetContent>
      </Sheet>

      {/* Report Dialog */}
      <CustomFieldsDialog open={showFields} onOpenChange={setShowFields} canManage={isAdminOrOwner} />
      {dupAllColumn ? <DuplicateTemplatesDialog open={!!dupAllColumn} onOpenChange={(o) => { if (!o) setDupAllColumn(null); }} boardId={board.id} column={dupAllColumn as never} columns={columns as never} canConfigure={isAdminOrOwner} onCreated={() => { void refetchTasks(); void refetchDetails(); void extras?.reload(); }} /> : null}
      <ReportDialog open={showReport} onOpenChange={setShowReport} tasks={tasks.filter(t => !t.is_template)} columns={columns} boardName={board.name} />
      <BoardSummaryDialog open={showAiSummary} onOpenChange={setShowAiSummary} boardId={board.id} boardName={board.name} />
      <CardsFromTextDialog open={showAiCards} onOpenChange={setShowAiCards} boardId={board.id} users={allUsers} onCreated={() => void refetchTasks()} />

      {/* Automation Rules Panel */}
      <AutomationRulesPanel
        open={showAutomationRules}
        onOpenChange={setShowAutomationRules}
        boardId={board.id}
        taskId={automationTaskId}
        columns={columns}
      />

      {/* Operation Mode Panel */}
      <OperationModePanel
        open={showOperationMode}
        onOpenChange={setShowOperationMode}
        tasks={tasks}
        columns={columns}
        members={members}
        onUpdateTask={updateTask}
        onMoveTask={moveTask}
        onRefetch={refetchTasks}
      />

      {/* Score Panel */}
      <ScorePanel
        open={showScore}
        onClose={() => setShowScore(false)}
        scores={boardScores}
        monthlyHistory={boardScoreHistory}
        loading={scoresLoading}
        title={`Score - ${board.name}`}
      />

      {/* Filter Panel */}
      <TaskFilterPanel
        open={showFilter}
        onOpenChange={setShowFilter}
        filter={taskFilter}
        onFilterChange={setTaskFilter}
        members={members}
        labels={labels}
        currentProfileId={profile?.id}
      />

      {/* Share Dialog */}
      <Dialog open={showShareDialog} onOpenChange={setShowShareDialog}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Share2 className="h-5 w-5 text-primary" /> Compartilhar Quadro
            </DialogTitle>
            <DialogDescription>Gere um link para convidar pessoas ao quadro</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {shareLink ? (
              <div className="space-y-3">
                <div className="space-y-2 rounded-lg border border-border bg-muted p-3">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Link2 className="h-4 w-4 flex-shrink-0" />
                    <span>Link de convite</span>
                  </div>
                  <Textarea
                    value={shareLink}
                    readOnly
                    className="min-h-[96px] resize-none break-all font-mono text-xs leading-relaxed"
                  />
                </div>
                <Button className="w-full" onClick={() => { navigator.clipboard.writeText(shareLink); toast.success('Link copiado!'); }}>
                  <Copy className="h-4 w-4 mr-2" /> Copiar Link
                </Button>
              </div>
            ) : (
              <Button className="w-full" onClick={generateShareLink}>
                <Link2 className="h-4 w-4 mr-2" /> Gerar Link de Convite
              </Button>
            )}
            <p className="text-xs text-muted-foreground">
              Pessoas que acessarem o link poderão solicitar participação. Você precisará aprovar cada solicitação.
            </p>
            <PublicLinkSection boardId={board.id} canManage={isAdminOrOwner} />
            <BoardFormSection boardId={board.id} boardName={board.name} canManage={isAdminOrOwner} columns={columns.filter((c) => !(c as { is_template_column?: boolean }).is_template_column)} />
            <InboundKeySection boardId={board.id} canManage={isAdminOrOwner} columns={columns.filter((c) => !(c as { is_template_column?: boolean }).is_template_column)} />
          </div>
        </DialogContent>
      </Dialog>

      {/* Join Requests Dialog */}
      <Dialog open={showJoinRequests} onOpenChange={setShowJoinRequests}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-primary" /> Solicitações de Participação
            </DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[400px]">
            {joinRequests.length === 0 ? (
              <div className="py-8 text-center">
                <UserPlus className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
                <p className="text-sm text-muted-foreground">Nenhuma solicitação pendente</p>
              </div>
            ) : (
              <div className="space-y-3">
                {joinRequests.map(req => (
                  <div key={req.id} className="flex items-center gap-3 p-3 rounded-lg border border-border bg-card">
                    <Avatar className="h-10 w-10">
                      <AvatarImage src={req.profile?.avatar_url || ''} />
                      <AvatarFallback className="text-xs bg-primary/10 text-primary">
                        {getInitials(req.profile?.display_name || req.profile?.name || '?')}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{req.profile?.display_name || req.profile?.name}</p>
                      <p className="text-xs text-muted-foreground">{req.profile?.email}</p>
                    </div>
                    <div className="flex gap-1">
                      <Button size="sm" variant="default" className="h-7 text-xs" onClick={() => handleJoinRequest(req.id, true)}>
                        Aprovar
                      </Button>
                      <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => handleJoinRequest(req.id, false)}>
                        Recusar
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>
        </DialogContent>
      </Dialog>

      {/* Distribution Dialog */}
      <Dialog open={showDistribution} onOpenChange={(o) => { setShowDistribution(o); if (!o) setDistributionColumnOverrides({}); }}>
        <DialogContent className="max-w-md w-[95vw]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Shuffle className="h-5 w-5 text-orange-500" /> Auto-distribuição de Tarefas
            </DialogTitle>
            <DialogDescription>Recomendações de redistribuição baseadas na carga de trabalho. Você pode escolher para qual coluna mover cada tarefa.</DialogDescription>
          </DialogHeader>
          <ScrollArea className="max-h-[60vh]">
            {(() => {
              const recs = getDistributionRecommendations();
              return recs.length === 0 ? (
                <div className="py-8 text-center">
                  <CheckCircle2 className="h-10 w-10 text-green-500 mx-auto mb-3" />
                  <p className="text-sm text-muted-foreground">As tarefas estão bem distribuídas!</p>
                </div>
              ) : (
                <div className="space-y-3 pr-2">
                  {recs.map((rec, i) => {
                    const selectedColumnId = distributionColumnOverrides[rec.taskId] || rec.targetColumnId;
                    const selectedCol = columns.find(c => c.id === selectedColumnId);
                    return (
                      <div key={i} className="p-3 rounded-lg border border-border bg-card space-y-2 overflow-hidden">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: selectedCol?.color }} />
                          <p className="text-sm font-medium text-foreground line-clamp-1" title={rec.taskTitle}>{rec.taskTitle}</p>
                        </div>
                        <p className="text-xs text-muted-foreground leading-relaxed bg-muted/50 rounded-md p-2 break-words">
                          {rec.reason}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          <span className="truncate max-w-[80px]" title={rec.fromName}>{rec.fromName}</span>
                          <MoveRight className="h-3 w-3 flex-shrink-0 text-orange-500" />
                          <span className="font-medium text-foreground truncate max-w-[80px]" title={rec.toName}>{rec.toName}</span>
                        </div>
                        <div className="pt-1">
                          <label className="text-xs text-muted-foreground mb-1 block">Mover para coluna:</label>
                          <Select value={selectedColumnId} onValueChange={(val) => setDistributionColumnOverrides(prev => ({ ...prev, [rec.taskId]: val }))}>
                            <SelectTrigger className="h-8 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {columns.map(col => (
                                <SelectItem key={col.id} value={col.id}>
                                  <div className="flex items-center gap-2">
                                    <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: col.color }} />
                                    {col.title}
                                  </div>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="flex items-center gap-2 pt-1">
                          <Button size="sm" className="h-7 text-xs flex-1 bg-green-600 hover:bg-green-700 text-white" onClick={async () => {
                            const updates: any = { assigned_to: rec.toProfileId };
                            if (selectedColumnId !== rec.targetColumnId) {
                              updates.status = selectedColumnId;
                            }
                            await updateTask(rec.taskId, updates);
                            const colName = columns.find(c => c.id === selectedColumnId)?.title || '';
                            toast.success(`Tarefa reatribuída para ${rec.toName}${selectedColumnId !== rec.targetColumnId ? ` e movida para "${colName}"` : ''}`);
                            setShowDistribution(false);
                          }}>
                            <CheckCircle2 className="h-3 w-3 mr-1" /> Aprovar
                          </Button>
                          <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-destructive hover:bg-destructive/10" onClick={() => {
                            toast.info('Redistribuição recusada');
                          }}>
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** One header menu of the mural (Organizar / Acompanhar / Configurar): a labelled trigger and items with a short hint. */
function BoardToolMenu({ label, icon: Icon, items, dark, badge }: { label: string; icon: React.ComponentType<{ className?: string }>; dark?: boolean; badge?: number; items: { icon: React.ComponentType<{ className?: string }>; label: string; hint: string; onClick: () => void; badge?: number }[] }) {
  if (!items.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className={cn('relative h-8 gap-1.5 px-2.5 text-[13px] font-medium', dark && 'text-white hover:bg-white/20 hover:text-white')}>
          <Icon className="h-4 w-4" />{label}<ChevronDown className="h-3.5 w-3.5 opacity-60" />
          {badge ? <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[9px] font-bold text-destructive-foreground">{badge}</span> : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72 p-1">
        {items.map((it) => (
          <DropdownMenuItem key={it.label} onClick={it.onClick} className="flex items-start gap-3 p-2">
            <it.icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="flex min-w-0 flex-1 flex-col"><span className="text-sm font-medium">{it.label}</span><span className="text-xs text-muted-foreground">{it.hint}</span></span>
            {it.badge ? <span className="rounded-full bg-destructive px-1.5 text-[10px] font-bold text-destructive-foreground">{it.badge}</span> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
