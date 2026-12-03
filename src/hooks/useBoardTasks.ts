import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { withCompany } from '@/lib/companyScope';

export interface BoardTask {
  id: string;
  task_number: number;
  title: string;
  description: string | null;
  status: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  assigned_to: string | null;
  created_by: string;
  sector_id: string | null;
  board_id: string | null;
  cover_image: string | null;
  due_date: string | null;
  start_date?: string | null;
  position: number;
  is_archived: boolean;
  is_template: boolean;
  completed_at: string | null;
  completed_late: boolean | null;
  delay_days: number | null;
  is_emergency: boolean;
  created_at: string;
  updated_at: string;
  assignee?: {
    id: string;
    name: string;
    display_name: string | null;
    avatar_url: string | null;
  };
}

// Debounced/coalesced automation trigger — one call per board within a window
const automationTimers = new Map<string, ReturnType<typeof setTimeout>>();
const boardTaskCache = new Map<string, BoardTask[]>();
// Tasks mutated locally are protected from stale realtime echoes for a moment,
// otherwise a late broadcast rolls the card back to its previous column.
// Each local change is kept as a "pending patch" until the server has surely caught up (8 s after it was saved).
// Any refetch or realtime echo that arrives meanwhile is overlaid with the patch, so a late/stale response can no
// longer make a just-set cover, title or column flicker back (the card used to show the cover, lose it, and get it
// back only on the next refresh).
const localMutations = new Map<string, number>();
const pendingPatches = new Map<string, { at: number; patch: Record<string, unknown> }>();
const FRESH_MS = 8000;
const markLocal = (taskId: string, patch?: Record<string, unknown>) => {
  localMutations.set(taskId, Date.now());
  if (patch) pendingPatches.set(taskId, { at: Date.now(), patch: { ...(pendingPatches.get(taskId)?.patch || {}), ...patch } });
};
const isLocallyFresh = (taskId?: string) => {
  if (!taskId) return false;
  const at = localMutations.get(taskId);
  if (!at) return false;
  if (Date.now() - at > FRESH_MS) { localMutations.delete(taskId); pendingPatches.delete(taskId); return false; }
  return true;
};
/** server rows + the local changes the server may not have returned yet */
const withPending = <T extends { id: string }>(rows: T[]): T[] => {
  if (!pendingPatches.size) return rows;
  return rows.map((r) => (isLocallyFresh(r.id) && pendingPatches.has(r.id) ? { ...r, ...pendingPatches.get(r.id)!.patch } as T : r));
};
// Heavy scans run on the scheduled cron; per-board runs are fired in the
// background (fire and forget) so the board never waits for them.
const triggerAutomations = (boardId: string) => {
  if (!boardId || automationTimers.has(boardId)) return;
  automationTimers.set(
    boardId,
    setTimeout(() => {
      automationTimers.delete(boardId);
      void supabase.functions.invoke('process-automations', { body: { board_id: boardId } }).catch(() => {});
    }, 4000),
  );
};


export function useBoardTasks(boardId: string | null, restrictTaskId?: string | null) {
  const { profile } = useAuth();
  const [allTasks, setAllTasks] = useState<BoardTask[]>(() => (boardId ? boardTaskCache.get(boardId) || [] : []));
  const [loading, setLoading] = useState(() => (boardId ? !boardTaskCache.has(boardId) : false));
  const refetchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestSequence = useRef(0);
  const activeBoardIdRef = useRef(boardId);
  // Keep the active board current during render so a late response from the
  // previous board cannot overwrite the newly opened board.
  activeBoardIdRef.current = boardId;

  const fetchTasks = useCallback(async () => {
    const requestId = ++requestSequence.current;

    if (!boardId) {
      if (requestId === requestSequence.current && activeBoardIdRef.current === boardId) {
        setAllTasks([]);
        setLoading(false);
      }
      return;
    }

    try {
      const { data, error } = await supabase.rpc('get_board_tasks_fast' as any, { _board_id: boardId });

      if (error) throw error;

      const normalized = ((data || []) as any[]).map((t) => ({
          ...t,
          priority: t.priority || 'medium',
          is_archived: t.is_archived ?? false,
          is_template: t.is_template ?? false,
          is_emergency: t.is_emergency ?? false,
        })) as BoardTask[];

      if (requestId !== requestSequence.current || activeBoardIdRef.current !== boardId) return;
      const merged = withPending(normalized);
      boardTaskCache.set(boardId, merged);
      setAllTasks(merged);
    } catch (error) {
      if (requestId !== requestSequence.current || activeBoardIdRef.current !== boardId) return;
      console.error('Error fetching board tasks:', error);
      const cached = boardTaskCache.get(boardId);
      if (cached) setAllTasks(cached);
    } finally {
      if (requestId === requestSequence.current && activeBoardIdRef.current === boardId) {
        setLoading(false);
      }
    }
  }, [boardId]);

  // Debounced refetch to coalesce realtime bursts
  const scheduleRefetch = useCallback(() => {
    if (refetchTimer.current) clearTimeout(refetchTimer.current);
    refetchTimer.current = setTimeout(() => {
      refetchTimer.current = null;
      fetchTasks();
    }, 400);
  }, [fetchTasks]);

  useEffect(() => {
    if (boardId && boardTaskCache.has(boardId)) {
      setAllTasks(boardTaskCache.get(boardId) || []);
      setLoading(false);
    } else {
      setLoading(true);
    }
    fetchTasks();
    if (!boardId) return;

    const channel = supabase
      .channel(`board-tasks-${boardId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks', filter: `board_id=eq.${boardId}` }, (payload) => {
        setAllTasks((prev) => {
          let next = prev;
          if (payload.eventType === 'DELETE') {
            next = prev.filter((task) => task.id !== (payload.old as { id?: string }).id);
          } else {
            const incoming = payload.new as Partial<BoardTask>;
            if (isLocallyFresh(incoming.id)) return prev; // our own echo (or an older write): the local state already has it
            const existing = prev.find((task) => task.id === incoming.id);
            if (existing) next = prev.map((task) => (task.id === incoming.id ? { ...task, ...incoming, assignee: existing.assignee } : task));
            else { scheduleRefetch(); return prev; }
          }

          boardTaskCache.set(boardId, next);
          return next;
        });
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
      if (refetchTimer.current) clearTimeout(refetchTimer.current);
    };
  }, [fetchTasks, scheduleRefetch, boardId]);

  const createTask = async (task: {
    title: string;
    description?: string;
    status: string;
    priority?: string;
    assigned_to?: string;
    due_date?: string;
    cover_image?: string;
  }) => {
    if (!profile || !boardId) return { error: new Error('Not ready') };

    const tasksInCol = allTasks.filter((t) => t.status === task.status && !t.is_archived);

    try {
      const { data, error } = await supabase
        .from('tasks')
        .insert(withCompany({
          ...task,
          board_id: boardId,
          created_by: profile.id,
          priority: task.priority || 'medium',
          position: tasksInCol.length,
        }))
        .select()
        .single();

      if (error) throw error;
      if (boardId) triggerAutomations(boardId);
      return { data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  };

  const updateTask = async (id: string, updates: Partial<BoardTask>) => {
    const previous = allTasks;
    markLocal(id, updates as Record<string, unknown>);
    setAllTasks((prev) => {
      const next = prev.map((t) => (t.id === id ? { ...t, ...updates, updated_at: new Date().toISOString() } : t));
      if (boardId) boardTaskCache.set(boardId, next);
      return next;
    });
    try {

      const { error } = await supabase.from('tasks').update(updates as any).eq('id', id);
      if (error) throw error;
      markLocal(id, updates as Record<string, unknown>); // keep protecting it for 8 s after the server confirmed
      // the per-board automation scan only matters for changes it reacts to (column, dates, people, completion)
      if (boardId && ['status', 'due_date', 'start_date', 'assigned_to', 'completed_at', 'priority'].some((k) => k in updates)) triggerAutomations(boardId);
      // the card shows `assignee` (photo/name), not only assigned_to: refresh it so a new responsible appears at once
      if ('assigned_to' in updates) {
        const pid = updates.assigned_to as string | null;
        let assignee: BoardTask['assignee'] = undefined;
        if (pid) { const { data } = await supabase.from('profiles').select('id, name, display_name, avatar_url').eq('id', pid).maybeSingle(); assignee = (data as BoardTask['assignee']) || undefined; }
        setAllTasks((prev) => {
          const next = prev.map((t) => (t.id === id && t.assigned_to === pid ? { ...t, assignee } : t));
          if (boardId) boardTaskCache.set(boardId, next);
          return next;
        });
      }
      return { error: null };
    } catch (error) {
      localMutations.delete(id); pendingPatches.delete(id);
      setAllTasks(previous);
      if (boardId) boardTaskCache.set(boardId, previous);
      return { error };
    }
  };

  const deleteTask = async (id: string) => {
    const previous = allTasks;
    setAllTasks((prev) => {
      const next = prev.filter((t) => t.id !== id);
      if (boardId) boardTaskCache.set(boardId, next);
      return next;
    });
    try {
      const { error } = await supabase.from('tasks').delete().eq('id', id);
      if (error) throw error;
      return { error: null };
    } catch (error) {
      setAllTasks(previous);
      if (boardId) boardTaskCache.set(boardId, previous);
      return { error };
    }
  };

  const moveTask = async (taskId: string, newStatus: string, newPosition: number) => {
    const previous = allTasks;
    // Renumber the destination column with the card at the drop slot, so it lands exactly there.
    const target = allTasks
      .filter((t) => t.status === newStatus && t.id !== taskId && !t.is_template)
      .sort((a, b) => a.position - b.position);
    const at = Math.max(0, Math.min(newPosition, target.length));
    const order = target.map((t) => t.id);
    order.splice(at, 0, taskId);
    const posOf = new Map(order.map((id, i) => [id, i]));
    const shifted = target
      .filter((t) => posOf.get(t.id) !== t.position)
      .map((t) => ({ id: t.id, position: posOf.get(t.id) as number }));
    markLocal(taskId, { status: newStatus, position: at });
    shifted.forEach((u) => markLocal(u.id, { position: u.position }));
    // Optimistic move first: the card follows the drop instantly.
    setAllTasks((prev) => {
      const next = prev.map((t) => (t.id === taskId
        ? { ...t, status: newStatus, position: at }
        : posOf.has(t.id) && t.status === newStatus ? { ...t, position: posOf.get(t.id) as number } : t));
      if (boardId) boardTaskCache.set(boardId, next);
      return next;
    });
    try {
      const { error } = await supabase
        .from('tasks')
        .update({ status: newStatus, position: at })
        .eq('id', taskId);

      if (error) throw error;
      markLocal(taskId, { status: newStatus, position: at });
      if (shifted.length && boardId) {
        void supabase.rpc('reorder_board_tasks_fast' as any, { _board_id: boardId, _updates: shifted })
          .then(({ error: e }) => { if (e) console.warn('reorder after move', e); });
      }
      if (boardId) triggerAutomations(boardId);
      return { error: null };
    } catch (error) {
      localMutations.delete(taskId); pendingPatches.delete(taskId);
      setAllTasks(previous);
      if (boardId) boardTaskCache.set(boardId, previous);
      return { error };
    }
  };

  const reorderInColumn = async (taskId: string, newPosition: number) => {
    const task = allTasks.find((t) => t.id === taskId);
    if (!task || !boardId) return { error: new Error('Task or board not found') };

    const columnTasks = allTasks
      .filter((t) => t.status === task.status && t.id !== taskId)
      .sort((a, b) => a.position - b.position);

    const safePosition = Math.max(0, Math.min(newPosition, columnTasks.length));
    columnTasks.splice(safePosition, 0, task);

    // Only send changed positions, but persist them atomically in one RPC.
    const updates = columnTasks
      .map((t, position) => ({ id: t.id, position }))
      .filter((update) => allTasks.find((t) => t.id === update.id)?.position !== update.position);

    if (updates.length === 0) return { error: null };

    // Optimistic UI keeps drag-and-drop responsive while the single write runs.
    columnTasks.forEach((t, position) => markLocal(t.id, { position }));
    setAllTasks((prev) => {
      const other = prev.filter((t) => t.status !== task.status);
      const next = [...other, ...columnTasks.map((t, position) => ({ ...t, position }))];
      boardTaskCache.set(boardId, next);
      return next;
    });

    try {
      const { error } = await supabase.rpc('reorder_board_tasks_fast' as any, {
        _board_id: boardId,
        _updates: updates,
      });
      if (error) throw error;
      return { error: null };
    } catch (error) {
      console.error('Error reordering board tasks:', error);
      const affectedIds = new Set(updates.map((update) => update.id));
      setAllTasks((current) => {
        const next = current.map((t) =>
          affectedIds.has(t.id) ? allTasks.find((previous) => previous.id === t.id) || t : t,
        );
        boardTaskCache.set(boardId, next);
        return next;
      });
      return { error };
    }
  };


  const archiveTask = async (id: string) => {
    const previous = allTasks;
    setAllTasks((prev) => {
      const next = prev.map((t) => (t.id === id ? { ...t, is_archived: true } : t));
      if (boardId) boardTaskCache.set(boardId, next);
      return next;
    });
    try {
      const { error } = await supabase.from('tasks').update({ is_archived: true }).eq('id', id);
      if (error) throw error;
      return { error: null };
    } catch (error) {
      setAllTasks(previous);
      if (boardId) boardTaskCache.set(boardId, previous);
      return { error };
    }
  };

  const unarchiveTask = async (id: string) => {
    const previous = allTasks;
    setAllTasks((prev) => {
      const next = prev.map((t) => (t.id === id ? { ...t, is_archived: false } : t));
      if (boardId) boardTaskCache.set(boardId, next);
      return next;
    });
    try {
      const { error } = await supabase.from('tasks').update({ is_archived: false }).eq('id', id);
      if (error) throw error;
      return { error: null };
    } catch (error) {
      setAllTasks(previous);
      if (boardId) boardTaskCache.set(boardId, previous);
      return { error };
    }
  };

  const archiveColumnTasks = async (columnId: string) => {
    const previous = allTasks;
    const colTaskIds = allTasks.filter((t) => t.status === columnId && !t.is_archived).map((t) => t.id);
    if (colTaskIds.length === 0) return { error: null };

    setAllTasks((prev) => {
      const next = prev.map((task) => colTaskIds.includes(task.id) ? { ...task, is_archived: true } : task);
      if (boardId) boardTaskCache.set(boardId, next);
      return next;
    });

    try {
      let query = supabase.from('tasks').update({ is_archived: true }).in('id', colTaskIds);
      if (boardId) query = query.eq('board_id', boardId) as typeof query;
      if (profile?.company_id) query = query.eq('company_id', profile.company_id) as typeof query;
      const { error } = await query;
      if (error) throw error;
      return { error: null };
    } catch (error) {
      setAllTasks(previous);
      if (boardId) boardTaskCache.set(boardId, previous);
      return { error };
    }
  };

  const activeTasks = useMemo(() => allTasks.filter((t) => !t.is_archived), [allTasks]);
  const archivedTasks = useMemo(() => allTasks.filter((t) => t.is_archived), [allTasks]);

  const visibleActiveTasks = useMemo(() => restrictTaskId ? activeTasks.filter((t) => t.id === restrictTaskId) : activeTasks, [activeTasks, restrictTaskId]);
  const visibleArchivedTasks = useMemo(() => restrictTaskId ? archivedTasks.filter((t) => t.id === restrictTaskId) : archivedTasks, [archivedTasks, restrictTaskId]);

  return {
    tasks: visibleActiveTasks,
    allTasks,
    archivedTasks: visibleArchivedTasks,
    loading,
    createTask,
    updateTask,
    deleteTask,
    moveTask,
    reorderInColumn,
    archiveTask,
    unarchiveTask,
    archiveColumnTasks,
    refetch: fetchTasks,
  };
}
