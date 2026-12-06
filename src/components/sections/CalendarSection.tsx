import { openDayReport } from '@/lib/designReports';
import { CalendarFeedButton } from '@/components/calendar/CalendarFeedButton';
import { BookingPageButton } from '@/components/calendar/BookingPageButton';
import { MeetingMinutesDialog, MinutesButton } from '@/components/calendar/MeetingMinutesDialog';
import { useDbColumn, useDbFeature } from '@/hooks/useDbFeature';
import { MeetingWherePicker, applyWhere, emptyWhere, whereFromEvent, whereProblem, useWhereOptions, type Where } from '@/components/meetings/MeetingWhere';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MapPin, DoorOpen, Calendar as CalendarIcon, Plus, Trash2, Clock, Bell, ListTodo, Edit, X, Users, Link2, ChevronLeft, ChevronRight, Video, ArrowLeft, Check, FileDown, ExternalLink, MonitorPlay } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { supabase } from '@/integrations/supabase/client';
import { openVideoCall, openVideoInfo } from '@/components/video/VideoCallHost';
import { useCompanyPlan } from '@/hooks/useCompanyPlan';
import { planHasFeature } from '@/lib/planAccess';
import { useAuth } from '@/contexts/AuthContext';
import { useIsMobile } from '@/hooks/use-mobile';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { format, startOfMonth, endOfMonth, isSameDay, addMonths, subMonths, startOfWeek, endOfWeek, eachDayOfInterval, addDays, isSameMonth, addWeeks, subWeeks, isToday } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { appConfirm } from '@/lib/appDialog';
import '@/styles/calendar-month.css';

interface CalendarEvent {
  id: string;
  title: string;
  description: string | null;
  event_type: string;
  start_date: string;
  end_date: string | null;
  all_day: boolean;
  color: string;
  reminder_minutes: number | null;
  meeting_link: string | null;
  task_id: string | null;
  created_by: string;
  created_at: string;
  participants?: Participant[];
}

interface Participant {
  id: string;
  profile_id: string;
  status: string;
  profile?: { id: string; name: string; display_name: string | null; avatar_url: string | null };
}

interface TaskDeadline {
  id: string;
  title: string;
  due_date: string;
  priority: string;
  task_number: number;
  status: string;
  completed_at: string | null;
  assigned_to?: string | null;
}

interface UserProfile {
  id: string;
  name: string;
  display_name: string | null;
  avatar_url: string | null;
  user_id: string;
}

const EVENT_TYPES_FOR_CREATE = [
  { id: 'reminder', label: 'Lembrete', color: '#F59E0B' },
  { id: 'event', label: 'Evento', color: '#10B981' },
  { id: 'deadline', label: 'Prazo', color: '#EF4444' },
];

const ALL_EVENT_TYPES = [
  { id: 'meeting', label: 'Reunião', color: '#3B82F6' },
  ...EVENT_TYPES_FOR_CREATE,
];

const EVENT_COLORS = ['#3B82F6', '#EF4444', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#06B6D4', '#F97316'];

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const WORK_HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];

/** PostgREST `or` filter: cards where the person is responsável or co-responsável (task_assignees). */
async function myTaskFilter(profileId: string): Promise<string> {
  const { data } = await (supabase as any).from('task_assignees').select('task_id').eq('profile_id', profileId).limit(1000);
  const ids = [...new Set(((data || []) as { task_id: string }[]).map((r) => r.task_id))];
  return ids.length ? `assigned_to.eq.${profileId},id.in.(${ids.join(',')})` : `assigned_to.eq.${profileId}`;
}

export function CalendarSection() {
  const { plan: companyPlan } = useCompanyPlan();
  const videoAllowed = !!companyPlan && planHasFeature(companyPlan, 'video_calls');
  const { user, profile, isAdmin } = useAuth();
  const isMobile = useIsMobile();
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const minutesOn = useDbFeature('meeting_minutes');
  const [minutesFor, setMinutesFor] = useState<{ id: string; title: string } | null>(null);
  const [taskDeadlines, setTaskDeadlines] = useState<TaskDeadline[]>([]);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [currentMonth, setCurrentMonth] = useState<Date>(new Date());
  const [viewMode, setViewMode] = useState<'month' | 'week' | 'day'>('month');
  const [weekStart, setWeekStart] = useState<Date>(startOfWeek(new Date(), { weekStartsOn: 1 }));
  const [loading, setLoading] = useState(true);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);

  const [showCreatePage, setShowCreatePage] = useState<'event' | 'meeting' | null>(null);
  const [showMeetingTypeSelector, setShowMeetingTypeSelector] = useState(false);
  const [meetingType, setMeetingType] = useState<'external' | 'ewvor' | null>(null);
  const [savingConference, setSavingConference] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [eventType, setEventType] = useState('reminder');
  const [startDate, setStartDate] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endDate, setEndDate] = useState('');
  const [endTime, setEndTime] = useState('10:00');
  const [allDay, setAllDay] = useState(false);
  const [color, setColor] = useState('#F59E0B');
  const [reminderMinutes, setReminderMinutes] = useState('');
  const [meetingLink, setMeetingLink] = useState('');
  const [selectedParticipants, setSelectedParticipants] = useState<string[]>([]);
  const [meetingScheduleDate, setMeetingScheduleDate] = useState<Date>(new Date());
  // Where the meeting happens (ewvon call, external link, room booking or a place): migration 20261123030000
  const whereOn = useDbColumn('calendar_events', 'booking_id');
  const [where, setWhere] = useState<Where>(emptyWhere());
  const whereOpts = useWhereOptions();

  useEffect(() => {
    const handleCalendarViewChange = (event: Event) => {
      const mode = (event as CustomEvent<'month' | 'week' | 'day'>).detail;
      if (mode === 'month' || mode === 'week' || mode === 'day') setViewMode(mode);
    };
    window.addEventListener('ewvon:calendar-view-change', handleCalendarViewChange);
    return () => window.removeEventListener('ewvon:calendar-view-change', handleCalendarViewChange);
  }, []);

  useEffect(() => {
    const fetchUsers = async () => {
      const { data } = await supabase.from('profiles').select('id, name, display_name, avatar_url, user_id').eq('is_active', true);
      setAllUsers((data || []) as UserProfile[]);
    };
    fetchUsers();
  }, []);

  const fetchEvents = useCallback(async () => {
    if (!user) return;
    try {
      const start = startOfMonth(subMonths(currentMonth, 1));
      const end = endOfMonth(addMonths(currentMonth, 1));
      
      // Fetch events created by current user OR where user is a participant
      const { data, error } = await supabase
        .from('calendar_events')
        .select('*')
        .gte('start_date', start.toISOString())
        .lte('start_date', end.toISOString())
        .order('start_date', { ascending: true });
      if (error) throw error;

      const eventIds = (data || []).map(e => e.id);
      let participantsMap: Record<string, Participant[]> = {};
      if (eventIds.length > 0) {
        const { data: parts } = await supabase
          .from('meeting_participants')
          .select('*')
          .in('event_id', eventIds);
        if (parts && parts.length > 0) {
          const profileIds = [...new Set(parts.map(p => p.profile_id))];
          const { data: profiles } = await supabase.from('profiles').select('id, name, display_name, avatar_url').in('id', profileIds);
          const profileMap = new Map((profiles || []).map(p => [p.id, p]));
          for (const p of parts) {
            if (!participantsMap[p.event_id]) participantsMap[p.event_id] = [];
            participantsMap[p.event_id].push({ ...p, profile: profileMap.get(p.profile_id) } as Participant);
          }
        }
      }

      // Filter to only show events created by or involving the current user
      const allEventsWithParticipants = (data || []).map(e => ({ ...e, participants: participantsMap[e.id] || [] })) as CalendarEvent[];
      const myEvents = allEventsWithParticipants.filter(e => 
        e.created_by === user?.id || 
        e.participants?.some(p => p.profile_id === profile?.id)
      );
      setEvents(myEvents);
    } catch (e) {
      console.error('Error fetching events:', e);
    } finally {
      setLoading(false);
    }
  }, [currentMonth, user, profile]);

  const fetchTaskDeadlines = useCallback(async () => {
    if (!profile) return;
    try {
      const start = startOfMonth(subMonths(currentMonth, 1));
      const end = endOfMonth(addMonths(currentMonth, 1));
      
      // Only cards ASSIGNED to the person (responsável or co-responsável) — never cards they merely created
      const orAssigned = await myTaskFilter(profile.id);
      const { data } = await (supabase as any)
        .from('tasks')
        .select('id, title, due_date, priority, task_number, status, completed_at, assigned_to, created_by, is_template, is_archived')
        .not('due_date', 'is', null)
        .gte('due_date', start.toISOString())
        .lte('due_date', end.toISOString())
        .or(orAssigned)
        .order('due_date', { ascending: true });
      setTaskDeadlines(((data || []) as any[]).filter((t) => !t.is_template && !t.is_archived) as TaskDeadline[]);
    } catch (e) {
      console.error('Error fetching task deadlines:', e);
    }
  }, [currentMonth, profile]);

  useEffect(() => { fetchEvents(); fetchTaskDeadlines(); }, [fetchEvents, fetchTaskDeadlines]);

  const resetForm = () => {
    setTitle(''); setDescription(''); setEventType('reminder');
    setStartDate(''); setStartTime('09:00'); setEndDate(''); setEndTime('10:00');
    setAllDay(false); setColor('#F59E0B'); setReminderMinutes(''); setMeetingLink('');
    setSelectedParticipants([]); setEditingEvent(null); setHasUnsavedChanges(false);
    setMeetingScheduleDate(new Date()); setMeetingType(null); setWhere(emptyWhere());
  };

  const openCreateEvent = (date?: Date) => {
    resetForm();
    setEventType('reminder'); setColor('#F59E0B');
    if (date) { setStartDate(format(date, 'yyyy-MM-dd')); setEndDate(format(date, 'yyyy-MM-dd')); }
    setShowCreatePage('event');
  };

  const openCreateMeeting = (date?: Date, type?: 'external' | 'ewvor') => {
    resetForm();
    setEventType('meeting'); setColor('#3B82F6');
    if (date) { setStartDate(format(date, 'yyyy-MM-dd')); setEndDate(format(date, 'yyyy-MM-dd')); setMeetingScheduleDate(date); }
    setMeetingType(type || 'external');
    setWhere(emptyWhere(type === 'ewvor' ? 'ewvon' : 'link'));
    setShowCreatePage('meeting');
    setShowMeetingTypeSelector(false);
  };

  const handleMeetingButtonClick = (date?: Date) => {
    if (isAdmin) {
      setShowMeetingTypeSelector(true);
    } else {
      openCreateMeeting(date, 'external');
    }
  };

  const openEdit = (event: CalendarEvent) => {
    setTitle(event.title); setDescription(event.description || '');
    setEventType(event.event_type);
    setStartDate(format(new Date(event.start_date), 'yyyy-MM-dd'));
    setStartTime(format(new Date(event.start_date), 'HH:mm'));
    setEndDate(event.end_date ? format(new Date(event.end_date), 'yyyy-MM-dd') : '');
    setEndTime(event.end_date ? format(new Date(event.end_date), 'HH:mm') : '10:00');
    setAllDay(event.all_day); setColor(event.color);
    setReminderMinutes(event.reminder_minutes?.toString() || '');
    setMeetingLink(event.meeting_link || '');
    setSelectedParticipants(event.participants?.map(p => p.profile_id) || []);
    const ev = event as CalendarEvent & { location?: string | null; booking_id?: string | null; video_room?: string | null };
    setWhere(whereFromEvent(ev));
    if (ev.booking_id) void (supabase as any).from('meeting_bookings').select('room_id').eq('id', ev.booking_id).maybeSingle().then(({ data }: any) => { if (data?.room_id) setWhere(w => ({ ...w, mode: 'room', roomId: data.room_id })); });
    setEditingEvent(event);
    setShowCreatePage(event.event_type === 'meeting' ? 'meeting' : 'event');
  };

  const handleBack = async () => {
    if (hasUnsavedChanges) { if (!(await appConfirm({ title: 'Descartar alterações?', message: 'O que você preencheu será perdido.', confirmText: 'Descartar', cancelText: 'Continuar editando', danger: true }))) return; }
    resetForm(); setShowCreatePage(null);
  };

  const handleSave = async () => {
    if (!title.trim() || !startDate) { toast.error('Título e data são obrigatórios'); return; }
    const useWhere = whereOn && showCreatePage === 'meeting';
    if (useWhere) { const p = whereProblem(where); if (p) { toast.error(p); return; } }
    if (useWhere && where.mode === 'room' && (allDay || !endDate)) { toast.error('Para reservar a sala, informe a hora de início e de fim.'); return; }
    const startDateTime = allDay ? new Date(`${startDate}T00:00:00`).toISOString() : new Date(`${startDate}T${startTime}:00`).toISOString();
    const endDateTime = endDate ? (allDay ? new Date(`${endDate}T23:59:59`).toISOString() : new Date(`${endDate}T${endTime}:00`).toISOString()) : null;

    let finalMeetingLink = meetingLink.trim() || null;


    const eventData: any = {
      title: title.trim(), description: description.trim() || null,
      event_type: eventType, start_date: startDateTime, end_date: endDateTime,
      all_day: allDay, color, reminder_minutes: reminderMinutes ? parseInt(reminderMinutes) : null,
      meeting_link: finalMeetingLink, created_by: user!.id,
    };

    try {
      let eventId: string;
      if (editingEvent) {
        const { error } = await supabase.from('calendar_events').update(eventData).eq('id', editingEvent.id);
        if (error) throw error;
        eventId = editingEvent.id;
        await supabase.from('meeting_participants').delete().eq('event_id', eventId);
      } else {
        const { data, error } = await supabase.from('calendar_events').insert(eventData).select().single();
        if (error) throw error;
        eventId = data.id;
      }
      if (selectedParticipants.length > 0) {
        await supabase.from('meeting_participants').insert(selectedParticipants.map(pid => ({ event_id: eventId, profile_id: pid })));
      }
      if (useWhere) {
        // where: ewvon call (the event is the call room), external link, room booking or a place
        const prevBooking = (editingEvent as any)?.booking_id || null;
        const err = await applyWhere(eventId, where, { title: title.trim(), start: startDateTime, end: endDateTime || startDateTime, participants: selectedParticipants, profileId: profile!.id, companyId: profile!.company_id, prevBookingId: prevBooking, roomName: whereOpts.rooms.find(r => r.id === where.roomId)?.name });
        if (err) {
          if (!editingEvent) await supabase.from('calendar_events').delete().eq('id', eventId);
          toast.error(err); return;
        }
      } else if (meetingType === 'ewvor' && !editingEvent) {
        // ewvon's own call: the event itself is the call room.
        await (supabase as any).from('calendar_events').update({ video_room: 'ewvon' }).eq('id', eventId);
      }
      toast.success(editingEvent ? 'Evento atualizado!' : useWhere ? (where.mode === 'ewvon' ? 'Videochamada marcada!' : where.mode === 'room' ? 'Reunião marcada e sala reservada!' : 'Reunião marcada!') : meetingType === 'ewvor' ? 'Videochamada marcada!' : 'Evento criado!');
      resetForm(); setShowCreatePage(null); fetchEvents();
    } catch (e) { toast.error('Erro ao salvar evento'); console.error(e); }
  };

  const handleDelete = async (eventId: string) => {
    if (!(await appConfirm({ title: 'Excluir este evento?', confirmText: 'Excluir', danger: true }))) return;
    try {
      await supabase.from('calendar_events').delete().eq('id', eventId);
      toast.success('Evento excluído'); fetchEvents();
    } catch (e) { toast.error('Erro ao excluir'); }
  };

  const handleRespondInvite = async (eventId: string, status: 'accepted' | 'declined') => {
    if (!profile) return;
    try {
      await supabase.from('meeting_participants').update({ status, responded_at: new Date().toISOString() })
        .eq('event_id', eventId).eq('profile_id', profile.id);
      toast.success(status === 'accepted' ? 'Convite aceito!' : 'Convite recusado'); fetchEvents();
    } catch (e) { toast.error('Erro ao responder'); }
  };

  const toggleParticipant = (profileId: string) => {
    setSelectedParticipants(prev => prev.includes(profileId) ? prev.filter(p => p !== profileId) : [...prev, profileId]);
    setHasUnsavedChanges(true);
  };

  const goToToday = () => {
    const today = new Date();
    setSelectedDate(today); setCurrentMonth(today); setWeekStart(startOfWeek(today, { weekStartsOn: 1 }));
  };

  const monthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(currentMonth), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(currentMonth), { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [currentMonth]);

  const weekDays = useMemo(() => eachDayOfInterval({ start: weekStart, end: addDays(weekStart, 6) }), [weekStart]);

  const getEventsForDate = (date: Date) => events.filter(e => isSameDay(new Date(e.start_date), date));
  // Filter out completed tasks from calendar display
  const getTasksForDate = (date: Date) => taskDeadlines.filter(t => isSameDay(new Date(t.due_date), date) && !t.completed_at);
  const getAllDayEventsForDate = (date: Date) => events.filter(e => e.all_day && isSameDay(new Date(e.start_date), date));
  const getTimedEventsForDate = (date: Date) => events.filter(e => !e.all_day && isSameDay(new Date(e.start_date), date));
  const getEventHour = (event: CalendarEvent) => new Date(event.start_date).getHours();

  const PRI_HEX: Record<string, string> = { urgent: '#e5484d', high: '#f76b15', medium: '#3e63dd', low: '#8b8d98' };
  const priorityColors: Record<string, string> = { urgent: 'bg-red-500', high: 'bg-orange-500', medium: 'bg-blue-500', low: 'bg-gray-500' };
  const myInvites = events.filter(e => e.participants?.some(p => p.profile_id === profile?.id && p.status === 'pending'));
  const navigateMonth = (dir: number) => setCurrentMonth(prev => dir > 0 ? addMonths(prev, 1) : subMonths(prev, 1));
  const navigateWeek = (dir: number) => setWeekStart(prev => dir > 0 ? addWeeks(prev, 1) : subWeeks(prev, 1));
  const selectedDateEvents = getEventsForDate(selectedDate);
  const selectedDateTasks = getTasksForDate(selectedDate);
  const getInitials = (name: string) => name.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase();

  const generateDailyReport = async (date: Date) => {
    try {
      const sb = supabase as any;
      const typeLabel = (t: string) => ALL_EVENT_TYPES.find(et => et.id === t)?.label || t;
      const dayEvents = getEventsForDate(date).slice().sort((x, y) => new Date(x.start_date).getTime() - new Date(y.start_date).getTime());
      // tasks due that day (also the completed ones, so the report shows what was done)
      const d0 = new Date(date.getFullYear(), date.getMonth(), date.getDate());
      const d1 = new Date(d0.getTime() + 864e5);
      const { data: tRows } = await sb.from('tasks')
        .select('id, title, priority, completed_at, status, board_id, assigned_to, due_date, is_template, is_archived')
        .gte('due_date', d0.toISOString()).lt('due_date', d1.toISOString())
        .or(await myTaskFilter(profile!.id))
        .order('due_date', { ascending: true });
      const tasks = ((tRows || []) as any[]).filter(t => !t.is_template && !t.is_archived);
      const boardIds = [...new Set(tasks.map(t => t.board_id).filter(Boolean))];
      const ownerIds = [...new Set(tasks.map(t => t.assigned_to).filter(Boolean))];
      const [{ data: boards }, { data: owners }, { data: cols }] = await Promise.all([
        boardIds.length ? sb.from('task_boards').select('id, name').in('id', boardIds) : Promise.resolve({ data: [] }),
        ownerIds.length ? sb.from('profiles').select('id, name, display_name').in('id', ownerIds) : Promise.resolve({ data: [] }),
        boardIds.length ? sb.from('task_board_columns').select('id, title, board_id').in('board_id', boardIds) : Promise.resolve({ data: [] }),
      ]);
      const boardName = (id: string) => (boards || []).find((x: any) => x.id === id)?.name;
      const ownerName = (id: string) => { const p = (owners || []).find((x: any) => x.id === id); return p ? (p.display_name || p.name) : ''; };
      const colTitle = (id: string) => (cols || []).find((x: any) => x.id === id)?.title || id || '';
      const ok = openDayReport({
        date,
        person: { name: profile?.display_name || profile?.name || 'Usuário', avatar: profile?.avatar_url },
        events: dayEvents.map(e => ({
          start: new Date(e.start_date), end: e.end_date ? new Date(e.end_date) : null, allDay: e.all_day, title: e.title,
          sub: [e.description?.split('\n')[0], typeLabel(e.event_type), e.meeting_link || (e as any).video_room ? 'Online' : null].filter(Boolean).slice(0, 2).join(' · '),
          people: (e.participants?.length || 0) + 1,
        })),
        tasks: tasks.map(t => ({
          title: t.title, sub: boardName(t.board_id) ? `Mural ${boardName(t.board_id)}` : undefined,
          owner: ownerName(t.assigned_to), priority: t.priority, done: !!t.completed_at,
          doing: /andamento|progresso|fazendo|doing|revis/i.test(colTitle(t.status)),
        })),
        generatedBy: profile?.display_name || profile?.name || 'ewvon',
      });
      if (!ok) toast.error('Permita pop-ups para gerar o relatório');
      else toast.success('Relatório aberto para salvar em PDF');
    } catch (e) {
      console.error(e);
      toast.error('Erro ao gerar relatório');
    }
  };

  // Check if a specific user is busy at a given hour - uses all events (not filtered)
  const [allEventsForSchedule, setAllEventsForSchedule] = useState<CalendarEvent[]>([]);
  const [allTasksForSchedule, setAllTasksForSchedule] = useState<TaskDeadline[]>([]);

  // Fetch ALL events/tasks for meeting schedule availability (not just the user's)
  useEffect(() => {
    const fetchAll = async () => {
      const start = startOfMonth(subMonths(currentMonth, 1));
      const end = endOfMonth(addMonths(currentMonth, 1));
      const { data: evData } = await supabase.from('calendar_events').select('*')
        .gte('start_date', start.toISOString()).lte('start_date', end.toISOString());
      
      const eventIds = (evData || []).map(e => e.id);
      let pMap: Record<string, Participant[]> = {};
      if (eventIds.length > 0) {
        const { data: parts } = await supabase.from('meeting_participants').select('*').in('event_id', eventIds);
        if (parts) {
          const pIds = [...new Set(parts.map(p => p.profile_id))];
          const { data: profiles } = pIds.length > 0 ? await supabase.from('profiles').select('id, name, display_name, avatar_url').in('id', pIds) : { data: [] };
          const profMap = new Map((profiles || []).map(p => [p.id, p]));
          for (const p of parts) {
            if (!pMap[p.event_id]) pMap[p.event_id] = [];
            pMap[p.event_id].push({ ...p, profile: profMap.get(p.profile_id) } as Participant);
          }
        }
      }
      setAllEventsForSchedule((evData || []).map(e => ({ ...e, participants: pMap[e.id] || [] })) as CalendarEvent[]);
      
      const { data: taskData } = await supabase.from('tasks')
        .select('id, title, due_date, priority, task_number, status, completed_at, assigned_to')
        .not('due_date', 'is', null)
        .gte('due_date', start.toISOString()).lte('due_date', end.toISOString());
      setAllTasksForSchedule((taskData || []) as any[]);
    };
    if (showCreatePage === 'meeting') fetchAll();
  }, [showCreatePage, currentMonth]);

  const isUserBusyAtHour = (userId: string | undefined, profileId: string | undefined, date: string, hour: number) => {
    const dateObj = new Date(`${date}T${hour.toString().padStart(2, '0')}:00:00`);
    // Check calendar events from ALL events
    const eventBusy = allEventsForSchedule.some(e => {
      const isParticipant = e.participants?.some(p => p.profile_id === profileId);
      const isCreator = allUsers.find(u => u.id === profileId)?.user_id === e.created_by;
      const isMyEvent = e.created_by === userId;
      if (!isParticipant && !isCreator && !isMyEvent) return false;
      const eStart = new Date(e.start_date);
      const eEnd = e.end_date ? new Date(e.end_date) : new Date(eStart.getTime() + 60 * 60 * 1000);
      return dateObj >= eStart && dateObj < eEnd;
    });
    if (eventBusy) return true;
    // Check tasks assigned to THIS specific user
    const taskBusy = allTasksForSchedule.some(t => {
      if ((t as any).completed_at) return false;
      if ((t as any).assigned_to !== profileId) return false;
      const tDate = new Date(t.due_date);
      if (!isSameDay(tDate, dateObj) || tDate.getHours() !== hour) return false;
      return true;
    });
    return taskBusy;
  };

  // Meeting schedule navigation
  const scheduleWeekStart = useMemo(() => startOfWeek(meetingScheduleDate, { weekStartsOn: 1 }), [meetingScheduleDate]);
  const scheduleWeekDays = useMemo(() => eachDayOfInterval({ start: scheduleWeekStart, end: addDays(scheduleWeekStart, 6) }), [scheduleWeekStart]);
  // Filter to only weekdays (Mon-Fri) for meeting scheduling
  const scheduleBusinessDays = scheduleWeekDays.filter(d => d.getDay() !== 0 && d.getDay() !== 6);

  if (loading) {
    return (
      <div className="flex flex-col h-full p-4 space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-6 w-40 rounded-md" />
          <Skeleton className="h-9 w-24 rounded-lg" />
        </div>
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: 35 }).map((_, i) => (
            <div key={i} className="glass-shimmer rounded-lg h-14 w-full" />
          ))}
        </div>
      </div>
    );
  }

  // ========== FULL PAGE CREATE/EDIT ==========
  if (showCreatePage) {
    const isMeeting = showCreatePage === 'meeting';
    return (
      <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="flex flex-col h-full">
        <div className="flex items-center gap-2 p-4 border-b border-border bg-background">
          <Button variant="ghost" size="icon" onClick={handleBack}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex-1">
            <h2 className="font-semibold text-foreground">
              {editingEvent ? 'Editar' : 'Nova'} {isMeeting ? 'Reunião' : 'Evento'}
              {isMeeting && meetingType === 'ewvor' && !editingEvent && (
                <Badge variant="secondary" className="ml-2 text-[10px]">Videochamada ewvon</Badge>
              )}
              {isMeeting && meetingType === 'external' && !editingEvent && (
                <Badge variant="outline" className="ml-2 text-[10px]">Link Externo</Badge>
              )}
            </h2>
          </div>
          <Button variant="outline" onClick={handleBack}>Cancelar</Button>
          <Button onClick={handleSave} disabled={savingConference} className="gap-1">
            {savingConference ? (
              <span className="animate-spin h-4 w-4 border-2 border-current border-t-transparent rounded-full" />
            ) : isMeeting ? <Video className="h-4 w-4" /> : null}
            {editingEvent ? 'Salvar' : isMeeting ? 'Agendar' : 'Criar'}
          </Button>
        </div>

        <ScrollArea className="flex-1">
          {isMeeting ? (
            /* =================== MEETING FORM - FULL WIDTH LAYOUT =================== */
            <div className="h-full">
              {/* Title - full width */}
              <div className="px-4 md:px-6 pt-4 md:pt-6 pb-2">
                <Input
                  value={title}
                  onChange={e => { setTitle(e.target.value); setHasUnsavedChanges(true); }}
                  placeholder="Adicionar título da reunião"
                  className="text-xl md:text-2xl font-semibold border-0 border-b-2 border-border rounded-none px-0 focus-visible:ring-0 focus-visible:border-primary h-auto py-2"
                />
              </div>

              <div className={cn('gap-0', isMobile ? 'flex flex-col' : 'flex h-[calc(100vh-180px)]')}>
                {/* Left side - Form */}
                <div className={cn('space-y-5 overflow-y-auto p-4 md:p-6', isMobile ? 'w-full' : 'w-[420px] flex-shrink-0 border-r border-border')}>
                  {/* Date and time */}
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Clock className="h-4 w-4" />
                      <span>Horário</span>
                    </div>
                    <div className="pl-6 space-y-3">
                      <div className="flex items-center gap-2">
                        <Checkbox id="allDay" checked={allDay} onCheckedChange={(c) => { setAllDay(!!c); setHasUnsavedChanges(true); }} />
                        <Label htmlFor="allDay" className="text-sm cursor-pointer">Dia inteiro</Label>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <Label className="text-xs text-muted-foreground">Data Início</Label>
                          <Input type="date" value={startDate} onChange={e => { setStartDate(e.target.value); if (!endDate) setEndDate(e.target.value); setHasUnsavedChanges(true); }} className="h-9" />
                        </div>
                        {!allDay && (
                          <div className="space-y-1">
                            <Label className="text-xs text-muted-foreground">Hora</Label>
                            <Input type="time" value={startTime} onChange={e => { setStartTime(e.target.value); setHasUnsavedChanges(true); }} className="h-9" />
                          </div>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <Label className="text-xs text-muted-foreground">Data Fim</Label>
                          <Input type="date" value={endDate} onChange={e => { setEndDate(e.target.value); setHasUnsavedChanges(true); }} className="h-9" />
                        </div>
                        {!allDay && (
                          <div className="space-y-1">
                            <Label className="text-xs text-muted-foreground">Hora</Label>
                            <Input type="time" value={endTime} onChange={e => { setEndTime(e.target.value); setHasUnsavedChanges(true); }} className="h-9" />
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {isMeeting && whereOn ? (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <MapPin className="h-4 w-4" />
                        <span>Onde vai ser</span>
                      </div>
                      <div className="pl-6">
                        <MeetingWherePicker value={where} onChange={(w) => { setWhere(w); setHasUnsavedChanges(true); }}
                          start={startDate && !allDay ? new Date(`${startDate}T${startTime}:00`).toISOString() : null}
                          end={endDate && !allDay ? new Date(`${endDate}T${endTime}:00`).toISOString() : null}
                          ignoreBookingId={(editingEvent as any)?.booking_id || null} />
                      </div>
                    </div>
                  ) : <>
                  {/* Meeting link - only for external meetings */}
                  {meetingType !== 'ewvor' && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Link2 className="h-4 w-4" />
                        <span>Link da reunião</span>
                      </div>
                      <div className="pl-6">
                        <Input value={meetingLink} onChange={e => { setMeetingLink(e.target.value); setHasUnsavedChanges(true); }} placeholder="https://meet.google.com/..." className="h-9" />
                      </div>
                    </div>
                  )}
                  {meetingType === 'ewvor' && !editingEvent && (
                    <div className="pl-6">
                      <div className="flex items-center gap-2 p-3 rounded-lg bg-primary/5 border border-primary/20">
                        <MonitorPlay className="h-4 w-4 text-primary flex-shrink-0" />
                        <p className="text-xs text-muted-foreground">
                          Na hora da reunião, você e os participantes entram pelo botão “Entrar na chamada”, sem sair do ewvon e sem custo por minuto.
                        </p>
                      </div>
                    </div>
                  )}

                  </>}

                  {/* Description */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Edit className="h-4 w-4" />
                      <span>Descrição</span>
                    </div>
                    <div className="pl-6">
                      <Textarea value={description} onChange={e => { setDescription(e.target.value); setHasUnsavedChanges(true); }} placeholder="Pauta da reunião..." rows={3} />
                    </div>
                  </div>

                  {/* Participants */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Users className="h-4 w-4" />
                      <span>Participantes</span>
                      {selectedParticipants.length > 0 && (
                        <Badge variant="secondary" className="text-[10px]">{selectedParticipants.length}</Badge>
                      )}
                    </div>
                    <div className="pl-6">
                      <div className="border border-border rounded-lg max-h-[200px] overflow-y-auto">
                        {allUsers.filter(u => u.user_id !== user?.id).map(u => (
                          <label key={u.id} className={cn(
                            'flex items-center gap-3 px-3 py-2 cursor-pointer transition-colors border-b border-border last:border-0',
                            selectedParticipants.includes(u.id) ? 'bg-primary/5' : 'hover:bg-muted/50'
                          )}>
                            <Checkbox checked={selectedParticipants.includes(u.id)} onCheckedChange={() => toggleParticipant(u.id)} />
                            <Avatar className="h-7 w-7">
                              <AvatarImage src={u.avatar_url || ''} />
                              <AvatarFallback className="text-[9px] bg-primary text-primary-foreground">{getInitials(u.display_name || u.name)}</AvatarFallback>
                            </Avatar>
                            <span className="text-sm truncate">{u.display_name || u.name}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Color */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <CalendarIcon className="h-4 w-4" />
                      <span>Cor</span>
                    </div>
                    <div className="pl-6 flex gap-2 flex-wrap">
                      {EVENT_COLORS.map(c => (
                        <button key={c} onClick={() => { setColor(c); setHasUnsavedChanges(true); }}
                          className={cn('w-7 h-7 rounded-full border-2 transition-all', color === c ? 'border-foreground ring-2 ring-primary/30' : 'border-transparent')}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                {/* Right side - Availability Grid (always visible) */}
                <div className={cn('flex-1 overflow-hidden flex flex-col', isMobile ? 'border-t border-border' : '')}>
                  <div className="bg-muted/30 px-4 py-3 border-b border-border">
                    <h3 className="text-sm font-semibold">Disponibilidade de Horários</h3>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      {selectedParticipants.length > 0 
                        ? `${selectedParticipants.length} participante(s) selecionado(s)` 
                        : 'Selecione participantes para verificar disponibilidade'}
                    </p>
                  </div>
                  
                  <div className="flex-1 overflow-auto p-3">
                    <div className="flex items-center justify-between mb-3">
                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setMeetingScheduleDate(prev => addDays(prev, -7))}>
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <span className="text-xs font-medium">
                        {format(scheduleWeekStart, 'dd MMM', { locale: ptBR })} - {format(addDays(scheduleWeekStart, 6), 'dd MMM', { locale: ptBR })}
                      </span>
                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setMeetingScheduleDate(prev => addDays(prev, 7))}>
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>

                    {/* Day headers */}
                    <div className="overflow-x-auto">
                      <div className="grid gap-1" style={{ gridTemplateColumns: `50px repeat(${scheduleBusinessDays.length}, minmax(70px, 1fr))` }}>
                        <div />
                        {scheduleBusinessDays.map(day => (
                          <div key={day.toISOString()} className="text-center">
                            <p className="text-[9px] text-muted-foreground uppercase">{format(day, 'EEE', { locale: ptBR })}</p>
                            <p className={cn(
                              'text-sm font-bold mx-auto w-7 h-7 rounded-full flex items-center justify-center',
                              isToday(day) ? 'bg-primary text-primary-foreground' : ''
                            )}>
                              {format(day, 'd')}
                            </p>
                          </div>
                        ))}

                        {/* Time slots */}
                        {WORK_HOURS.map(hour => {
                          const timeStr = `${hour.toString().padStart(2, '0')}:00`;
                          return (
                            <React.Fragment key={hour}>
                              <div className="text-[10px] text-muted-foreground py-1 text-right pr-1">{timeStr}</div>
                              {scheduleBusinessDays.map(day => {
                                const dateStr = format(day, 'yyyy-MM-dd');
                                const myBusy = isUserBusyAtHour(user?.id, profile?.id, dateStr, hour);
                                // Only show busy for participants that are currently selected
                                const anyParticipantBusy = selectedParticipants.some(pid => {
                                  const u = allUsers.find(u => u.id === pid);
                                  return isUserBusyAtHour(u?.user_id, pid, dateStr, hour);
                                });
                                const isBusy = myBusy || anyParticipantBusy;
                                const isSelected = startDate === dateStr && startTime === timeStr;

                                return (
                                  <div key={day.toISOString()} className="flex justify-center py-0.5">
                                    {isBusy ? (
                                      <div className="w-full text-center text-[10px] text-destructive/60 bg-destructive/5 rounded py-1 font-medium">
                                        Ocupado
                                      </div>
                                    ) : (
                                      <button
                                        onClick={() => {
                                          setStartDate(dateStr);
                                          setStartTime(timeStr);
                                          setEndDate(dateStr);
                                          setEndTime(`${(hour + 1).toString().padStart(2, '0')}:00`);
                                          setHasUnsavedChanges(true);
                                        }}
                                        className={cn(
                                          'text-[10px] font-medium px-2 py-1 rounded-md transition-all w-full',
                                          isSelected
                                            ? 'bg-primary text-primary-foreground'
                                            : 'bg-primary/10 text-primary hover:bg-primary/20'
                                        )}
                                      >
                                        {timeStr}
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </React.Fragment>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* =================== EVENT FORM (unchanged) =================== */
            <div className="max-w-2xl mx-auto p-4 md:p-6 space-y-5">
              <div className="space-y-2">
                <Label>Título *</Label>
                <Input value={title} onChange={e => { setTitle(e.target.value); setHasUnsavedChanges(true); }} placeholder="Título do evento" className="text-lg" />
              </div>
              <div className="space-y-2">
                <Label>Descrição</Label>
                <Textarea value={description} onChange={e => { setDescription(e.target.value); setHasUnsavedChanges(true); }} placeholder="Descrição opcional" rows={3} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label>Tipo</Label>
                  <Select value={eventType} onValueChange={v => { setEventType(v); setHasUnsavedChanges(true); }}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {EVENT_TYPES_FOR_CREATE.map(t => (
                        <SelectItem key={t.id} value={t.id}>{t.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Lembrete (min)</Label>
                  <Input type="number" value={reminderMinutes} onChange={e => { setReminderMinutes(e.target.value); setHasUnsavedChanges(true); }} placeholder="Ex: 15" />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox id="allDay2" checked={allDay} onCheckedChange={(c) => { setAllDay(!!c); setHasUnsavedChanges(true); }} />
                <Label htmlFor="allDay2" className="text-sm cursor-pointer">Dia inteiro</Label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label>Data Início *</Label>
                  <Input type="date" value={startDate} onChange={e => { setStartDate(e.target.value); if (!endDate) setEndDate(e.target.value); setHasUnsavedChanges(true); }} />
                </div>
                {!allDay && <div className="space-y-2"><Label>Hora Início</Label><Input type="time" value={startTime} onChange={e => { setStartTime(e.target.value); setHasUnsavedChanges(true); }} /></div>}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2"><Label>Data Fim</Label><Input type="date" value={endDate} onChange={e => { setEndDate(e.target.value); setHasUnsavedChanges(true); }} /></div>
                {!allDay && <div className="space-y-2"><Label>Hora Fim</Label><Input type="time" value={endTime} onChange={e => { setEndTime(e.target.value); setHasUnsavedChanges(true); }} /></div>}
              </div>
              <div className="space-y-2">
                <Label>Cor</Label>
                <div className="flex gap-2 flex-wrap">
                  {EVENT_COLORS.map(c => (
                    <button key={c} onClick={() => { setColor(c); setHasUnsavedChanges(true); }}
                      className={cn('w-7 h-7 rounded-full border-2 transition-all', color === c ? 'border-foreground ring-2 ring-primary/30' : 'border-transparent')}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}
        </ScrollArea>
      </motion.div>
    );
  }

  // ========== MEETING TYPE SELECTOR ==========
  if (showMeetingTypeSelector) {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col h-full items-center justify-center p-6">
        <div className="max-w-md w-full space-y-6">
          <div className="text-center space-y-2">
            <Video className="h-10 w-10 mx-auto text-primary" />
            <h2 className="text-xl font-bold text-foreground">Agendar Reunião</h2>
            <p className="text-sm text-muted-foreground">Escolha o tipo de reunião:</p>
          </div>

          <div className="grid gap-3">
            {/* Option 1: Google Meet / Manual Link */}
            <button
              onClick={() => openCreateMeeting(selectedDate, 'external')}
              className="flex items-start gap-4 p-4 rounded-xl border-2 border-border hover:border-primary/50 hover:bg-primary/5 transition-all text-left group"
            >
              <div className="h-10 w-10 rounded-lg bg-muted flex items-center justify-center flex-shrink-0 group-hover:bg-primary/10">
                <Link2 className="h-5 w-5 text-muted-foreground group-hover:text-primary" />
              </div>
              <div>
                <p className="font-semibold text-foreground">Google Meet ou Link Manual</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Cole um link externo (Google Meet, Zoom, Teams, etc.)
                </p>
              </div>
            </button>

            {/* Option 2: ewvon's own video call — Empresarial plan */}
            <button
              onClick={() => (videoAllowed ? openCreateMeeting(selectedDate, 'ewvor') : openVideoInfo())}
              className={`flex items-start gap-4 p-4 rounded-xl border-2 border-border transition-all text-left group ${videoAllowed ? 'hover:border-primary/50 hover:bg-primary/5' : 'opacity-70'}`}
            >
              <div className="h-10 w-10 rounded-lg bg-muted flex items-center justify-center flex-shrink-0 group-hover:bg-primary/10">
                <MonitorPlay className="h-5 w-5 text-muted-foreground group-hover:text-primary" />
              </div>
              <div>
                <p className="font-semibold text-foreground">Videochamada ewvon</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {videoAllowed ? 'Sala de vídeo privada dentro do ewvon, com câmera, áudio e compartilhamento de tela' : 'Disponível no plano Empresarial'}
                </p>
                <span role="link" tabIndex={0} onClick={(e) => { e.stopPropagation(); openVideoInfo(); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); openVideoInfo(); } }} className="mt-1 inline-block text-xs font-medium text-primary underline-offset-2 hover:underline">Saiba mais</span>
              </div>
            </button>
          </div>

          <Button variant="outline" className="w-full" onClick={() => setShowMeetingTypeSelector(false)}>
            Cancelar
          </Button>
        </div>
      </motion.div>
    );
  }

  // ========== MAIN CALENDAR VIEW ==========
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="ewvon-calendar-shell flex flex-col h-full min-h-0 overflow-hidden">
      <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as any)} className="flex flex-col flex-1 min-h-0 overflow-hidden">
        <div className="ewvon-calendar-header flex flex-wrap items-center justify-end gap-3 px-4 py-2 border-b border-border/70 flex-shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            {myInvites.length > 0 && (
              <Badge variant="destructive" className="gap-1"><Bell className="h-3 w-3" /> {myInvites.length} convite(s)</Badge>
            )}
            <Button variant="outline" size="sm" onClick={goToToday} className="ewvon-calendar-action">Hoje</Button>
            <CalendarFeedButton className="ewvon-calendar-action" />
            <BookingPageButton className="ewvon-calendar-action" />
            <Button variant="outline" size="sm" onClick={() => handleMeetingButtonClick(selectedDate)} className="gap-1 ewvon-calendar-action">
              <Video className="h-3.5 w-3.5" /> Reunião
            </Button>
            <Button size="sm" onClick={() => openCreateEvent(selectedDate)} className="gap-1 ewvon-calendar-action ewvon-calendar-action-primary">
              <Plus className="h-3.5 w-3.5" /> Evento
            </Button>
          </div>
        </div>

        {/* MONTH VIEW */}
        <TabsContent value="month" className="flex-1 overflow-hidden mt-0 p-4">
          <div className={cn('h-full', isMobile ? 'overflow-y-auto space-y-3' : 'flex gap-4')}>
            <div className={cn(isMobile ? 'w-full' : 'flex-1 flex flex-col')}>
              {isMobile ? (
                <div className="flex items-center justify-between mb-2">
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => navigateMonth(-1)}><ChevronLeft className="h-4 w-4" /></Button>
                  <button onClick={goToToday} className="text-sm font-semibold text-foreground hover:text-primary transition-colors cursor-pointer capitalize">
                    {format(currentMonth, 'MMMM yyyy', { locale: ptBR })}
                  </button>
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => navigateMonth(1)}><ChevronRight className="h-4 w-4" /></Button>
                </div>
              ) : (
                <div className="cm-nav">
                  <span className="cm-title">{format(currentMonth, 'MMMM yyyy', { locale: ptBR })}</span>
                  <span className="cm-navbtns">
                    <button type="button" className="cm-rb" aria-label="Mês anterior" onClick={() => navigateMonth(-1)}><ChevronLeft className="h-4 w-4" /></button>
                    <button type="button" className="cm-rb" aria-label="Próximo mês" onClick={() => navigateMonth(1)}><ChevronRight className="h-4 w-4" /></button>
                  </span>
                </div>
              )}
              {!isMobile ? (
                <div className="cm-wrap">
                  <div className="cm-dows">{['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((d) => <span key={d}>{d}</span>)}</div>
                  <div className="cm-grid" style={{ gridTemplateRows: `repeat(${Math.ceil(monthDays.length / 7)}, minmax(0, 1fr))` }}>
                    {monthDays.map((day) => {
                      const dayEvents = getEventsForDate(day);
                      const dayTasks = getTasksForDate(day);
                      const items = [
                        ...dayEvents.map((e) => ({ k: 'e' + e.id, t: e.title, c: e.color || '#3e63dd', time: e.all_day ? null : format(new Date(e.start_date), 'HH:mm') })),
                        ...dayTasks.map((t) => ({ k: 't' + t.id, t: t.title, c: PRI_HEX[t.priority] || '#8b8d98', time: null as string | null })),
                      ];
                      const seen = new Set<string>();
                      const people: { id: string; name: string; avatar: string | null }[] = [];
                      const addP = (id?: string | null, name?: string | null, avatar?: string | null) => { if (!id || seen.has(id)) return; seen.add(id); people.push({ id, name: name || 'Pessoa', avatar: avatar || null }); };
                      for (const e of dayEvents) for (const pt of e.participants || []) addP(pt.profile_id, pt.profile?.display_name || pt.profile?.name, pt.profile?.avatar_url);
                      for (const t of dayTasks) { const u = allUsers.find((x) => x.id === t.assigned_to); if (u) addP(u.id, u.display_name || u.name, u.avatar_url); }
                      const isCurrentMonth = isSameMonth(day, currentMonth);
                      return (
                        <button key={day.toISOString()} type="button" onClick={() => setSelectedDate(day)} aria-pressed={isSameDay(day, selectedDate)}
                          className={cn('cm-day', !isCurrentMonth && 'out', items.length > 0 && 'has', isToday(day) && 'today', isSameDay(day, selectedDate) && 'sel')}>
                          <span className="cm-top">
                            <span className="cm-num">{format(day, 'd')}</span>
                            {people.length ? (
                              <span className="cm-stack">
                                {people.slice(0, 3).map((pp) => <span key={pp.id} className="cm-av" title={pp.name}>{pp.avatar ? <img src={pp.avatar} alt="" loading="lazy" /> : pp.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()}</span>)}
                                {people.length > 3 ? <span className="cm-stack-n">+{people.length - 3}</span> : null}
                              </span>
                            ) : null}
                          </span>
                          {items.slice(0, 2).map((it) => <span key={it.k} className="cm-ev"><i style={{ background: it.c }} />{it.time ? <b>{it.time}</b> : null}<span>{it.t}</span></span>)}
                          {items.length > 2 ? <span className="cm-more">+{items.length - 2} mais</span> : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (<>
              <div className="grid grid-cols-7 gap-px mb-px">
                {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map(d => (
                  <div key={d} className="text-center text-[10px] font-medium text-muted-foreground py-1">{d}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-px bg-border/70 rounded-md overflow-hidden flex-1 border border-border/70">
                {monthDays.map(day => {
                  const dayEvents = getEventsForDate(day);
                  const dayTasks = getTasksForDate(day);
                  const allDayEvents = getAllDayEventsForDate(day);
                  const isCurrentMonth = isSameMonth(day, currentMonth);
                  const isSelected = isSameDay(day, selectedDate);
                  const isTodayDate = isToday(day);
                  const hasItems = dayEvents.length > 0 || dayTasks.length > 0;

                  return (
                    <button key={day.toISOString()} onClick={() => setSelectedDate(day)}
                      className={cn(
                        'p-0.5 flex flex-col items-center relative transition-colors',
                        isMobile ? 'min-h-[44px]' : 'min-h-[48px]',
                        isCurrentMonth ? 'bg-background' : 'bg-muted/30',
                        isSelected && 'ring-2 ring-primary ring-inset',
                        isTodayDate && 'bg-primary/5',
                      )}
                      style={allDayEvents.length > 0 ? { boxShadow: `inset 0 0 0 2px ${allDayEvents[0].color}` } : undefined}
                    >
                      <span className={cn(
                        'text-[10px] md:text-xs font-medium w-5 h-5 md:w-6 md:h-6 flex items-center justify-center rounded-full',
                        isTodayDate && 'bg-primary text-primary-foreground',
                        !isCurrentMonth && 'text-muted-foreground/50',
                      )}>{format(day, 'd')}</span>
                      <div className="flex gap-0.5 flex-wrap justify-center mt-px">
                        {dayEvents.slice(0, 3).map((e, i) => (
                          <span key={i} className="w-1 h-1 md:w-1.5 md:h-1.5 rounded-full" style={{ backgroundColor: e.color }} />
                        ))}
                        {dayTasks.slice(0, 2).map((t, i) => (
                          <span key={`t${i}`} className={cn('w-1 h-1 md:w-1.5 md:h-1.5 rounded-full', priorityColors[t.priority])} />
                        ))}
                      </div>
                      {hasItems && dayEvents.length + dayTasks.length > 3 && (
                        <span className="text-[7px] text-muted-foreground leading-none">+{dayEvents.length + dayTasks.length - 3}</span>
                      )}
                    </button>
                  );
                })}
              </div>
              </>)}
            </div>

            {/* Right panel */}
            <div className={cn(isMobile ? 'w-full' : 'w-[320px] flex-shrink-0 overflow-y-auto')}>
              <Card className="h-full">
                <CardHeader className="pb-2 pt-3 px-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <CalendarIcon className="h-3.5 w-3.5 text-primary" />
                      {format(selectedDate, "dd 'de' MMMM", { locale: ptBR })}
                    </CardTitle>
                    <Button variant="ghost" size="icon" className="h-7 w-7" title="Relatório do dia" onClick={() => generateDailyReport(selectedDate)}>
                      <FileDown className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="px-3 pb-3">
                  {selectedDateEvents.length === 0 && selectedDateTasks.length === 0 ? (
                    <div className="text-center py-6 text-muted-foreground">
                      <CalendarIcon className="h-6 w-6 mx-auto mb-1.5 opacity-50" />
                      <p className="text-xs">Nenhum evento</p>
                      <Button variant="link" size="sm" onClick={() => openCreateEvent(selectedDate)} className="mt-1 text-xs h-auto p-0">Criar evento</Button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {selectedDateEvents.map(event => (
                        <div key={event.id} className="flex items-start gap-2 p-2 rounded-lg border border-border hover:bg-muted/50 transition-colors">
                          <div className="w-2.5 h-2.5 rounded-full mt-1.5 flex-shrink-0" style={{ backgroundColor: event.color }} />
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-xs">{event.title}</p>
                            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                              <Badge variant="outline" className="text-[9px] h-4">{ALL_EVENT_TYPES.find(t => t.id === event.event_type)?.label}</Badge>
                              {!event.all_day && (
                                <span className="text-[9px] text-muted-foreground flex items-center gap-0.5">
                                  <Clock className="h-2.5 w-2.5" />
                                  {format(new Date(event.start_date), 'HH:mm')}
                                  {event.end_date && ` - ${format(new Date(event.end_date), 'HH:mm')}`}
                                </span>
                              )}
                              {event.all_day && <Badge variant="secondary" className="text-[9px] h-4">Dia inteiro</Badge>}
                              {(event as any).video_room ? (
                                <button type="button" onClick={e => { e.stopPropagation(); openVideoCall(event.id, event.title); }}
                                  className="inline-flex items-center gap-1 text-[10px] font-medium text-primary-foreground bg-primary hover:bg-primary/90 rounded px-2 py-0.5 transition-colors">
                                  <Video className="h-2.5 w-2.5" /> Entrar na chamada
                                </button>
                              ) : event.meeting_link && (
                                <a href={event.meeting_link} target="_blank" rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[10px] font-medium text-primary-foreground bg-primary hover:bg-primary/90 rounded px-2 py-0.5 transition-colors"
                                  onClick={e => e.stopPropagation()}>
                                  <ExternalLink className="h-2.5 w-2.5" /> Entrar na reunião
                                </a>
                              )}
                              {(event as any).location ? (
                                <span className="inline-flex items-center gap-0.5 text-[9px] text-muted-foreground">
                                  {(event as any).booking_id ? <DoorOpen className="h-2.5 w-2.5" /> : <MapPin className="h-2.5 w-2.5" />}{(event as any).location}
                                </span>
                              ) : null}
                            </div>
                            {event.participants && event.participants.length > 0 && (
                              <div className="flex items-center gap-1 mt-1">
                                <Users className="h-2.5 w-2.5 text-muted-foreground" />
                                <div className="flex -space-x-1">
                                  {event.participants.slice(0, 3).map(p => (
                                    <Avatar key={p.id} className="h-4 w-4 ring-1 ring-background">
                                      <AvatarImage src={p.profile?.avatar_url || ''} />
                                      <AvatarFallback className="text-[6px] bg-primary text-primary-foreground">{getInitials(p.profile?.display_name || p.profile?.name || 'U')}</AvatarFallback>
                                    </Avatar>
                                  ))}
                                </div>
                                {event.participants.length > 3 && <span className="text-[9px] text-muted-foreground">+{event.participants.length - 3}</span>}
                              </div>
                            )}
                            {event.participants?.some(p => p.profile_id === profile?.id && p.status === 'pending') && (
                              <div className="flex gap-1 mt-1.5">
                                <Button size="sm" className="h-5 text-[10px] px-2" onClick={() => handleRespondInvite(event.id, 'accepted')}>Aceitar</Button>
                                <Button size="sm" variant="outline" className="h-5 text-[10px] px-2" onClick={() => handleRespondInvite(event.id, 'declined')}>Recusar</Button>
                              </div>
                            )}
                          </div>
                          {minutesOn && (event.event_type === 'meeting' || (event.participants?.length ?? 0) > 0) && (event.created_by === user?.id || event.participants?.some(p => p.profile_id === profile?.id)) ? <MinutesButton onClick={() => setMinutesFor({ id: event.id, title: event.title })} /> : null}
                          {event.created_by === user?.id && (
                            <div className="flex gap-0.5">
                              <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => openEdit(event)}><Edit className="h-3 w-3" /></Button>
                              <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive" onClick={() => handleDelete(event.id)}><Trash2 className="h-3 w-3" /></Button>
                            </div>
                          )}
                        </div>
                      ))}
                      {selectedDateTasks.map(task => (
                        <div key={task.id} className="flex items-start gap-2 p-2 rounded-lg border border-border bg-muted/30">
                          <ListTodo className="h-3.5 w-3.5 text-muted-foreground mt-0.5 flex-shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-xs">#{task.task_number} {task.title}</p>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <Badge className={cn('text-[9px] h-4 text-white', priorityColors[task.priority])}>
                                {task.priority === 'urgent' ? 'Urgente' : task.priority === 'high' ? 'Alta' : task.priority === 'medium' ? 'Média' : 'Baixa'}
                              </Badge>
                              <span className="text-[9px] text-muted-foreground flex items-center gap-0.5">
                                <Clock className="h-2.5 w-2.5" /> {format(new Date(task.due_date), 'HH:mm')}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {myInvites.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-border">
                      <p className="text-xs font-medium text-muted-foreground mb-2 flex items-center gap-1">
                        <Bell className="h-3 w-3 text-orange-500" /> Convites Pendentes
                      </p>
                      <div className="space-y-1.5">
                        {myInvites.map(event => (
                          <div key={event.id} className="p-2 rounded-lg border border-border">
                            <p className="font-medium text-xs">{event.title}</p>
                            <p className="text-[9px] text-muted-foreground">{format(new Date(event.start_date), "dd/MM 'às' HH:mm", { locale: ptBR })}</p>
                            <div className="flex gap-1 mt-1">
                              <Button size="sm" className="h-5 text-[10px] px-2" onClick={() => handleRespondInvite(event.id, 'accepted')}>Aceitar</Button>
                              <Button size="sm" variant="outline" className="h-5 text-[10px] px-2" onClick={() => handleRespondInvite(event.id, 'declined')}>Recusar</Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        {/* WEEK VIEW */}
        <TabsContent value="week" className="flex-1 overflow-hidden mt-0 p-4">
          <div className="h-full flex flex-col">
            <div className="flex items-center justify-between mb-2 flex-shrink-0">
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => navigateWeek(-1)}><ChevronLeft className="h-4 w-4" /></Button>
              <button onClick={goToToday} className="text-sm font-semibold text-foreground hover:text-primary cursor-pointer">
                {format(weekStart, 'dd MMM', { locale: ptBR })} - {format(addDays(weekStart, 6), 'dd MMM yyyy', { locale: ptBR })}
              </button>
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => navigateWeek(1)}><ChevronRight className="h-4 w-4" /></Button>
            </div>
            <div className={cn('flex-1 overflow-y-auto', isMobile ? 'space-y-2' : '')}>
              {isMobile ? (
                weekDays.map(day => {
                  const dayEvents = getEventsForDate(day);
                  const dayTasks = getTasksForDate(day);
                  const isTodayDate = isToday(day);
                  return (
                    <div key={day.toISOString()} className={cn('rounded-md border border-border/70 p-2.5', isTodayDate && 'bg-primary/5 border-primary/70')}>
                      <div className="flex items-center gap-2 mb-2">
                        <span className={cn('text-sm font-bold w-7 h-7 rounded-full flex items-center justify-center', isTodayDate ? 'bg-primary text-primary-foreground' : '')}>
                          {format(day, 'd')}
                        </span>
                        <span className="text-xs text-muted-foreground capitalize">{format(day, 'EEEE', { locale: ptBR })}</span>
                        <div className="flex-1" />
                        <Button variant="ghost" size="sm" className="h-6 text-[10px]" onClick={() => { setSelectedDate(day); setViewMode('day'); }}>Ver dia</Button>
                      </div>
                      {dayEvents.length === 0 && dayTasks.length === 0 ? (
                        <p className="text-xs text-muted-foreground pl-9">Nenhum evento</p>
                      ) : (
                        <div className="space-y-1.5 pl-9">
                          {dayEvents.map(e => (
                            <button key={e.id} onClick={() => openEdit(e)}
                              className="w-full text-left text-xs p-2.5 rounded-lg text-white font-medium flex items-center gap-2"
                              style={{ backgroundColor: e.color }}>
                              <div className="flex-1 min-w-0">
                                <p className="truncate">{e.title}</p>
                                {!e.all_day && <p className="text-[10px] opacity-80">{format(new Date(e.start_date), 'HH:mm')}{e.end_date && ` - ${format(new Date(e.end_date), 'HH:mm')}`}</p>}
                              </div>
                              {e.meeting_link && <Link2 className="h-3 w-3 flex-shrink-0" />}
                            </button>
                          ))}
                          {dayTasks.map(t => (
                            <div key={t.id} className="text-xs p-2.5 rounded-lg bg-muted flex items-center gap-2">
                              <ListTodo className="h-3.5 w-3.5 flex-shrink-0 text-muted-foreground" />
                              <div className="flex-1 min-w-0">
                                <p className="truncate">#{t.task_number} {t.title}</p>
                                <p className="text-[10px] text-muted-foreground">{format(new Date(t.due_date), 'HH:mm')}</p>
                              </div>
                              <Badge className={cn('text-[9px] h-4 text-white flex-shrink-0', priorityColors[t.priority])}>
                                {t.priority === 'urgent' ? 'Urg' : t.priority === 'high' ? 'Alta' : t.priority === 'medium' ? 'Méd' : 'Bx'}
                              </Badge>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                <div className="grid grid-cols-7 gap-2 h-full">
                  {weekDays.map(day => {
                    const dayEvents = getEventsForDate(day);
                    const dayTasks = getTasksForDate(day);
                    const isTodayDate = isToday(day);
                    return (
                      <div key={day.toISOString()} className={cn('rounded-md border border-border/70 p-2 overflow-y-auto', isTodayDate && 'bg-primary/5 border-primary/70')}>
                        <div className="text-center mb-1.5">
                          <p className="text-[10px] text-muted-foreground uppercase">{format(day, 'EEE', { locale: ptBR })}</p>
                          <button onClick={() => { setSelectedDate(day); setViewMode('day'); }}
                            className={cn('text-sm font-bold w-7 h-7 rounded-full flex items-center justify-center mx-auto', isTodayDate ? 'bg-primary text-primary-foreground' : 'hover:bg-muted')}>
                            {format(day, 'd')}
                          </button>
                        </div>
                        <div className="space-y-1">
                          {dayEvents.map(e => (
                            <button key={e.id} onClick={() => openEdit(e)}
                              className="w-full text-left text-[10px] p-1 rounded truncate text-white font-medium"
                              style={{ backgroundColor: e.color }}>
                              {!e.all_day && format(new Date(e.start_date), 'HH:mm') + ' '}{e.title}
                            </button>
                          ))}
                          {dayTasks.map(t => (
                            <div key={t.id} className="text-[10px] p-1 rounded bg-muted truncate">
                              <ListTodo className="h-2.5 w-2.5 inline mr-0.5" />#{t.task_number} {t.title}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </TabsContent>

        {/* DAY VIEW */}
        <TabsContent value="day" className="flex-1 overflow-hidden mt-0 p-4">
          <div className="h-full flex flex-col">
            <div className="flex items-center justify-between mb-2 flex-shrink-0">
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setSelectedDate(prev => addDays(prev, -1))}><ChevronLeft className="h-4 w-4" /></Button>
              <button onClick={goToToday} className="text-sm font-semibold text-foreground hover:text-primary cursor-pointer capitalize">
                {format(selectedDate, "EEEE, dd 'de' MMMM", { locale: ptBR })}
              </button>
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setSelectedDate(prev => addDays(prev, 1))}><ChevronRight className="h-4 w-4" /></Button>
            </div>

            {getAllDayEventsForDate(selectedDate).length > 0 && (
              <div className="mb-2 space-y-1 flex-shrink-0">
                <p className="text-[10px] font-medium text-muted-foreground">Dia inteiro</p>
                {getAllDayEventsForDate(selectedDate).map(e => (
                  <button key={e.id} onClick={() => openEdit(e)}
                    className="w-full text-left text-sm p-2.5 rounded-lg text-white font-medium flex items-center gap-2"
                    style={{ backgroundColor: e.color }}>
                    {e.title}
                    {e.participants && e.participants.length > 0 && (
                      <Badge variant="secondary" className="text-[9px] bg-white/20 text-white ml-auto">{e.participants.length}</Badge>
                    )}
                  </button>
                ))}
              </div>
            )}

            <div className="flex-1 overflow-y-auto">
              <div className="relative">
                {HOURS.map(hour => {
                  const hourEvents = getTimedEventsForDate(selectedDate).filter(e => getEventHour(e) === hour);
                  const hourTasks = taskDeadlines.filter(t => !t.completed_at && isSameDay(new Date(t.due_date), selectedDate) && new Date(t.due_date).getHours() === hour);
                  return (
                    <div key={hour} className="flex border-t border-border min-h-[52px]">
                      <div className={cn('flex-shrink-0 text-xs text-muted-foreground py-1 text-right pr-2', isMobile ? 'w-12' : 'w-14')}>
                        {`${hour.toString().padStart(2, '0')}:00`}
                      </div>
                      <div className="flex-1 relative py-0.5 space-y-0.5">
                        {hourEvents.map(e => (
                          <button key={e.id} onClick={() => openEdit(e)}
                            className="w-full text-left p-2 rounded-lg text-white font-medium flex items-center gap-2 text-sm"
                            style={{ backgroundColor: e.color }}>
                            <div className="flex-1 min-w-0">
                              <p className="truncate">{e.title}</p>
                              <p className="text-[10px] opacity-80">
                                {format(new Date(e.start_date), 'HH:mm')}{e.end_date && ` - ${format(new Date(e.end_date), 'HH:mm')}`}
                              </p>
                            </div>
                            {e.meeting_link && <Link2 className="h-3.5 w-3.5 flex-shrink-0" />}
                            {e.participants && e.participants.length > 0 && (
                              <Badge variant="secondary" className="text-[9px] bg-white/20 text-white flex-shrink-0">{e.participants.length}</Badge>
                            )}
                          </button>
                        ))}
                        {hourTasks.map(t => (
                          <div key={t.id} className="text-sm p-2 rounded-lg bg-muted flex items-center gap-2">
                            <ListTodo className="h-3.5 w-3.5 flex-shrink-0" />
                            <span className="truncate flex-1">#{t.task_number} {t.title}</span>
                            <span className="text-xs text-muted-foreground flex-shrink-0">{format(new Date(t.due_date), 'HH:mm')}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </TabsContent>
      </Tabs>
      <MeetingMinutesDialog kind="event" refId={minutesFor?.id || null} title={minutesFor?.title || ''} open={!!minutesFor} onOpenChange={(o) => { if (!o) setMinutesFor(null); }} />
    </motion.div>
  );
}
