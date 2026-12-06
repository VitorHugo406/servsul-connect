import { PdfPreview, isPdfName } from '@/components/common/PdfPreview';
import { useMentionPeople } from '@/components/chat/mentions';
import { ChatVideoButton } from '@/components/video/ChatVideoButton';
import { parseCall, CallMessageCard } from '@/components/video/VideoCallHost';
import { VoicePlayer } from '@/components/common/Voice';
import { parseVoice } from '@/lib/e2e';
import { StickerMessage, PackCard } from '@/components/common/Stickers';
import { parseSticker, parsePack } from '@/lib/stickers';
import { ChatTasksControl } from './ChatTasksControl';
import { ChatReactionBar, useChatReactions } from './ChatReactionBar';
import { useChatTypography } from '@/hooks/useChatTypography';
import { ChatSenderAvatar, ChatSenderLabel } from './ChatSenderIdentity';
import { DateSeparator } from './ChatMessage';
import { ChatFavoriteStar } from './ChatFavoriteStar';
import { ReplyQuote } from './ReplyQuote';
import { ChatEmptyState, focusConversationSearch } from './ChatEmptyState';
import { scrollChatToBottom, isNearBottom } from '@/lib/chatScroll';
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Users, Settings, UserPlus, Check, CheckCheck, Crown, Loader2, Trash2, Image, Eye, Palette, Search } from 'lucide-react';
import { ScheduledSummaryConfig } from '@/components/chat/ScheduledSummaryConfig';
import { ChatMediaFilter } from '@/components/chat/ChatMediaFilter';
import { Separator } from '@/components/ui/separator';
import { TypingIndicator } from '@/components/chat/TypingIndicator';
import { useTypingIndicator } from '@/hooks/useTypingIndicator';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { ScrollDownFab } from '@/components/chat/extras/ScrollDownFab';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { ChatInput } from '@/components/chat/ChatInput';
import { useGroupMessages, useGroupMembers, PrivateGroup, usePrivateGroups } from '@/hooks/usePrivateGroups';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { useActiveUsers } from '@/hooks/useDirectMessages';
import { useSectors } from '@/hooks/useData';
import { useAuth } from '@/contexts/AuthContext';
import { useSound } from '@/hooks/useSound';
import { UserPreviewDialog } from '@/components/user/UserPreviewDialog';
import { formatText } from '@/lib/chatFormatUtils';
import { cn } from '@/lib/utils';
import { SignedStorageImage, SignedStorageLink } from '@/components/common/SignedStorageMedia';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { ChatPersonalizationDialog, getChatBackgroundKey } from '@/components/chat/ChatPersonalizationDialog';
import { bubbleStyle, useChatBubbleColor } from '@/hooks/useChatBubbleColor';
import { useChatActions, ChatActionsProvider, MessageMoreMenu, PinnedBar } from './extras/ChatActions';
import { PollCard, parsePoll } from './extras/ChatPoll';
import { EventCard, LocationCard, TransitCard } from './extras/ChatShare';
import { parseEvent, parseLoc, parseTransit } from '@/lib/chatShare';
import { parseSummary, SummaryCard } from './extras/SummaryCard';
import { ChatSearchPanel } from './extras/ChatSearch';
import { ChatSummaryButton } from './extras/ChatSummary';

interface PrivateGroupChatProps { group: PrivateGroup | null; }

export function PrivateGroupChat({ group }: PrivateGroupChatProps) { useMentionPeople();
  const bubbleColor = useChatBubbleColor(group?.id ? `group:${group.id}` : null);
  const { className: typographyClass } = useChatTypography();
  const { profile, user } = useAuth();
  const { messages, loading, sendMessage } = useGroupMessages(group?.id || null);
  const rx = useChatReactions('group', messages.map((m) => m.id), profile?.id);
  const { members, addMember, removeMember, updateMemberRole } = useGroupMembers(group?.id || null);
  const { updateGroup, deleteGroup } = usePrivateGroups();
  const { users } = useActiveUsers();
  const { sectors } = useSectors();
  const { playMessageSent } = useSound();
  const scrollRef = useRef<HTMLDivElement>(null);
  const mentionedUsersRef = useRef<{id: string; name: string}[]>([]);
  const { typingUsers, sendTyping } = useTypingIndicator(`group-${group?.id || 'none'}`);
  const [showAddMemberDialog, setShowAddMemberDialog] = useState(false);
  const [addingMember, setAddingMember] = useState<string | null>(null);
  const [showEditAvatarDialog, setShowEditAvatarDialog] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState('');
  const [previewUserId, setPreviewUserId] = useState<string | null>(null);
  const [showDeleteGroupDialog, setShowDeleteGroupDialog] = useState(false);
  const [deletingGroup, setDeletingGroup] = useState(false);
  const [showPersonalization, setShowPersonalization] = useState(false);
  const [chatBackground, setChatBackground] = useState('');
  const actions = useChatActions({ kind: 'group', id: group?.id, convLabel: group?.name ? `grupo ${group.name}` : 'grupo', onPost: (t) => sendMessage(t) });
  const [showSearch, setShowSearch] = useState(false);
  useEffect(() => { setShowSearch(false); }, [group?.id]);

  const isAdmin = members.some(m => m.user_id === user?.id && m.role === 'admin');
  const currentMember = members.find(m => m.user_id === user?.id);

  useEffect(() => { if (isNearBottom(scrollRef.current)) requestAnimationFrame(() => scrollChatToBottom(scrollRef.current)); }, [messages.length]);
  useEffect(() => { if (group?.avatar_url) setAvatarUrl(group.avatar_url); }, [group?.avatar_url]);
  useEffect(() => {
    if (!group?.id) { setChatBackground(''); return; }
    const load = () => setChatBackground(localStorage.getItem(getChatBackgroundKey(`group-${group.id}`)) || '');
    load();
    const handler = (event: Event) => { const e = event as CustomEvent<{ chatId?: string; background?: string }>; if (e.detail?.chatId === `group-${group.id}`) setChatBackground(e.detail.background || ''); };
    window.addEventListener('nuvexa:chat-background-changed', handler);
    return () => window.removeEventListener('nuvexa:chat-background-changed', handler);
  }, [group?.id]);

  const getInitials = (name: string) => name.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase();
  const formatTime = (dateStr: string) => new Date(dateStr).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const renderMessageContent = (content: string, isOwn: boolean) => {
    const __poll = parsePoll(content); if (__poll) return <PollCard id={__poll} />; const __ev = parseEvent(content); if (__ev) return <EventCard id={__ev} />; const __loc = parseLoc(content); if (__loc) return <LocationCard loc={__loc} />; const __tr = parseTransit(content); if (__tr) return <TransitCard t={__tr} />; const __sum = parseSummary(content); if (__sum) return <SummaryCard s={__sum} />;
    const __call = parseCall(content); if (__call) return <CallMessageCard room={__call} own={isOwn} />; const __stk = parseSticker(content); if (__stk) return <StickerMessage sticker={__stk} mine={isOwn} />; const __pk = parsePack(content); if (__pk) return <PackCard id={__pk} mine={isOwn} />; const __vc = parseVoice(content); if (__vc) return <VoicePlayer voice={__vc} />;
    const lines = content.split('\n'); const textLines: string[] = []; const atts: { type: 'image' | 'file'; name: string; url: string }[] = [];
    for (const line of lines) { const imageMatch = line.match(/^📷 \[(.+?)\]\((.+?)\)$/); const fileMatch = line.match(/^📎 \[(.+?)\]\((.+?)\)$/); if (imageMatch) atts.push({ type: 'image', name: imageMatch[1], url: imageMatch[2] }); else if (fileMatch) atts.push({ type: 'file', name: fileMatch[1], url: fileMatch[2] }); else textLines.push(line); }
    const textContent = textLines.join('\n').trim();
    return <div className="space-y-2">{textContent && <p className="chat-message-text whitespace-pre-wrap break-words">{textContent.split('\n').map((line, i) => <React.Fragment key={i}>{i > 0 && <br />}{formatText(line, isOwn)}</React.Fragment>)}</p>}{atts.map((att, i) => att.type === 'image' ? <SignedStorageLink key={i} url={att.url}><SignedStorageImage url={att.url} alt={att.name} className="chat-photo max-h-[340px] w-auto max-w-[min(100%,380px)] rounded-2xl object-cover" /></SignedStorageLink> : (isPdfName(att.name)?<PdfPreview key={i} url={att.url} name={att.name} fallback={<SignedStorageLink url={att.url} className={cn('group flex w-full max-w-[300px] min-w-0 items-center gap-3 rounded-xl border p-2.5 text-left shadow-sm transition-colors','border-border/70 bg-card/60 hover:bg-muted/80')}><span className={cn('flex h-11 w-10 shrink-0 flex-col items-center justify-center rounded-lg','bg-primary/10 text-primary')}><span className="text-[10px] font-bold uppercase">{att.name.split('.').pop()?.slice(0,4)||'FILE'}</span><span className="text-[8px] opacity-70">FILE</span></span><span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold">{att.name}</span><span className={cn('mt-0.5 block text-[10px]','text-muted-foreground')}>Documento · Toque para abrir</span></span><span className={cn('shrink-0 text-lg','text-muted-foreground')}>↓</span></SignedStorageLink>}/>:<SignedStorageLink key={i} url={att.url} className={cn('group flex w-full max-w-[300px] min-w-0 items-center gap-3 rounded-xl border p-2.5 text-left shadow-sm transition-colors','border-border/70 bg-card/60 hover:bg-muted/80')}><span className={cn('flex h-11 w-10 shrink-0 flex-col items-center justify-center rounded-lg','bg-primary/10 text-primary')}><span className="text-[10px] font-bold uppercase">{att.name.split('.').pop()?.slice(0,4)||'FILE'}</span><span className="text-[8px] opacity-70">FILE</span></span><span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold">{att.name}</span><span className={cn('mt-0.5 block text-[10px]','text-muted-foreground')}>Documento · Toque para abrir</span></span><span className={cn('shrink-0 text-lg','text-muted-foreground')}>↓</span></SignedStorageLink>))}</div>;
  };
  const handleMention = useCallback((userId: string, userName: string) => { mentionedUsersRef.current.push({ id: userId, name: userName }); }, []);
  const sendMentionNotifications = useCallback(async (content: string) => {
    if (!profile || mentionedUsersRef.current.length === 0) return; const mentioned = [...mentionedUsersRef.current]; mentionedUsersRef.current = [];
    for (const m of mentioned) { if (!content.includes(`@${m.name}`)) continue; const { data: mp } = await supabase.from('profiles').select('user_id').eq('id', m.id).single(); if (!mp) continue; await supabase.rpc('create_user_notification' as any, { _target_user_id: mp.user_id, _type: 'mention', _title: 'Você foi mencionado', _message: `${profile.display_name || profile.name} mencionou você em ${group?.name || 'grupo'}: "${content.substring(0, 80)}${content.length > 80 ? '...' : ''}"`, _reference_id: group?.id || null }); }
  }, [profile, group]);
  const handleSendMessage = async (content: string, attachments?: { url: string; fileName: string; fileType: string; fileSize: number }[]) => { playMessageSent(); let fullContent = content; if (attachments?.length) fullContent += attachments.map(a => a.fileType.startsWith('image/') ? `\n📷 [${a.fileName}](${a.url})` : `\n📎 [${a.fileName}](${a.url})`).join(''); const { error } = await sendMessage(fullContent); if (error) console.error('Error sending message:', error); else await sendMentionNotifications(fullContent); };
  const handleAddMember = async (userId: string, profileId: string) => { setAddingMember(profileId); const { error } = await addMember(userId, profileId); setAddingMember(null); error ? toast.error('Erro ao adicionar membro') : toast.success('Membro adicionado!'); };
  const handleRemoveMember = async (memberId: string) => { const { error } = await removeMember(memberId); error ? toast.error('Erro ao remover membro') : toast.success('Membro removido'); };
  const handleToggleAdmin = async (memberId: string, currentRole: string) => { const newRole = currentRole === 'admin' ? 'member' : 'admin'; const { error } = await updateMemberRole(memberId, newRole); error ? toast.error('Erro ao atualizar permissão') : toast.success(newRole === 'admin' ? 'Agora é administrador!' : 'Removido como administrador'); };
  const handleUpdateAvatar = async () => { if (!group) return; const { error } = await updateGroup(group.id, { avatar_url: avatarUrl }); if (error) toast.error('Erro ao atualizar imagem'); else { toast.success('Imagem atualizada!'); setShowEditAvatarDialog(false); } };
  const handleDeleteGroup = async () => { if (!group) return; setDeletingGroup(true); const { error } = await deleteGroup(group.id); setDeletingGroup(false); if (error) toast.error('Erro ao excluir grupo'); else { toast.success('Grupo excluído com sucesso!'); setShowDeleteGroupDialog(false); } };
  const availableUsers = users.filter((u: any) => !members.some(m => m.profile_id === u.id));
  const getStatusLabel = (status: string | null | undefined) => ({ available: 'Disponível', lunch: 'Almoçando', meeting: 'Em reunião', busy: 'Ocupado', away: 'Fora de expediente', vacation: 'De férias', leave: 'De afastamento', working: 'Trabalhando' } as Record<string,string>)[status || ''] || 'Disponível';
  const getStatusColor = (status: string | null | undefined) => ({ available: 'text-green-500', lunch: 'text-orange-500', meeting: 'text-blue-500', busy: 'text-red-500', away: 'text-gray-500', vacation: 'text-blue-500', leave: 'text-red-500', working: 'text-emerald-500' } as Record<string,string>)[status || ''] || 'text-green-500';
  const backgroundStyle = chatBackground ? { backgroundImage: `linear-gradient(rgba(255,255,255,0.10), rgba(255,255,255,0.10)), url(${chatBackground})` } : undefined;

  if (!group) return <div className="chat-thread flex h-full flex-col items-center justify-center"><ChatEmptyState kind="group" title="Selecione um grupo" text="Escolha um grupo na lista ao lado para conversar com a equipe." actionLabel="Procurar grupo" onAction={focusConversationSearch} /></div>;

  return <ChatActionsProvider value={actions.ctx}><div className={cn("chat-thread flex h-full w-full min-w-0 flex-1 flex-col min-h-0", typographyClass)} {...bubbleStyle(bubbleColor)}>
    <div className="chat-thread-header flex shrink-0 items-center justify-between gap-3 px-3 py-3 sm:px-5">
      <div className="chat-head-avatar flex items-center gap-3 min-w-0"><Avatar className="h-10 w-10 shrink-0"><AvatarImage src={group.avatar_url || ''} /><AvatarFallback className="bg-primary text-primary-foreground">{getInitials(group.name)}</AvatarFallback></Avatar><div className="min-w-0"><h3 className="font-display font-semibold text-foreground truncate">{group.name}</h3><ChatFavoriteStar conversationKey={'group:' + group.id} /><p className="chat-head-status text-xs text-muted-foreground">{members.length} membros</p></div></div>
      <div className="chat-head-actions flex items-center gap-1 shrink-0">
        <ChatVideoButton conv="group" target={group.id} />
        <ChatTasksControl kind="group" chatId={group.id} onPost={(t) => sendMessage(t)} />
        <ChatSummaryButton kind="group" id={group.id} name={group.name} />
        <Button variant="ghost" size="icon" title="Buscar na conversa" aria-label="Buscar na conversa" aria-pressed={showSearch} onClick={() => setShowSearch((v) => !v)}><Search className="h-5 w-5" /></Button>
        <Button variant="ghost" size="icon" title="Personalizar chat" onClick={() => setShowPersonalization(true)}><Palette className="h-5 w-5" /></Button>
        <span className="chat-head-sep" aria-hidden="true" /><Sheet><SheetTrigger asChild><Button variant="ghost" size="icon" title="Configurações do grupo" aria-label="Configurações do grupo"><Settings className="h-5 w-5" /></Button></SheetTrigger><SheetContent className="w-full sm:max-w-md flex flex-col"><SheetHeader className="border-b border-border pb-4"><div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10"><Settings className="h-5 w-5 text-primary" /></div><div><SheetTitle>Configurações do Grupo</SheetTitle><SheetDescription className="text-xs">Gerencie membros, mídia e automações</SheetDescription></div></div></SheetHeader><ScrollArea className="flex-1 -mx-6 px-6"><div className="mt-4 space-y-5 pb-6">
          <div className="flex items-center gap-4"><Avatar className="h-16 w-16"><AvatarImage src={group.avatar_url || ''} /><AvatarFallback className="bg-primary text-primary-foreground text-xl">{getInitials(group.name)}</AvatarFallback></Avatar><div><h3 className="font-semibold text-lg">{group.name}</h3>{group.description && <p className="text-sm text-muted-foreground">{group.description}</p>}</div>{isAdmin && <Button variant="outline" size="sm" onClick={() => setShowEditAvatarDialog(true)} className="ml-auto gap-1"><Image className="h-4 w-4" />Editar</Button>}</div>
          {isAdmin && <Button onClick={() => setShowAddMemberDialog(true)} className="w-full gap-2"><UserPlus className="h-4 w-4" />Adicionar Membro</Button>}
          <div><h4 className="font-medium mb-3">Membros ({members.length})</h4><ScrollArea className="h-[300px]"><div className="space-y-2">{members.map(member => { const memberProfile = member.profile; const sector = sectors.find(s => s.id === memberProfile?.sector_id); const displayName = memberProfile?.display_name || memberProfile?.name || 'Usuário'; const isCurrentUser = member.user_id === user?.id; return <div key={member.id} className="flex items-center gap-3 p-2 rounded-2xl hover:bg-muted cursor-pointer" onClick={() => !isCurrentUser && setPreviewUserId(memberProfile?.id || null)}><Avatar className="h-10 w-10"><AvatarImage src={memberProfile?.avatar_url || ''} /><AvatarFallback className="text-sm text-white" style={{ backgroundColor: sector?.color || '#6366f1' }}>{getInitials(displayName)}</AvatarFallback></Avatar><div className="flex-1 min-w-0"><div className="flex items-center gap-2"><span className="font-medium truncate">{displayName}</span>{member.role === 'admin' && <Crown className="h-4 w-4 text-yellow-500" />}</div><p className={cn('text-xs', getStatusColor(memberProfile?.user_status))}>{getStatusLabel(memberProfile?.user_status)}</p></div>{!isCurrentUser && <Button variant="ghost" size="icon" className="h-8 w-8" onClick={e => { e.stopPropagation(); setPreviewUserId(memberProfile?.id || null); }}><Eye className="h-4 w-4" /></Button>}{isAdmin && !isCurrentUser && <div className="flex gap-1" onClick={e => e.stopPropagation()}><Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleToggleAdmin(member.id, member.role)} title={member.role === 'admin' ? 'Remover admin' : 'Tornar admin'}><Crown className={cn('h-4 w-4', member.role === 'admin' ? 'text-yellow-500' : 'text-muted-foreground')} /></Button><Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => handleRemoveMember(member.id)}><Trash2 className="h-4 w-4" /></Button></div>}</div>; })}</div></ScrollArea></div>
          <Separator className="my-2" /><div><h4 className="font-medium mb-3">Mídia e Arquivos</h4><ChatMediaFilter chatType="group" chatId={group.id} /></div>
          {isAdmin && <><Separator className="my-2" /><ScheduledSummaryConfig targetType="group" targetId={group.id} targetName={group.name} /><Button variant="destructive" className="w-full gap-2" onClick={() => setShowDeleteGroupDialog(true)}><Trash2 className="h-4 w-4" />Excluir Grupo</Button></>}
        </div></ScrollArea></SheetContent></Sheet>
      </div>
    </div>
    {showSearch ? <ChatSearchPanel kind="group" id={group.id} meId={profile?.id || ''} nameOf={(id) => { if (id === profile?.id) return 'Você'; const m = members.find((x) => x.profile_id === id); return m?.profile?.display_name || m?.profile?.name || 'Membro'; }} onClose={() => setShowSearch(false)} /> : null}
    <PinnedBar pins={actions.pins} onUnpin={actions.unpin} />
    <div className="chat-history relative min-h-0 flex-1 bg-cover bg-center" style={backgroundStyle}><ScrollArea className="h-full px-3 py-3 sm:px-6 sm:py-4">{loading ? <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div> : messages.length === 0 ? <ChatEmptyState kind="group" name={group.name} title="Comece a conversa neste grupo" text="Envie a primeira mensagem do grupo. Tudo o que a equipe combinar fica registrado aqui, com arquivos e reações." /> : <div className="space-y-2">{messages.map((message, index) => { const isOwn = message.sender_id === profile?.id; const sender = isOwn ? profile : message.sender; const senderSector = sectors.find(s => s.id === sender?.sector_id); const senderName = sender?.display_name || sender?.name || 'Usuário'; return <React.Fragment key={message.id}>{(index === 0 || new Date(messages[index - 1].created_at).toDateString() !== new Date(message.created_at).toDateString()) && <DateSeparator date={message.created_at} />}<div className={cn('cx-row flex min-w-0 items-start gap-3 sm:gap-4', isOwn && 'flex-row-reverse')}><ChatSenderAvatar name={senderName} avatarUrl={sender?.avatar_url} /><div className={cn('chat-bubble-col flex min-w-0 max-w-[calc(100%-52px)] flex-col sm:max-w-[min(82%,620px)]', isOwn && 'items-end')}><div data-msg-id={message.id} onDoubleClick={() => void rx.toggle(message.id, '❤️')} className={cn('chat-bubble min-w-0 max-w-full', isOwn ? 'chat-bubble-outgoing' : 'chat-bubble-incoming')}><ChatSenderLabel name={senderName} department={senderSector?.name} /><ReplyQuote replyId={message.reply_to_id} messages={messages} isOwn={isOwn} nameOf={(id) => { if (id === profile?.id) return 'Você'; const m = messages.find((x) => x.sender_id === id); return m?.sender?.display_name || m?.sender?.name || 'Usuário'; }}/>{renderMessageContent(message.content, isOwn)}<span className="chat-message-meta"><span>{formatTime(message.created_at)}</span>{isOwn && (message.id.startsWith('temp-') ? <Check className="h-3.5 w-3.5" /> : <CheckCheck className="h-3.5 w-3.5 text-primary" />)}</span></div><ChatReactionBar meId={profile?.id} reactions={rx.get(message.id)} isOwn={isOwn} onToggle={(e) => void rx.toggle(message.id, e)} /></div><MessageMoreMenu msg={{ id: message.id, content: message.content, created_at: message.created_at, authorName: isOwn ? 'Você' : senderName }} align={isOwn ? 'end' : 'start'} /></div></React.Fragment>; })}<div ref={scrollRef} /></div>}</ScrollArea><ScrollDownFab count={messages.length} /></div>
    <TypingIndicator typingUsers={typingUsers} />{currentMember && <ChatInput onSendMessage={handleSendMessage} onTyping={sendTyping} onMention={handleMention} convKey={actions.convKey} />}
    <Dialog open={showAddMemberDialog} onOpenChange={setShowAddMemberDialog}><DialogContent><DialogHeader><DialogTitle>Adicionar Membro</DialogTitle><DialogDescription>Selecione um usuário para adicionar ao grupo</DialogDescription></DialogHeader><ScrollArea className="max-h-[400px]"><div className="space-y-2 p-1">{availableUsers.length === 0 ? <p className="text-center text-sm text-muted-foreground py-4">Todos os usuários já estão no grupo</p> : availableUsers.map(availableUser => { const sector = sectors.find(s => s.id === availableUser.sector_id); const displayName = availableUser.display_name || availableUser.name; const isLoading = addingMember === availableUser.id; const userId = (availableUser as any).user_id; return <button key={availableUser.id} onClick={() => handleAddMember(userId, availableUser.id)} disabled={!!addingMember} className="flex w-full items-center gap-3 rounded-2xl p-3 text-left hover:bg-muted transition-colors disabled:opacity-50"><Avatar className="h-10 w-10"><AvatarImage src={availableUser.avatar_url || ''} /><AvatarFallback className="text-sm text-white" style={{ backgroundColor: sector?.color || '#6366f1' }}>{getInitials(displayName)}</AvatarFallback></Avatar><div className="flex-1"><span className="font-medium text-foreground">{displayName}</span><div className="flex items-center gap-2">{sector && <span className="text-xs text-muted-foreground">{sector.name}</span>}<span className={cn('text-xs', getStatusColor((availableUser as any).user_status))}>• {getStatusLabel((availableUser as any).user_status)}</span></div></div>{isLoading && <Loader2 className="h-4 w-4 animate-spin" />}</button>; })}</div></ScrollArea></DialogContent></Dialog>
    <Dialog open={showEditAvatarDialog} onOpenChange={setShowEditAvatarDialog}><DialogContent><DialogHeader><DialogTitle>Alterar Imagem do Grupo</DialogTitle><DialogDescription>Cole a URL de uma imagem para usar como capa do grupo</DialogDescription></DialogHeader><div className="space-y-4 py-4"><div className="flex justify-center"><Avatar className="h-24 w-24"><AvatarImage src={avatarUrl} /><AvatarFallback className="bg-primary text-primary-foreground text-2xl">{getInitials(group.name)}</AvatarFallback></Avatar></div><div className="space-y-2"><Label>URL da Imagem</Label><Input value={avatarUrl} onChange={e => setAvatarUrl(e.target.value)} placeholder="https://exemplo.com/imagem.jpg" /></div></div><DialogFooter><Button variant="outline" onClick={() => setShowEditAvatarDialog(false)}>Cancelar</Button><Button onClick={handleUpdateAvatar}>Salvar</Button></DialogFooter></DialogContent></Dialog>
    <AlertDialog open={showDeleteGroupDialog} onOpenChange={setShowDeleteGroupDialog}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Excluir Grupo</AlertDialogTitle><AlertDialogDescription>Tem certeza que deseja excluir o grupo "{group.name}"? Todas as mensagens e membros serão removidos permanentemente.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction onClick={handleDeleteGroup} disabled={deletingGroup} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">{deletingGroup ? 'Excluindo...' : 'Excluir'}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    <ChatPersonalizationDialog open={showPersonalization} onOpenChange={setShowPersonalization} chatId={group.id ? `group-${group.id}` : null} chatName={group.name} />
    <UserPreviewDialog open={!!previewUserId} onOpenChange={open => !open && setPreviewUserId(null)} profileId={previewUserId || ''} userId="" />
    {actions.dialogs}
  </div></ChatActionsProvider>;
}
