import { ChatInsightsPanel, type InsightsMode } from '@/components/chat/ChatInsightsPanel';
import { SectorMark } from '@/components/sectors/SectorMark';
import { chatPreview } from '@/lib/stickers';
import { ChatTasksControl } from '@/components/chat/ChatTasksControl';
import { ChatConversationItem } from '@/components/chat/ChatConversationItem';
import { ChatSenderAvatar } from '@/components/chat/ChatSenderIdentity';
import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { ChevronDown, Settings, SquarePen } from 'lucide-react';
import { ChatListSection } from '@/components/chat/ChatListSection';
import { startChatCall } from '@/components/video/VideoCallHost';
import { useCompanyPlan } from '@/hooks/useCompanyPlan';
import { planHasFeature } from '@/lib/planAccess';
import { OPEN_LIST_SEARCH_EVENT } from '@/components/chat/ChatEmptyState';
import { motion } from 'framer-motion';
import { useMessages, useSectors } from '@/hooks/useData';
import { useAuth } from '@/contexts/AuthContext';
import { useNotifications } from '@/hooks/useNotifications';
import { ChatMessage, DateSeparator } from '@/components/chat/ChatMessage';
import { ChatEmptyState, focusConversationSearch } from '@/components/chat/ChatEmptyState';
import { useAllUsersPresence } from '@/hooks/usePresence';
import { PresenceIndicator } from '@/components/user/PresenceIndicator';
import { ChatInput } from '@/components/chat/ChatInput';
import { SectorTabs } from '@/components/chat/SectorTabs';
import { DirectMessageList } from '@/components/chat/DirectMessageList';
import { DirectMessageChat } from '@/components/chat/DirectMessageChat';
import { PrivateGroupList } from '@/components/chat/PrivateGroupList';
import { NewGroupDialog } from '@/components/chat/NewGroupDialog';
import { bubbleStyle, useChatBubbleColor } from '@/hooks/useChatBubbleColor';
import { PrivateGroupChat } from '@/components/chat/PrivateGroupChat';
import { TypingIndicator } from '@/components/chat/TypingIndicator';
import { ScheduledSummaryConfig } from '@/components/chat/ScheduledSummaryConfig';
import { usePrivateGroups } from '@/hooks/usePrivateGroups';
import { useTypingIndicator } from '@/hooks/useTypingIndicator';
import { SectorUsersList } from '@/components/sector/SectorUsersList';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { AlertCircle, Users, MessageSquare, ArrowLeft, UsersRound, Eye, EyeOff, Search, Calendar as CalendarIcon, Bot, FolderOpen, Palette } from 'lucide-react';
import { ListSkeleton } from '@/components/ui/skeletons';
import { ChatMediaFilter } from '@/components/chat/ChatMediaFilter';
import { ChatPersonalizationDialog, getChatBackgroundKey } from '@/components/chat/ChatPersonalizationDialog';
import { cn } from '@/lib/utils';
import { useIsMobile } from '@/hooks/use-mobile';
import { useSound } from '@/hooks/useSound';
import { useConversations, useActiveUsers } from '@/hooks/useDirectMessages';
import { ChatRail, type ChatRailView } from '@/components/chat/ChatRail';
import { ChatFavoriteStar } from '@/components/chat/ChatFavoriteStar';
import { ChatCallsList } from '@/components/chat/ChatCallsList';
import { supabase } from '@/integrations/supabase/client';
import { ChatVideoButton } from '@/components/video/ChatVideoButton';
import { useChatActions, ChatActionsProvider, PinnedBar } from '@/components/chat/extras/ChatActions';
import { ChatSummaryButton } from '@/components/chat/extras/ChatSummary';
import { useMessageReactions } from '@/hooks/useMessageReactions';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

import { useChatTypography } from '@/hooks/useChatTypography';
import { useChatListMarks } from '@/hooks/useChatListMarks';
import { matchesChatFilter, type ChatListFilter } from '@/lib/chatFilters';

type ChatMode = 'sectors' | 'direct' | 'groups';

export function ChatSection({ globalSearch = '' }: { globalSearch?: string }) {
  const { profile, isAdmin, geralSectorId, allAccessibleSectorIds, user } = useAuth();
  const { sectors, loading: sectorsLoading } = useSectors();
  const { getUserPresence } = useAllUsersPresence();
  const { markDirectMessagesAsRead } = useNotifications();
  const [activeSector, setActiveSector] = useState<string | null>(null);
  const [chatMode, setChatMode] = useState<ChatMode>('sectors');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [showSectorUsers, setShowSectorUsers] = useState(false);
  // Wide screens: a right-hand panel with the conversation data, switching to the people list.
  const [panelMode, setPanelMode] = useState<InsightsMode>('stats');
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 1280px)').matches);
  useEffect(() => { const mq = window.matchMedia('(min-width: 1280px)'); const f = () => setWide(mq.matches); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f); }, []);
  const [showSearch, setShowSearch] = useState(false);
  const [messageSearchQuery, setMessageSearchQuery] = useState('');
  const [searchDate, setSearchDate] = useState<string | null>(null);
  const [showMobileAutomation, setShowMobileAutomation] = useState(false);
  const [showMobileMedia, setShowMobileMedia] = useState(false);
  const [mobileListSearch, setMobileListSearch] = useState('');
  const [conversationSearch, setConversationSearch] = useState('');
  const [conversationFilter, setConversationFilter] = useState<ChatListFilter>('all');
  const [showListSearch, setShowListSearch] = useState(false);
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [showCalls, setShowCalls] = useState(false);
  const { users: callPeople } = useActiveUsers();
  const { plan: callPlan } = useCompanyPlan();
  useEffect(() => { const open = () => setShowListSearch(true); window.addEventListener(OPEN_LIST_SEARCH_EVENT, open); return () => window.removeEventListener(OPEN_LIST_SEARCH_EVENT, open); }, []);
  const { className: typographyClass } = useChatTypography();
  const { unread: unreadMarks, favorites } = useChatListMarks();
  const [showSectorPersonalization, setShowSectorPersonalization] = useState(false);
  const [sectorBackground, setSectorBackground] = useState('');
  const [latestGroupMessages, setLatestGroupMessages] = useState<Record<string, { content: string; created_at: string }>>({});
  const [latestSectorMessages, setLatestSectorMessages] = useState<Record<string, { content: string; created_at: string }>>({});

  const isMobile = useIsMobile();
  const { playMessageSent } = useSound();
  const { groups, refetch: refetchGroups } = usePrivateGroups();
  const { conversations } = useConversations();
  const [unreadGroupCount, setUnreadGroupCount] = useState(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const shouldAutoScrollRef = useRef(true);
  const hasInitializedScrollRef = useRef(false);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const mentionedUsersRef = useRef<{id: string; name: string}[]>([]);
  const scrollFrameRef = useRef<number | null>(null);
  const viewportRef = useRef<HTMLElement | null>(null);

  // Scroll listener throttled with rAF: without this every scroll event triggered
  // a state update and re-rendered the whole message list, freezing the scroll.
  const handleViewportScroll = useCallback((event: React.UIEvent<HTMLDivElement>) => {
    const root = event.currentTarget;
    if (!viewportRef.current) viewportRef.current = root.querySelector('[data-radix-scroll-area-viewport]') as HTMLElement | null;
    if (scrollFrameRef.current !== null) return;
    scrollFrameRef.current = requestAnimationFrame(() => {
      scrollFrameRef.current = null;
      const target = viewportRef.current;
      if (!target) return;
      const distance = target.scrollHeight - target.scrollTop - target.clientHeight;
      shouldAutoScrollRef.current = distance <= 40;
      const shouldShow = distance > 200;
      setShowScrollToBottom(prev => (prev === shouldShow ? prev : shouldShow));
    });
  }, []);

  useEffect(() => () => { if (scrollFrameRef.current !== null) cancelAnimationFrame(scrollFrameRef.current); }, []);

  const accessibleSectors = isAdmin ? sectors : sectors.filter(s => allAccessibleSectorIds.includes(s.id));
  const effectiveSector = activeSector || profile?.sector_id || geralSectorId;
  const sectorBubble = useChatBubbleColor(effectiveSector ? `sector:${effectiveSector}` : null);
  const { typingUsers, sendTyping } = useTypingIndicator(`sector-${effectiveSector || 'none'}`);
  const { messages, loading: messagesLoading, sendMessage, canSendMessages } = useMessages(effectiveSector);
  const { reactions, toggleReaction } = useMessageReactions(messages.map(m => m.id));
  const [replyTo, setReplyTo] = useState<{ id: string; content: string; author?: { name: string; display_name: string | null } | null } | null>(null);

  useEffect(() => {
    if (!effectiveSector) { setSectorBackground(''); return; }
    const key = getChatBackgroundKey(`sector-${effectiveSector}`);
    setSectorBackground(localStorage.getItem(key) || '');
    const handler = (event: Event) => { const e = event as CustomEvent<{ chatId?: string; background?: string }>; if (e.detail?.chatId === `sector-${effectiveSector}`) setSectorBackground(e.detail.background || ''); };
    window.addEventListener('nuvexa:chat-background-changed', handler);
    return () => window.removeEventListener('nuvexa:chat-background-changed', handler);
  }, [effectiveSector]);

  useEffect(() => {
    if (!user || !effectiveSector) return;
    const markMentionsRead = async () => { try { await supabase.from('user_notifications').update({ is_read: true }).eq('user_id', user.id).eq('type', 'mention').eq('is_read', false); } catch (e) {} };
    markMentionsRead();
  }, [user, effectiveSector]);

  const handleReply = useCallback((msg: any) => setReplyTo({ id: msg.id, content: msg.content, author: msg.author }), []);
  const handleScrollToMessage = useCallback((id: string) => {
    const el = document.getElementById(`msg-${id}`);
    if (!el) return;
    const viewport = viewportRef.current ?? (el.closest('[data-radix-scroll-area-viewport]') as HTMLElement | null);
    if (viewport) {
      viewportRef.current = viewport;
      viewport.scrollTop = el.offsetTop - viewport.clientHeight / 2;
    }
    el.classList.add('bg-primary/10');
    setTimeout(() => el.classList.remove('bg-primary/10'), 2000);
  }, []);

  const filteredMessages = useMemo(() => messages.filter(m => {
    if (messageSearchQuery) {
      const q = messageSearchQuery.toLowerCase();
      const matchText = m.content.toLowerCase().includes(q) || (m.author?.name || '').toLowerCase().includes(q) || (m.author?.display_name || '').toLowerCase().includes(q);
      if (!matchText) return false;
    }
    if (searchDate) {
      const msgDate = new Date(m.created_at);
      const filterDate = new Date(searchDate + 'T00:00:00');
      const msgDateStr = `${msgDate.getFullYear()}-${String(msgDate.getMonth() + 1).padStart(2, '0')}-${String(msgDate.getDate()).padStart(2, '0')}`;
      const filterDateStr = `${filterDate.getFullYear()}-${String(filterDate.getMonth() + 1).padStart(2, '0')}-${String(filterDate.getDate()).padStart(2, '0')}`;
      if (msgDateStr !== filterDateStr) return false;
    }
    return true;
  }), [messages, messageSearchQuery, searchDate]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]') || event.repeat) return;
      if (event.altKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === 'm') {
        event.preventDefault(); document.querySelector<HTMLTextAreaElement>('.chat-composer textarea')?.focus();
      } else if (event.altKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === 'f') {
        event.preventDefault(); const search = document.querySelector<HTMLInputElement>('input[aria-label="Buscar conversas"]'); search?.focus();
      } else if (event.key === 'Escape') {
        setReplyTo(null); setShowSearch(false); setMessageSearchQuery(''); setSearchDate(null);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // Only auto-scroll on the first successful load or when the user is already
  // near the bottom. Never force the viewport while the user is reading history.
  const scrollToBottom = useCallback(() => {
    shouldAutoScrollRef.current = true;
    requestAnimationFrame(() => {
      const viewport = viewportRef.current
        ?? (messagesEndRef.current?.closest('[data-radix-scroll-area-viewport]') as HTMLElement | null);
      if (viewport) {
        viewportRef.current = viewport;
        viewport.scrollTop = viewport.scrollHeight;
      }
      setShowScrollToBottom(false);
    });
  }, []);

  useEffect(() => {
    if (messagesLoading || messages.length === 0) return;
    if (!hasInitializedScrollRef.current) {
      hasInitializedScrollRef.current = true;
      scrollToBottom();
      return;
    }
    if (shouldAutoScrollRef.current) scrollToBottom();
  }, [messages.length, messagesLoading, scrollToBottom]);

  useEffect(() => {
    hasInitializedScrollRef.current = false;
    shouldAutoScrollRef.current = true;
    setShowScrollToBottom(false);
  }, [effectiveSector]);


  const accessibleSectorIdsKey = useMemo(
    () => accessibleSectors.map((sector: any) => sector.id).filter(Boolean).join(','),
    [accessibleSectors]
  );
  const groupIdsKey = useMemo(() => groups.map(group => group.id).filter(Boolean).join(','), [groups]);

  useEffect(() => {
    let cancelled = false;
    const sectorIds = accessibleSectorIdsKey ? accessibleSectorIdsKey.split(',') : [];
    const groupIds = groupIdsKey ? groupIdsKey.split(',') : [];

    const refreshPreviews = async () => {
      const [sectorResult, groupResult] = await Promise.all([
        sectorIds.length
          ? supabase.from('messages').select('id, sector_id, content, created_at').in('sector_id', sectorIds).order('created_at', { ascending: false }).limit(500)
          : Promise.resolve({ data: [], error: null }),
        groupIds.length
          ? supabase.from('private_group_messages').select('id, group_id, content, created_at').in('group_id', groupIds).order('created_at', { ascending: false }).limit(500)
          : Promise.resolve({ data: [], error: null }),
      ]);

      if (cancelled) return;
      if (sectorResult.error) console.error('Erro ao carregar prévias dos setores:', sectorResult.error);
      else {
        const latest: Record<string, { content: string; created_at: string }> = {};
        for (const message of (sectorResult.data || []) as any[]) {
          if (message.sector_id && !latest[message.sector_id]) {
            latest[message.sector_id] = { content: message.content || '', created_at: message.created_at };
          }
        }
        setLatestSectorMessages(latest);
      }

      if (groupResult.error) console.error('Erro ao carregar prévias dos grupos:', groupResult.error);
      else {
        const latest: Record<string, { content: string; created_at: string }> = {};
        for (const message of (groupResult.data || []) as any[]) {
          if (message.group_id && !latest[message.group_id]) {
            latest[message.group_id] = { content: message.content || '', created_at: message.created_at };
          }
        }
        setLatestGroupMessages(latest);
      }
    };

    void refreshPreviews();
    const channel = supabase
      .channel('chat-sidebar-last-message-previews')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => { void refreshPreviews(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'private_group_messages' }, () => { void refreshPreviews(); })
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [accessibleSectorIdsKey, groupIdsKey]);

  const previewText = (content?: string | null) => chatPreview(content, 34) || 'Sem mensagens';
  const previewTime = (date?: string) => date
    ? new Date(date).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    : '';

    const unreadDmCount = conversations.reduce((acc, c) => acc + c.unreadCount, 0);

  useEffect(() => {
    if (!profile || !user) return;
    const fetchGroupUnread = async () => {
      if (chatMode === 'groups') { setUnreadGroupCount(0); return; }
      let total = 0;
      for (const group of groups) {
        const { data: readData } = await supabase.from('private_group_message_reads').select('last_read_at').eq('group_id', group.id).eq('user_id', user.id).maybeSingle();
        const lastReadAt = readData?.last_read_at || '1970-01-01T00:00:00Z';
        const { count } = await supabase.from('private_group_messages').select('*', { count: 'exact', head: true }).eq('group_id', group.id).gt('created_at', lastReadAt).neq('sender_id', profile.id);
        total += count || 0;
      }
      setUnreadGroupCount(total);
    };
    fetchGroupUnread();
    const channel = supabase.channel('chat-section-group-unread').on('postgres_changes', { event: '*', schema: 'public', table: 'private_group_messages' }, () => fetchGroupUnread()).on('postgres_changes', { event: '*', schema: 'public', table: 'private_group_message_reads' }, () => fetchGroupUnread()).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [profile, user, groups, chatMode]);

  const handleMention = useCallback((userId: string, userName: string) => { mentionedUsersRef.current.push({ id: userId, name: userName }); }, []);
  const sendMentionNotifications = useCallback(async (content: string) => {
    if (!profile || mentionedUsersRef.current.length === 0) return;
    const mentioned = [...mentionedUsersRef.current]; mentionedUsersRef.current = [];
    for (const mentionedUser of mentioned) {
      if (!content.includes(`@${mentionedUser.name}`)) continue;
      const { data: mentionedProfile } = await supabase.from('profiles').select('user_id').eq('id', mentionedUser.id).single();
      if (!mentionedProfile) continue;
      await supabase.rpc('create_user_notification', { _target_user_id: mentionedProfile.user_id, _type: 'mention', _title: 'Você foi mencionado', _message: `${profile.display_name || profile.name} mencionou você no chat: "${content.substring(0, 80)}${content.length > 80 ? '...' : ''}"`, _reference_id: null });
    }
  }, [profile]);
  const handleSendMessage = async (content: string, attachments?: { url: string; fileName: string; fileType: string; fileSize: number }[], replyToId?: string) => { playMessageSent(); let fullContent = content; if (attachments?.length) fullContent += attachments.map(a => a.fileType.startsWith('image/') ? `\n📷 [${a.fileName}](${a.url})` : `\n📎 [${a.fileName}](${a.url})`).join(''); const { error } = await sendMessage(fullContent, { reply_to_id: replyToId }); if (error) console.error('Error sending message:', error); else { setReplyTo(null); await sendMentionNotifications(fullContent); } };
  const currentSector = sectors.find(s => s.id === effectiveSector);
  const sectorActions = useChatActions({ kind: 'sector', id: chatMode === 'sectors' ? effectiveSector : null, convLabel: currentSector?.name ? `setor ${currentSector.name}` : 'setor', onPost: (t) => sendMessage(t) });
  const selectedGroup = groups.find(g => g.id === selectedGroupId) || null;
  useEffect(() => { if (selectedGroupId && !groups.find(g => g.id === selectedGroupId)) refetchGroups(); }, [selectedGroupId, groups, refetchGroups]);
  const handleBack = () => { setSelectedUserId(null); setSelectedGroupId(null); };
  useEffect(() => { if (isMobile && chatMode === 'direct' && selectedUserId) markDirectMessagesAsRead(selectedUserId); }, [isMobile, chatMode, selectedUserId, markDirectMessagesAsRead]);
  // (all hooks stay above the early returns below: a hook after them crashes the screen while the sectors load)
  // Busca geral (Ctrl+K) › pessoa: open the direct chat with that colleague
  useEffect(() => {
    const go = (id?: string | null) => { if (!id) return; setChatMode('direct'); setSelectedUserId(id); setSelectedGroupId(null); };
    try { const v = sessionStorage.getItem('ewvon:open-dm'); if (v) { sessionStorage.removeItem('ewvon:open-dm'); go(v); } } catch { /* storage off */ }
    const h = (e: Event) => { try { sessionStorage.removeItem('ewvon:open-dm'); } catch { /* storage off */ } go((e as CustomEvent<string>).detail); };
    window.addEventListener('ewvon:open-dm', h);
    const gone = (e: Event) => { const id = (e as CustomEvent<string>).detail; setSelectedGroupId((cur) => (cur === id ? null : cur)); refetchGroups(); };
    window.addEventListener('ewvon:group-deleted', gone);
    // group invite accepted on the PC (Index): open that group
    try { const g = sessionStorage.getItem('ewvon:open-group'); if (g) { sessionStorage.removeItem('ewvon:open-group'); setChatMode('groups'); setSelectedGroupId(g); setSelectedUserId(null); } } catch { /* storage off */ }
    return () => { window.removeEventListener('ewvon:open-dm', h); window.removeEventListener('ewvon:group-deleted', gone); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (sectorsLoading) return <div className="flex h-full flex-col p-4 gap-4"><div className="glass-shimmer h-10 w-full rounded-xl" /><ListSkeleton rows={6} /></div>;
  if (!profile?.sector_id && !isAdmin) return <div className="flex h-full flex-col items-center justify-center p-8 text-center"><AlertCircle className="mb-4 h-12 w-12 text-warning" /><h3 className="font-display text-xl font-semibold text-foreground">Setor não definido</h3><p className="mt-2 text-muted-foreground">Você ainda não foi associado a um setor. Entre em contato com o administrador.</p></div>;

  if (isMobile && ((chatMode === 'direct' && selectedUserId) || (chatMode === 'groups' && selectedGroupId))) return <div className="chat-mobile-open relative flex h-full min-h-0 flex-col overflow-hidden"><Button variant="ghost" size="icon" onClick={handleBack} title="Voltar às conversas" aria-label="Voltar às conversas" className="absolute left-1 top-3 z-30 h-9 w-9 rounded-full"><ArrowLeft className="h-5 w-5" /></Button>{chatMode === 'direct' ? <DirectMessageChat partnerId={selectedUserId} /> : <PrivateGroupChat group={selectedGroup} />}</div>;

  const searchTerm = conversationSearch.toLowerCase();
  const dmList = conversations.filter(c => matchesChatFilter(conversationFilter, 'direct', 'dm:'+c.partnerId, c.unreadCount, unreadMarks, favorites) && (c.partner.display_name || c.partner.name || '').toLowerCase().includes(searchTerm));
  const groupList = groups.filter(g => matchesChatFilter(conversationFilter, 'groups', 'group:'+g.id, 0, unreadMarks, favorites) && g.name.toLowerCase().includes(searchTerm));
  const sectorList = accessibleSectors.filter((sec:any) => matchesChatFilter(conversationFilter, 'sectors', 'sector:'+sec.id, 0, unreadMarks, favorites) && sec.name.toLowerCase().includes(searchTerm));
  const renderDmItem = (c: typeof conversations[number]) => {
    const title = c.partner.display_name || c.partner.name;
    const selected = chatMode === 'direct' && selectedUserId === c.partnerId;
    const time = new Date(c.lastMessage.created_at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
    return <ChatConversationItem key={'dm-'+c.partnerId} conversationKey={'dm:'+c.partnerId}><Button variant="ghost" onClick={() => {setChatMode('direct');setSelectedUserId(c.partnerId);setSelectedGroupId(null);}} className={cn('chat-conversation-row flex w-full items-center gap-3 px-4 py-3 text-left transition-colors',selected?'chat-conversation-selected':'hover:bg-muted/70',c.unreadCount>0&&'is-unread')}>
      <div className="relative shrink-0"><ChatSenderAvatar name={title} avatarUrl={c.partner.avatar_url} />{(() => { const pr = getUserPresence((c.partner as any).user_id || c.partnerId); return <PresenceIndicator isOnline={pr.isOnline} lastHeartbeat={pr.lastHeartbeat} />; })()}</div>
      <div className="min-w-0 flex-1"><div className="flex items-center justify-between gap-2"><span className="chat-conv-name truncate text-sm font-medium text-foreground">{title}</span><span className="chat-conv-time shrink-0 text-[11px] text-muted-foreground">{time}</span></div><div className="flex items-center gap-2"><p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{previewText(c.lastMessage.content)}</p>{c.unreadCount>0 && <span className="chat-unread-badge">{c.unreadCount}</span>}</div></div>
      </Button></ChatConversationItem>;
  };
  const renderGroupItem = (g: typeof groups[number]) => {
    const selected = chatMode === 'groups' && selectedGroupId === g.id;
    return <ChatConversationItem key={'group-'+g.id} conversationKey={'group:'+g.id}><Button variant="ghost" onClick={() => {setChatMode('groups');setSelectedGroupId(g.id);setSelectedUserId(null);}} className={cn('chat-conversation-row flex w-full items-center gap-3 px-4 py-3 text-left transition-colors',selected?'chat-conversation-selected':'hover:bg-muted/70')}>
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary/10 text-sm font-semibold text-secondary"><UsersRound className="h-4 w-4"/></div>
      <div className="min-w-0 flex-1"><div className="flex items-center justify-between gap-2"><span className="chat-conv-name truncate text-sm font-medium text-foreground">{g.name}</span><span className="chat-conv-time shrink-0 text-[11px] text-muted-foreground">{previewTime(latestGroupMessages[g.id]?.created_at)}</span></div><p className="truncate text-xs text-muted-foreground">{previewText(latestGroupMessages[g.id]?.content || g.description || 'Sem mensagens')}</p></div>
    </Button></ChatConversationItem>;
  };
  const renderSectorItem = (sec: any) => {
    const selected = chatMode === 'sectors' && effectiveSector === sec.id;
    return <ChatConversationItem key={'sector-'+sec.id} conversationKey={'sector:'+sec.id}><Button variant="ghost" onClick={() => {setChatMode('sectors');setActiveSector(sec.id);setSelectedUserId(null);setSelectedGroupId(null);}} className={cn('chat-conversation-row flex w-full items-center gap-3 px-4 py-3 text-left transition-colors',selected?'chat-conversation-selected':'hover:bg-muted/70')}>
      <SectorMark sector={sec} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white" />
      <div className="min-w-0 flex-1"><div className="flex items-center justify-between gap-2"><span className="chat-conv-name truncate text-sm font-medium text-foreground"><span className="chat-conv-hash" aria-hidden="true">#</span>{sec.name}</span><span className="chat-conv-time shrink-0 text-[11px] text-muted-foreground">{previewTime(latestSectorMessages[sec.id]?.created_at)}</span></div><p className="truncate text-xs text-muted-foreground">{previewText(latestSectorMessages[sec.id]?.content || 'Sem mensagens')}</p></div>
    </Button></ChatConversationItem>;
  };
  const favEls = [...dmList.filter(c => favorites.includes('dm:'+c.partnerId)).map(renderDmItem), ...sectorList.filter((sec:any) => favorites.includes('sector:'+sec.id)).map(renderSectorItem), ...groupList.filter(g => favorites.includes('group:'+g.id)).map(renderGroupItem)];
  const dmEls = dmList.filter(c => !favorites.includes('dm:'+c.partnerId)).map(renderDmItem);
  // "Nova conversa": while the search is open, colleagues without a conversation yet are listed too, so a chat can start
  const withChat = new Set(conversations.map(c => c.partnerId));
  const newPeople = showListSearch && !showCalls ? callPeople.filter(u => !withChat.has(u.id) && (u.display_name || u.name || '').toLowerCase().includes(searchTerm)).slice(0, 60) : [];
  const peopleEls = newPeople.map(u => { const title = u.display_name || u.name; const sec = sectors.find((x: any) => x.id === u.sector_id); return <Button key={'np-'+u.id} variant="ghost" onClick={() => { setChatMode('direct'); setSelectedUserId(u.id); setSelectedGroupId(null); setShowListSearch(false); setConversationSearch(''); }} className="chat-conversation-row flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/70">
      <div className="relative shrink-0"><ChatSenderAvatar name={title} avatarUrl={u.avatar_url} /></div>
      <div className="min-w-0 flex-1"><span className="chat-conv-name block truncate text-sm font-medium text-foreground">{title}</span><p className="truncate text-xs text-muted-foreground">{sec?.name ? `${sec.name} · ` : ''}Iniciar conversa</p></div>
    </Button>; });
  const sectorEls = sectorList.filter((sec:any) => !favorites.includes('sector:'+sec.id)).map(renderSectorItem);
  const groupEls = groupList.filter(g => !favorites.includes('group:'+g.id)).map(renderGroupItem);
  const railActive: ChatRailView = showCalls ? 'calls' : conversationFilter === 'direct' || conversationFilter === 'groups' || conversationFilter === 'sectors' || conversationFilter === 'favorites' ? conversationFilter : 'all';
  const selectRail = (v: ChatRailView) => { if (v === 'calls') { setShowCalls(true); return; } setShowCalls(false); setConversationFilter(v === 'favorites' && conversationFilter === 'favorites' ? 'all' : v); };
  const markCount = (prefix: string) => unreadMarks.filter(k => k.startsWith(prefix)).length;
  const dmUnread = conversations.reduce((n, c) => n + (c.unreadCount > 0 ? c.unreadCount : unreadMarks.includes('dm:' + c.partnerId) ? 1 : 0), 0);
  const railBadges = { direct: dmUnread, groups: markCount('group:'), sectors: markCount('sector:'), all: dmUnread + markCount('group:') + markCount('sector:') };
  const callPeopleList = callPeople.map(u => ({ id: u.id, name: u.display_name || u.name, avatar_url: u.avatar_url }));
  const openCallConversation = (conv: 'dm' | 'group' | 'sector', target: string) => {
    if (conv === 'dm') { setChatMode('direct'); setSelectedUserId(target); setSelectedGroupId(null); }
    else if (conv === 'group') { setChatMode('groups'); setSelectedGroupId(target); setSelectedUserId(null); }
    else { setChatMode('sectors'); setActiveSector(target); setSelectedUserId(null); setSelectedGroupId(null); }
  };

  return <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className={cn("chat-workspace flex h-full min-h-0 min-w-0 w-full flex-col overflow-hidden !border-0 !rounded-none bg-card !p-0 !shadow-none", typographyClass)}>

    {isMobile && <>
      <div className="chat-thread-header flex shrink-0 items-center gap-2 px-3 py-2">
        {chatMode === 'sectors' && <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" className="h-10 min-w-0 flex-1 justify-start gap-2 rounded-full border border-border/60 bg-background/65 px-3 shadow-sm"><SectorMark sector={currentSector} className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-primary-foreground" /><span className="min-w-0 flex-1 text-left"><span className="block truncate text-sm font-semibold text-foreground">{currentSector?.name || 'Setor'}</span><span className="block truncate text-[10px] text-muted-foreground">Canais da empresa</span></span><ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" /></Button></DropdownMenuTrigger><DropdownMenuContent align="start" className="max-h-[60vh] w-[min(88vw,320px)] overflow-y-auto rounded-2xl border-border/60 bg-popover/95 p-2 shadow-2xl backdrop-blur-2xl"><DropdownMenuLabel>Canais da empresa</DropdownMenuLabel>{accessibleSectors.map((s: any) => <DropdownMenuItem key={s.id} className="rounded-xl py-2.5" onSelect={() => setActiveSector(s.id)}><SectorMark sector={s} className="mr-2 flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-primary-foreground" /><span className="truncate">{s.name}</span></DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>}
        {chatMode === 'direct' && <><div className="min-w-0 flex-1 px-1"><p className="truncate text-sm font-semibold text-foreground">Mensagens individuais</p></div><div className="relative w-[38%] min-w-[130px]"><Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" /><Input value={mobileListSearch} onChange={e => setMobileListSearch(e.target.value)} placeholder="Buscar" className="h-8 rounded-full border-border/60 bg-background/65 pl-8 pr-2 text-xs" /></div></>}
        {chatMode === 'groups' && <><div className="min-w-0 flex-1 px-1"><p className="truncate text-sm font-semibold text-foreground">Grupos privados</p></div><div className="relative w-[38%] min-w-[125px]"><Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" /><Input value={mobileListSearch} onChange={e => setMobileListSearch(e.target.value)} placeholder="Buscar" className="h-8 rounded-full border-border/60 bg-background/65 pl-8 pr-2 text-xs" /></div></>}
        {chatMode === 'sectors' && effectiveSector ? <ChatTasksControl kind="sector" chatId={effectiveSector} onPost={(t) => sendMessage(t)} className="border border-border/60 bg-background/65 shadow-sm" /> : null}
        <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-9 w-9 shrink-0 rounded-full border border-border/60 bg-background/65 shadow-sm"><Settings className="h-4 w-4" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="w-64 rounded-2xl border-border/60 bg-popover/95 p-2 shadow-2xl backdrop-blur-2xl"><DropdownMenuLabel>Opções da conversa</DropdownMenuLabel><DropdownMenuSeparator /><DropdownMenuItem onSelect={() => setChatMode('direct')}><MessageSquare className="mr-2 h-4 w-4" /> Individuais</DropdownMenuItem><DropdownMenuItem onSelect={() => setChatMode('groups')}><UsersRound className="mr-2 h-4 w-4" /> Grupos</DropdownMenuItem><DropdownMenuItem onSelect={() => setChatMode('sectors')}><Users className="mr-2 h-4 w-4" /> Canais da empresa</DropdownMenuItem>{chatMode === 'sectors' && <><DropdownMenuSeparator /><DropdownMenuItem onSelect={() => setShowSectorUsers(true)}><Eye className="mr-2 h-4 w-4" /> Usuários do canal</DropdownMenuItem><DropdownMenuItem onSelect={() => setShowSearch(true)}><Search className="mr-2 h-4 w-4" /> Pesquisar mensagens</DropdownMenuItem>{effectiveSector && effectiveSector !== geralSectorId && <DropdownMenuItem onSelect={() => setShowMobileMedia(true)}><FolderOpen className="mr-2 h-4 w-4" /> Mídia e arquivos</DropdownMenuItem>}{isAdmin && effectiveSector && effectiveSector !== geralSectorId && <DropdownMenuItem onSelect={() => setShowMobileAutomation(true)}><Bot className="mr-2 h-4 w-4" /> Automações de resumo</DropdownMenuItem>}<DropdownMenuItem onSelect={() => setShowSectorPersonalization(true)}><Palette className="mr-2 h-4 w-4" /> Personalizar fundo</DropdownMenuItem></>}</DropdownMenuContent></DropdownMenu>
      </div>
      {chatMode === 'groups' && !isMobile && <button onClick={() => setShowNewGroup(true)} className="mx-3 mt-2 flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-dashed border-primary/40 bg-primary/5 text-sm font-medium text-primary hover:bg-primary/10"><UsersRound className="h-4 w-4" /> Criar novo grupo</button>}
      <Sheet open={showMobileAutomation} onOpenChange={setShowMobileAutomation}><SheetContent><SheetHeader><SheetTitle>Automações - {currentSector?.name}</SheetTitle></SheetHeader>{effectiveSector && <div className="mt-6"><ScheduledSummaryConfig targetType="sector" targetId={effectiveSector} targetName={currentSector?.name || 'Setor'} /></div>}</SheetContent></Sheet>
      <Sheet open={showMobileMedia} onOpenChange={setShowMobileMedia}><SheetContent><SheetHeader><SheetTitle>Mídia e Arquivos - {currentSector?.name}</SheetTitle></SheetHeader>{effectiveSector && <div className="mt-6"><ChatMediaFilter chatType="sector" chatId={effectiveSector} /></div>}</SheetContent></Sheet>
    </>}

    <div className="chat-workspace-body flex min-h-0 flex-1 overflow-hidden">
      {!isMobile ? <ChatRail active={railActive} onSelect={selectRail} badges={railBadges} /> : null}
      <aside className="chat-conversation-sidebar hidden w-[min(34%,360px)] min-w-[290px] shrink-0 flex-col md:flex">
        <div className="chat-list-head">
          <div className="chat-list-top"><h3 className="chat-list-title">{showCalls ? 'Chamadas' : 'Chat'}</h3>
            <div className="chat-list-tools">
              {!showCalls ? <Button variant="ghost" size="icon" className="chat-list-tool" title="Buscar conversas" aria-label="Buscar conversas" aria-pressed={showListSearch} onClick={() => { const next = !showListSearch; setShowListSearch(next); if (!next) setConversationSearch(''); }}><Search className="h-[18px] w-[18px]"/></Button> : null}
              <Button variant="ghost" size="icon" className="chat-list-tool" title="Novo grupo" aria-label="Novo grupo" onClick={() => setShowNewGroup(true)}><UsersRound className="h-4 w-4"/></Button><Button variant="ghost" size="icon" className="chat-list-tool" title="Nova conversa" aria-label="Nova conversa" onClick={() => window.dispatchEvent(new Event(OPEN_LIST_SEARCH_EVENT))}><SquarePen className="h-[18px] w-[18px]"/></Button>
            </div>
          </div>
          {!showCalls ? <div className="chat-pills" role="group" aria-label="Filtrar conversas">{(['unread', 'favorites'] as const).map(filter => <button key={filter} type="button" className="chat-pill" aria-pressed={conversationFilter === filter} onClick={() => setConversationFilter(conversationFilter === filter ? 'all' : filter)}>{{unread:'Não lidas',favorites:'Favoritas'}[filter]}</button>)}</div> : null}
          {showListSearch && !showCalls ? <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><Input value={conversationSearch} onChange={e => setConversationSearch(e.target.value)} aria-label="Buscar conversas" placeholder="Buscar conversa ou pessoa" autoFocus className="chat-list-search h-8 pl-9 text-sm"/></div> : null}
        </div>
        {showCalls ? <ScrollArea className="chat-calls-scroll min-h-0 flex-1"><div className="chat-list-body"><ChatCallsList meId={profile!.id} companyId={profile?.company_id} people={callPeopleList} sectors={accessibleSectors.map((x: any) => ({ id: x.id, name: x.name, color: x.color }))} groups={groups.map(g => ({ id: g.id, name: g.name }))} canCall={!!callPlan && planHasFeature(callPlan, 'video_calls')} onOpen={openCallConversation} onCall={(conv, target, audio) => startChatCall(conv, target, audio)} /></div></ScrollArea> : <ScrollArea className="min-h-0 flex-1">
          <div className="chat-list-body">
            {favEls.length > 0 ? <ChatListSection id="favorites" label="Favoritos" count={favEls.length}>{favEls}</ChatListSection> : null}
            {dmEls.length > 0 ? <ChatListSection id="direct" label="Chats" count={dmEls.length}>{dmEls}</ChatListSection> : null}
            {peopleEls.length > 0 ? <ChatListSection id="people" label="Pessoas" count={peopleEls.length}>{peopleEls}</ChatListSection> : null}
            {sectorEls.length > 0 ? <ChatListSection id="sectors" label="Setores" count={sectorEls.length}>{sectorEls}</ChatListSection> : null}
            {groupEls.length > 0 ? <ChatListSection id="groups" label="Grupos" count={groupEls.length}>{groupEls}</ChatListSection> : null}
          </div>
        </ScrollArea>}
        <NewGroupDialog open={showNewGroup} onOpenChange={setShowNewGroup} onCreated={(id) => { void refetchGroups(); setChatMode('groups'); setSelectedGroupId(id); setSelectedUserId(null); }} />
      </aside>
      <div className="chat-thread flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden !border-0 !rounded-none !shadow-none" {...(chatMode === 'sectors' ? bubbleStyle(sectorBubble) : {})}>
    {chatMode === 'sectors' && !currentSector && !isMobile ? <ChatEmptyState kind="select" title="Selecione uma conversa" text="Escolha uma conversa na lista ou comece uma nova." actionLabel="Nova conversa" onAction={focusConversationSearch} /> : chatMode === 'sectors' ? <ChatActionsProvider value={sectorActions.ctx}>

      <div className={cn('chat-thread-header flex items-center gap-3 shrink-0', isMobile ? 'hidden' : 'px-4 py-3')}>
        <SectorMark sector={currentSector} className="chat-head-block flex items-center justify-center rounded-xl text-white shrink-0 h-10 w-10" text="font-bold text-lg" />
        <div className="flex-1 min-w-0"><h3 className="font-display font-semibold text-foreground truncate">{currentSector?.name}</h3>{effectiveSector ? <ChatFavoriteStar conversationKey={'sector:' + effectiveSector} /> : null}<p className="chat-head-status text-xs text-muted-foreground">{messages.length} mensagens</p></div>
        <div className="chat-head-actions flex items-center gap-1 ml-auto shrink-0"><ChatVideoButton conv="sector" target={effectiveSector} />{effectiveSector ? <ChatTasksControl kind="sector" chatId={effectiveSector} onPost={(t) => sendMessage(t)} /> : null}<Sheet><SheetTrigger asChild><Button variant="ghost" size="icon" title="Personalizar chat" onClick={() => setShowSectorPersonalization(true)}><Palette className="h-5 w-5" /></Button></SheetTrigger></Sheet>{isAdmin && effectiveSector && effectiveSector !== geralSectorId && <Sheet><SheetTrigger asChild><Button variant="ghost" size="icon" title="Automações de resumo"><Bot className="h-5 w-5" /></Button></SheetTrigger><SheetContent><SheetHeader><SheetTitle>Automações - {currentSector?.name}</SheetTitle></SheetHeader><div className="mt-6"><ScheduledSummaryConfig targetType="sector" targetId={effectiveSector} targetName={currentSector?.name || 'Setor'} /></div></SheetContent></Sheet>}{effectiveSector && effectiveSector !== geralSectorId && <Sheet><SheetTrigger asChild><Button variant="ghost" size="icon" title="Mídia e arquivos"><FolderOpen className="h-5 w-5" /></Button></SheetTrigger><SheetContent><SheetHeader><SheetTitle>Mídia e Arquivos - {currentSector?.name}</SheetTitle></SheetHeader><div className="mt-6"><ChatMediaFilter chatType="sector" chatId={effectiveSector} /></div></SheetContent></Sheet>}<span className="chat-head-sep" aria-hidden="true" /><Button variant="ghost" size="icon" onClick={() => (wide ? setPanelMode((m) => (m === 'people' ? 'stats' : 'people')) : setShowSectorUsers(!showSectorUsers))} title={(wide ? panelMode === 'people' : showSectorUsers) ? 'Ver dados da conversa' : 'Ver membros do setor'}>{(wide ? panelMode === 'people' : showSectorUsers) ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}</Button><ChatSummaryButton kind="sector" id={effectiveSector} name={currentSector?.name} /><Button variant="ghost" size="icon" onClick={() => { setShowSearch(!showSearch); if (showSearch) { setMessageSearchQuery(''); setSearchDate(null); } }} title="Buscar mensagens"><Search className="h-5 w-5" /></Button></div>
      </div>
      <PinnedBar pins={sectorActions.pins} onUnpin={sectorActions.unpin} />
      {showSearch && <div className="border-b border-border bg-card px-4 py-2"><div className="flex items-center gap-2"><div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input placeholder="Buscar por mensagem..." value={messageSearchQuery} onChange={e => setMessageSearchQuery(e.target.value)} className="pl-9 h-9 text-sm" autoFocus /></div><div className="flex items-center gap-1 flex-shrink-0"><CalendarIcon className="h-4 w-4 text-muted-foreground" /><Input type="date" value={searchDate || ''} onChange={e => setSearchDate(e.target.value || null)} className="w-[140px] h-9 text-xs" /></div>{(messageSearchQuery || searchDate) && <Button variant="ghost" size="sm" className="h-9 px-2 text-xs flex-shrink-0" onClick={() => { setMessageSearchQuery(''); setSearchDate(null); }}>Limpar</Button>}</div></div>}
      <div className="chat-history flex min-h-0 flex-1 overflow-hidden" style={sectorBackground ? { backgroundImage: `linear-gradient(rgba(255,255,255,0.10), rgba(255,255,255,0.10)), url(${sectorBackground})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}><ScrollArea className={cn('min-w-0 flex-1 px-3 py-3 sm:px-6 sm:py-4', showSectorUsers && !isMobile && !wide && 'border-r border-border')} onScrollCapture={handleViewportScroll} onTouchStart={() => { shouldAutoScrollRef.current = false; }} onWheel={(e) => { if (e.deltaY < 0) shouldAutoScrollRef.current = false; }}><div className="space-y-2">{messagesLoading ? <div className="flex justify-center py-8"><div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div> : messages.length === 0 ? <ChatEmptyState kind="empty" name={currentSector?.name} title="Comece a conversa neste setor" text={canSendMessages ? 'Seja o primeiro a enviar uma mensagem neste setor!' : 'Aguarde mensagens da sua equipe'} /> : filteredMessages.map((message, index, filteredArr) => { const prevMessage = index > 0 ? filteredArr[index - 1] : null; const msgDate = new Date(message.created_at).toDateString(); const prevDate = prevMessage ? new Date(prevMessage.created_at).toDateString() : null; const showDateSeparator = msgDate !== prevDate; return <div key={message.id} id={`msg-${message.id}`} className="transition-colors duration-500 rounded-lg">{showDateSeparator && <DateSeparator date={message.created_at} />}<ChatMessage message={message} index={index} grouped={!showDateSeparator && !!prevMessage && prevMessage.author_id === message.author_id && Date.parse(message.created_at) - Date.parse(prevMessage.created_at) < 5 * 60_000} onReply={handleReply} reactions={reactions[message.id]} onToggleReaction={toggleReaction} onScrollToMessage={handleScrollToMessage} /></div>; })}<div ref={messagesEndRef} /></div>{showScrollToBottom && <button onClick={scrollToBottom} className="fixed bottom-32 right-8 z-40 flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg hover:bg-primary/90 transition-all" title="Ir para o final"><ChevronDown className="h-5 w-5" /></button>}</ScrollArea>{showSectorUsers && !isMobile && !wide && <div className="w-72 flex-shrink-0"><SectorUsersList sectorId={effectiveSector || ''} inline /></div>}</div>
      {showSectorUsers && isMobile && <div className="absolute inset-0 z-50 bg-background"><div className="flex items-center justify-between border-b border-border p-3"><h3 className="font-semibold">Membros do Setor</h3><Button variant="ghost" size="icon" onClick={() => setShowSectorUsers(false)}><ArrowLeft className="h-5 w-5" /></Button></div><SectorUsersList sectorId={effectiveSector || ''} inline /></div>}
      <TypingIndicator typingUsers={typingUsers} />{canSendMessages ? <ChatInput onSendMessage={handleSendMessage} onTyping={sendTyping} onMention={handleMention} replyTo={replyTo} onClearReply={() => setReplyTo(null)} convKey={sectorActions.convKey} /> : <div className="border-t border-border bg-muted/50 p-4 text-center text-sm text-muted-foreground">Você só pode enviar mensagens no seu próprio setor</div>}
      <ChatPersonalizationDialog open={showSectorPersonalization} onOpenChange={setShowSectorPersonalization} chatId={effectiveSector ? `sector-${effectiveSector}` : null} chatName={currentSector?.name || 'Setor'} />
      {sectorActions.dialogs}
    </ChatActionsProvider> : chatMode === 'direct' ? (isMobile ? <div className="flex-1 overflow-hidden [&>div>div:first-child]:hidden [&>div>div:nth-child(2)]:hidden"><DirectMessageList selectedUserId={selectedUserId} onSelectUser={setSelectedUserId} /></div> : <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden !border-0 !rounded-none bg-muted/40 p-0 !shadow-none"><DirectMessageChat partnerId={selectedUserId} /></div>) : (isMobile ? <div className="flex-1 overflow-hidden [&>div>div:first-child]:hidden"><PrivateGroupList selectedGroupId={selectedGroupId} onSelectGroup={setSelectedGroupId} /></div> : <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden !border-0 !rounded-none bg-muted/40 p-0 !shadow-none"><PrivateGroupChat group={selectedGroup} /></div>)}
      </div>
      {!isMobile && profile ? <ChatInsightsPanel
        kind={chatMode === 'sectors' ? 'sector' : chatMode === 'direct' ? 'dm' : 'group'}
        id={chatMode === 'sectors' ? (effectiveSector || null) : chatMode === 'direct' ? selectedUserId : selectedGroupId}
        meId={profile.id} mode={panelMode} onModeChange={setPanelMode} /> : null}
    </div>
  </motion.div>;
}
