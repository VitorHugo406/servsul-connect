import { StickerPicker } from '@/components/common/Stickers';
import { stickerContent } from '@/lib/stickers';
import { useState, useRef, useCallback, useEffect } from 'react';
import { Send, Smile, Sticker, Paperclip, Image as ImageIcon, X, FileText, Loader2, Plus, AtSign, Hash, BarChart3, Clock, CalendarPlus, MapPin, BusFront } from 'lucide-react';
import { CreatePollDialog } from './extras/ChatPoll';
import { CreateEventDialog, ShareLocationDialog, ShareTransitDialog } from './extras/ChatShareDialogs';
import { ScheduleMessageDialog, useScheduledMessages } from './extras/ChatSchedule';
import { useDbFeature } from '@/hooks/useDbFeature';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { motion, AnimatePresence } from 'framer-motion';
import { useFileUpload } from '@/hooks/useFileUpload';
import { CardMentionPicker, formatCardMention } from './CardMentionPicker';
import { UserMentionPicker } from './UserMentionPicker';
import { AI_SENDER_ID } from '@/lib/systemSender';
import { ComposerMirror } from '@/components/ewwon/msgbody';
import { MentionXLayer, backspaceMention, cleanMentions, mentionToken, removeMentionAt, useMentionPeople } from './mentions';
import '@/components/common/liveFormat.css';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ChatEmojiGrid } from './ChatEmojiGrid';

interface Attachment { file: File; preview?: string; }
interface ReplyTo { id: string; content: string; author?: { name: string; display_name: string | null } | null; }
interface ChatInputProps {
  onSendMessage: (message: string, attachments?: { url: string; fileName: string; fileType: string; fileSize: number }[], replyToId?: string) => void;
  hideAttachment?: boolean;
  onTyping?: () => void;
  onMention?: (userId: string, userName: string) => void;
  replyTo?: ReplyTo | null;
  onClearReply?: () => void;
  /** Conversation key (sector:<id> / group:<id> / dm:<a>:<b>): turns on polls and scheduled messages in the "+" menu. */
  convKey?: string | null;
}

const EMOJI_LIST = ['😀', '😂', '😍', '🤔', '👍', '👏', '🎉', '🔥', '❤️', '✅', '🚀', '💪', '😊', '👋', '🙏', '💡'];

export function ChatInput({ onSendMessage, hideAttachment = false, onTyping, onMention, replyTo, onClearReply, convKey }: ChatInputProps) {
  const pollsOn = useDbFeature('polls') && !!convKey;
  const sched = useScheduledMessages(convKey || null);
  const [showPoll, setShowPoll] = useState(false);
  const [showSchedule, setShowSchedule] = useState(false);
  const [showEvent, setShowEvent] = useState(false);
  const [showLoc, setShowLoc] = useState(false);
  const [showTransit, setShowTransit] = useState(false);
  const [message, setMessage] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showStickers, setShowStickers] = useState(false);
  const [showPlus, setShowPlus] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [uploadingFileName, setUploadingFileName] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [showCardPicker, setShowCardPicker] = useState(false);
  const [cardQuery, setCardQuery] = useState('');
  const [showUserPicker, setShowUserPicker] = useState(false);
  const [userQuery, setUserQuery] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [scrollTick, setScrollTick] = useState(0);
  useMentionPeople();
  const placeCaret = (c: number) => requestAnimationFrame(() => { const el = inputRef.current; if (el) { el.focus(); el.setSelectionRange(c, c); } });
  const mirrorRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const { uploadFile, uploading, limitReached, weeklyLimit, isMainAdmin } = useFileUpload();
  const effectiveLimitReached = limitReached && !isMainAdmin;

  const handleSubmit = useCallback(async () => {
    if (isSending) return;
    const trimmedMessage = cleanMentions(message).trim();
    if (!trimmedMessage && attachments.length === 0) return;

    setIsSending(true);
    const currentMessage = trimmedMessage;
    const currentAttachments = [...attachments];
    setShowCardPicker(false);

    try {
      const uploadedAttachments: { url: string; fileName: string; fileType: string; fileSize: number }[] = [];
      for (const attachment of currentAttachments) {
        setUploadingFileName(attachment.file.name);
        setUploadProgress(0);
        const result = await uploadFile(attachment.file, 'attachments', setUploadProgress, { chat: true });
        if (!result) {
          toast.error(`Não foi possível enviar "${attachment.file.name}". O arquivo continua anexado para tentar novamente.`);
          return;
        }
        uploadedAttachments.push(result);
      }

      await onSendMessage(currentMessage, uploadedAttachments.length > 0 ? uploadedAttachments : undefined, replyTo?.id);
      setMessage('');
      setAttachments(prev => {
        prev.forEach(item => { if (item.preview) URL.revokeObjectURL(item.preview); });
        return [];
      });
    } catch (error) {
      console.error('Error sending message:', error);
      toast.error('Não foi possível concluir o envio. Confira a conexão e tente novamente.');
    } finally {
      setUploadingFileName(null);
      setUploadProgress(0);
      setIsSending(false);
    }
  }, [message, attachments, isSending, uploadFile, onSendMessage, replyTo?.id]);

  const handleEmojiSelect = (emoji: string) => { setMessage(prev => prev + emoji); setShowEmojiPicker(false); inputRef.current?.focus(); };
  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); if (!showCardPicker && !showUserPicker) handleSubmit(); }
    if (e.key === 'Backspace' && !e.ctrlKey && !e.altKey && !e.metaKey) {
      const el = e.currentTarget;
      if (el.selectionStart === el.selectionEnd) {
        const r = backspaceMention(message, el.selectionStart);
        if (r) { e.preventDefault(); setMessage(r.text); placeCaret(r.caret); return; }
      }
    }
    if (e.key === 'Escape') { if (showCardPicker) setShowCardPicker(false); if (showUserPicker) setShowUserPicker(false); }
  }, [handleSubmit, showCardPicker, showUserPicker]);
  const adjustTextareaHeight = useCallback(() => {
    const textarea = inputRef.current; if (!textarea) return;
    textarea.style.height = 'auto';
    const maxHeight = 20 * 5 + 12;
    textarea.style.height = `${Math.min(textarea.scrollHeight, maxHeight)}px`;
    textarea.style.overflowY = textarea.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }, []);
  useEffect(() => { adjustTextareaHeight(); }, [message, adjustTextareaHeight]);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setMessage(val); onTyping?.();
    const cursorPos = e.target.selectionStart;
    const textBeforeCursor = val.substring(0, cursorPos);
    const hashMatch = textBeforeCursor.match(/#(\w*)$/);
    if (hashMatch) { setShowCardPicker(true); setCardQuery(hashMatch[1]); } else { setShowCardPicker(false); setCardQuery(''); }
    const atMatch = textBeforeCursor.match(/@(\w*)$/);
    if (atMatch) { setShowUserPicker(true); setUserQuery(atMatch[1]); } else { setShowUserPicker(false); setUserQuery(''); }
  };
  const handleUserSelect = (user: { id: string; name: string; display_name: string | null }) => {
    const displayName = user.display_name || user.name;
    const cursorPos = inputRef.current?.selectionStart || message.length;
    const textBeforeCursor = message.substring(0, cursorPos);
    const atIndex = textBeforeCursor.lastIndexOf('@');
    const token = user.id === AI_SENDER_ID ? `@${displayName} ` : mentionToken(displayName);
    setMessage(message.substring(0, atIndex) + token + message.substring(cursorPos));
    setShowUserPicker(false); setUserQuery(''); placeCaret(atIndex + token.length); if (user.id !== AI_SENDER_ID) onMention?.(user.id, displayName);
  };
  const handleCardSelect = (task: any) => {
    const mention = formatCardMention(task);
    const cursorPos = inputRef.current?.selectionStart || message.length;
    const textBeforeCursor = message.substring(0, cursorPos);
    const hashIndex = textBeforeCursor.lastIndexOf('#');
    setMessage(message.substring(0, hashIndex) + mention + message.substring(cursorPos));
    setShowCardPicker(false); setCardQuery(''); inputRef.current?.focus();
  };
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files; if (!files) return;
    const newAttachments: Attachment[] = [];
    for (let i = 0; i < files.length; i++) { const file = files[i]; newAttachments.push({ file, preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined }); }
    setAttachments(prev => [...prev, ...newAttachments]); e.target.value = '';
  };
  const removeAttachment = (index: number) => {
    setAttachments(prev => { const next = [...prev]; if (next[index]?.preview) URL.revokeObjectURL(next[index]?.preview ?? ""); next.splice(index, 1); return next; });
  };

  return <div className="chat-composer relative z-20 shrink-0 px-2 pt-2 sm:px-4 sm:pt-3" style={{ paddingBottom: 'max(0.35rem, var(--ew-sabottom,env(safe-area-inset-bottom,0px)))' }} onSubmit={e => e.preventDefault()}>
    {replyTo && <div className="mb-1.5 flex items-start gap-2 rounded-lg border-l-2 border-primary bg-muted/60 px-3 py-1.5"><div className="min-w-0 flex-1"><span className="text-xs font-semibold text-primary">{replyTo.author?.display_name || replyTo.author?.name || 'Usuário'}</span><p className="truncate text-xs text-muted-foreground">{replyTo.content.substring(0, 120)}</p></div><button onClick={onClearReply} className="flex-shrink-0 text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button></div>}
    {sched.pending > 0 ? <div className="cx-composer-chips"><button type="button" className="cx-chip" onClick={() => setShowSchedule(true)}><Clock className="h-3.5 w-3.5" />{sched.pending === 1 ? '1 mensagem agendada' : `${sched.pending} mensagens agendadas`}</button></div> : null}
    {convKey ? <CreateEventDialog open={showEvent} onOpenChange={setShowEvent} convKey={convKey} onSend={(c) => onSendMessage(c)} /> : null}
    <ShareLocationDialog open={showLoc} onOpenChange={setShowLoc} onSend={(c) => onSendMessage(c)} />
    <ShareTransitDialog open={showTransit} onOpenChange={setShowTransit} onSend={(c) => onSendMessage(c)} />
    {pollsOn ? <CreatePollDialog open={showPoll} onOpenChange={setShowPoll} convKey={convKey || null} onSend={(c) => onSendMessage(c)} /> : null}
    {sched.enabled ? <ScheduleMessageDialog open={showSchedule} onOpenChange={(o) => { setShowSchedule(o); if (!o) void sched.reload(); }} convKey={convKey || null} initialText={cleanMentions(message).trim()} rows={sched.rows} onChanged={() => void sched.reload()} onScheduled={() => setMessage('')} /> : null}
    {showCardPicker && <CardMentionPicker query={cardQuery} onSelect={handleCardSelect} onClose={() => setShowCardPicker(false)} />}
    {showUserPicker && <UserMentionPicker query={userQuery} onSelect={handleUserSelect} onClose={() => setShowUserPicker(false)} />}
    <AnimatePresence>{attachments.length > 0 && <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="mb-2 flex max-h-[210px] flex-col gap-1.5 overflow-y-auto overscroll-contain pr-1 scrollbar-thin scrollbar-thumb-muted-foreground/30 scrollbar-track-transparent">{attachments.map((attachment, index) => { const isCurrentUpload = isSending && uploadingFileName === attachment.file.name; const isQueued = isSending && !isCurrentUpload; return <div key={attachment.file.name + '-' + attachment.file.size + '-' + index} className="flex min-w-0 items-center gap-3 rounded-2xl border border-border/60 bg-card/75 px-3 py-2 shadow-sm backdrop-blur-xl"><div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted">{attachment.preview ? <img src={attachment.preview} alt={attachment.file.name} className="h-full w-full object-cover" /> : <div className="flex h-full w-full flex-col items-center justify-center gap-0.5 rounded-xl bg-primary/10 text-primary"><FileText className="h-4 w-4" /><span className="max-w-full truncate px-1 text-[8px] font-bold uppercase">{attachment.file.name.split(".").pop()?.slice(0, 5) || "ARQ"}</span></div>}</div><div className="min-w-0 flex-1"><p className="truncate text-xs font-medium text-foreground">{attachment.file.name}</p><p className="mt-0.5 text-[11px] text-muted-foreground">{(attachment.file.size / 1024 / 1024).toFixed(2)} MB · {isCurrentUpload ? 'Enviando arquivo…' : isQueued ? 'Na fila de envio' : 'Pronto para enviar'}</p>{isCurrentUpload && <div className="mt-1.5"><div className="mb-1 flex items-center justify-between text-[10px] text-muted-foreground"><span>Enviando</span><span className="font-semibold tabular-nums text-primary">{uploadProgress}%</span></div><div className="h-1.5 overflow-hidden rounded-full bg-muted/80"><div className="h-full rounded-full bg-primary transition-[width] duration-150 ease-out" style={{ width: `${uploadProgress}%` }} /></div></div>}</div>{isCurrentUpload || isQueued ? <Loader2 className={`h-4 w-4 shrink-0 ${isCurrentUpload ? 'animate-spin text-primary' : 'text-muted-foreground/60'}`} /> : <button type="button" disabled={isSending} onClick={() => removeAttachment(index)} aria-label={`Remover ${attachment.file.name}`} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"><X className="h-4 w-4" /></button>}</div>; })}</motion.div>}</AnimatePresence>
    <div className={"chat-composer-box relative z-10 flex items-end gap-1 rounded-lg border border-border bg-card p-1.5 transition-colors focus-within:border-primary/50 sm:gap-1.5" + (/@ewvon\s?ai/i.test(message) ? " ai-glow" : "")}>
      {!hideAttachment ? <div className="chat-composer-attach flex shrink-0 items-center gap-0.5"><Button type="button" title="Enviar imagem" aria-label="Enviar imagem" variant="ghost" size="icon" className={`h-8 w-8 rounded-full sm:h-9 sm:w-9 ${effectiveLimitReached ? 'cursor-not-allowed text-muted-foreground/40' : 'text-muted-foreground hover:text-foreground'}`} onClick={() => { if (effectiveLimitReached) { toast.error(`Limite semanal de ${weeklyLimit} arquivos atingido. Tente novamente na próxima semana.`); return; } imageInputRef.current?.click(); }} disabled={uploading}><ImageIcon className="h-4 w-4 sm:h-5 sm:w-5" /></Button><Button type="button" variant="ghost" size="icon" title="Anexar arquivo" aria-label="Anexar arquivo" className={`h-8 w-8 rounded-full sm:h-9 sm:w-9 ${effectiveLimitReached ? 'cursor-not-allowed text-muted-foreground/40' : 'text-muted-foreground hover:text-foreground'}`} onClick={() => { if (effectiveLimitReached) { toast.error(`Limite semanal de ${weeklyLimit} arquivos atingido. Tente novamente na próxima semana.`); return; } fileInputRef.current?.click(); }} disabled={uploading}><Paperclip className="h-4 w-4 sm:h-5 sm:w-5" /></Button></div> : null}
      <div className="chat-composer-tools flex shrink-0 items-center gap-0.5">
        <Popover open={showEmojiPicker} onOpenChange={setShowEmojiPicker}><PopoverTrigger asChild><Button type="button" variant="ghost" size="icon" title="Emojis" aria-label="Emojis" className="h-8 w-8 rounded-full text-muted-foreground hover:bg-background/70 hover:text-foreground sm:h-9 sm:w-9"><Smile className="h-4 w-4 sm:h-5 sm:w-5" /></Button></PopoverTrigger><PopoverContent side="top" align="start" collisionPadding={12} className="chat-emoji-popover z-[500] w-auto p-2"><ChatEmojiGrid emojis={EMOJI_LIST} onSelect={handleEmojiSelect} label="Escolher emoji" /></PopoverContent></Popover>
        {!hideAttachment ? <Popover open={showStickers} onOpenChange={setShowStickers}><PopoverTrigger asChild><Button type="button" variant="ghost" size="icon" title="Figurinhas" aria-label="Figurinhas" className="h-8 w-8 rounded-full text-muted-foreground hover:bg-background/70 hover:text-foreground sm:h-9 sm:w-9"><Sticker className="h-4 w-4 sm:h-5 sm:w-5" /></Button></PopoverTrigger><PopoverContent side="top" align="start" collisionPadding={12} className="z-[500] w-[360px] max-w-[calc(100vw-24px)] p-3"><StickerPicker notify={(t) => toast(t)} onPick={(st) => { setShowStickers(false); onSendMessage(stickerContent(st)); }} onSendContent={(c) => { setShowStickers(false); onSendMessage(c); }} /></PopoverContent></Popover> : null}<Popover open={showPlus} onOpenChange={setShowPlus}><PopoverTrigger asChild><Button type="button" variant="ghost" size="icon" title="Mais opções" aria-label="Mais opções" className="chat-plus h-8 w-8 rounded-full text-muted-foreground"><Plus className="h-4 w-4 sm:h-5 sm:w-5" /></Button></PopoverTrigger><PopoverContent side="top" align="end" collisionPadding={12} className="chat-plus-menu z-[500] w-56 p-1"><button type="button" className="chat-plus-item" onClick={() => { setShowPlus(false); setMessage(prev => prev + (prev && !prev.endsWith(' ') ? ' @' : '@')); setShowUserPicker(true); setUserQuery(''); inputRef.current?.focus(); }}><AtSign className="h-4 w-4" />Mencionar pessoa</button><button type="button" className="chat-plus-item" onClick={() => { setShowPlus(false); setMessage(prev => prev + (prev && !prev.endsWith(' ') ? ' #' : '#')); setShowCardPicker(true); setCardQuery(''); inputRef.current?.focus(); }}><Hash className="h-4 w-4" />Vincular card</button>{pollsOn ? <button type="button" className="chat-plus-item" onClick={() => { setShowPlus(false); setShowPoll(true); }}><BarChart3 className="h-4 w-4" />Criar enquete</button> : null}{sched.enabled ? <button type="button" className="chat-plus-item" onClick={() => { setShowPlus(false); setShowSchedule(true); }}><Clock className="h-4 w-4" />Agendar mensagem</button> : null}{convKey ? <button type="button" className="chat-plus-item" onClick={() => { setShowPlus(false); setShowEvent(true); }}><CalendarPlus className="h-4 w-4" />Marcar evento ou reunião</button> : null}<button type="button" className="chat-plus-item" onClick={() => { setShowPlus(false); setShowLoc(true); }}><MapPin className="h-4 w-4" />Enviar localização</button><button type="button" className="chat-plus-item" onClick={() => { setShowPlus(false); setShowTransit(true); }}><BusFront className="h-4 w-4" />Linha de ônibus ou trem</button></PopoverContent></Popover>
      </div>
      <input ref={fileInputRef} type="file" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.zip,.txt" className="hidden" onChange={handleFileSelect} /><input ref={imageInputRef} type="file" multiple accept="image/*" className="hidden" onChange={handleFileSelect} />
      <div className="ewf-pc relative min-w-0 flex-1"><div aria-hidden="true" ref={mirrorRef} className="ewf-mirror pointer-events-none absolute inset-0 overflow-hidden whitespace-pre-wrap break-words px-2 py-1.5 text-[15px] leading-5 text-foreground sm:text-sm"><ComposerMirror text={message} /></div><textarea ref={inputRef} value={message} onChange={handleChange} onKeyDown={handleKeyDown} onScroll={() => { if (mirrorRef.current && inputRef.current) mirrorRef.current.scrollTop = inputRef.current.scrollTop; setScrollTick((v) => v + 1); }} aria-label="Mensagem" placeholder="Digite uma mensagem" rows={1} style={{ overflow: 'hidden' }} className="relative z-[1] block w-full resize-none border-0 bg-transparent px-2 py-1.5 text-[15px] leading-5 placeholder:text-muted-foreground/70 focus:outline-none focus:ring-0 sm:text-sm" /><MentionXLayer mirrorRef={mirrorRef} text={message} tick={scrollTick} onRemove={(st, ln) => { setMessage((m) => removeMentionAt(m, st, ln)); placeCaret(st); }} /></div>
      <Button type="button" onClick={handleSubmit} data-ready={message.trim() || attachments.length > 0 ? "true" : "false"} disabled={(!message.trim() && attachments.length === 0) || uploading || isSending} title="Enviar mensagem" aria-label="Enviar mensagem" className="h-9 w-9 shrink-0 rounded-lg bg-primary p-0 text-primary-foreground shadow-none hover:bg-primary/90 disabled:opacity-40"><Send className="h-4 w-4" /></Button>
    </div>
  </div>;
}
