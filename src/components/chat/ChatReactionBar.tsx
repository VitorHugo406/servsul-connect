// Reactions for direct and private-group messages on desktop, shared with the
// Ewwon mobile app through the chat_reactions table (same five quick emojis).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SmilePlus } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { withCompany } from '@/lib/companyScope';
import { cn } from '@/lib/utils';
import { reactedJustNow, reactionBurst } from '@/lib/reactionFx';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ChatEmojiGrid } from './ChatEmojiGrid';
import { REACTION_EMOJIS } from '@/lib/chatReactionEmojis';
import { personById, useMentionPeople } from './mentions';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sb = supabase as any;
export const QUICK_REACTIONS = ['👍', '❤️', '😂', '🎉', '🙏'];

interface Row { message_id: string; emoji: string; profile_id: string }

export function useChatReactions(kind: 'dm' | 'group', messageIds: string[], meId?: string) {
  const [rows, setRows] = useState<Row[]>([]);
  const ids = useMemo(() => messageIds.filter((id) => id && !id.startsWith('temp-')), [messageIds]);
  const key = ids.join(',');

  useEffect(() => {
    if (!ids.length) { setRows([]); return; }
    let alive = true;
    void sb.from('chat_reactions').select('message_id,emoji,profile_id').in('message_id', ids.slice(-200)).then(({ data }: { data: Row[] | null }) => { if (alive) setRows(data || []); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    const ch = sb.channel(`chat-reactions-${kind}-${Date.now()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_reactions' }, (p: { eventType: string; new: Row; old: Row }) => {
        const r = p.eventType === 'DELETE' ? p.old : p.new;
        if (!r?.message_id) return;
        setRows((rs) => {
          const rest = rs.filter((x) => !(x.message_id === r.message_id && x.emoji === r.emoji && x.profile_id === r.profile_id));
          return p.eventType === 'DELETE' ? rest : [...rest, r];
        });
      })
      .subscribe();
    return () => { void sb.removeChannel(ch); };
  }, [kind]);

  const get = useCallback((messageId: string) => {
    const map = new Map<string, { emoji: string; count: number; mine: boolean; who: string[] }>();
    for (const r of rows) {
      if (r.message_id !== messageId) continue;
      const cur = map.get(r.emoji) || { emoji: r.emoji, count: 0, mine: false, who: [] };
      cur.count += 1;
      cur.who.push(r.profile_id);
      if (r.profile_id === meId) cur.mine = true;
      map.set(r.emoji, cur);
    }
    return [...map.values()];
  }, [rows, meId]);

  const toggle = useCallback(async (messageId: string, emoji: string) => {
    if (!meId || messageId.startsWith('temp-')) return;
    const mine = rows.some((r) => r.message_id === messageId && r.emoji === emoji && r.profile_id === meId);
    setRows((rs) => (mine ? rs.filter((r) => !(r.message_id === messageId && r.emoji === emoji && r.profile_id === meId)) : [...rs, { message_id: messageId, emoji, profile_id: meId }]));
    const res = mine
      ? await sb.from('chat_reactions').delete().eq('message_id', messageId).eq('profile_id', meId).eq('emoji', emoji)
      : await sb.from('chat_reactions').insert(withCompany({ chat_kind: kind, message_id: messageId, profile_id: meId, emoji }));
    if (res.error && res.error.code !== '23505') console.warn('reaction', res.error);
  }, [rows, meId, kind]);

  return { get, toggle };
}

/** Emojis whose chip just appeared because the user reacted here: they get the mobile "boom" for 700ms. */
export function useReactionBoom(emojis: string[]) {
  const prev = useRef<string[] | null>(null);
  const [boom, setBoom] = useState<string[]>([]);
  const key = emojis.join('|');
  useEffect(() => {
    const before = prev.current; prev.current = emojis;
    if (!before || !reactedJustNow()) return;
    const added = emojis.filter((e) => !before.includes(e));
    if (!added.length) return;
    setBoom(added);
    const t = window.setTimeout(() => setBoom([]), 700);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return boom;
}

export type RxPerson = { id: string; name: string; photo: string | null; mine: boolean };
export type RxItem = { emoji: string; count: number; mine: boolean; people: RxPerson[] };

const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';

/** WhatsApp-style reactions: ONE compact pill under the bubble (up to 3 emojis, most used first, + total) and a
 *  panel with tabs "Todas N" / each emoji and the list of people; your own row removes your reaction. */
export function ReactionPill({ items, isOwn, onToggle, boom }: { items: RxItem[]; isOwn: boolean; onToggle: (emoji: string, origin: Element | null) => void; boom?: boolean }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<string>('all');
  const sorted = useMemo(() => items.map((r, i) => ({ r, i })).sort((a, b) => b.r.count - a.r.count || a.i - b.i).map((x) => x.r), [items]);
  const total = sorted.reduce((n, r) => n + r.count, 0);
  const cur = tab === 'all' || !sorted.some((r) => r.emoji === tab) ? 'all' : tab;
  const rows = useMemo(() => {
    const src = cur === 'all' ? sorted : sorted.filter((r) => r.emoji === cur);
    const out: { p: RxPerson; emoji: string }[] = [];
    for (const r of src) for (const p of r.people) out.push({ p, emoji: r.emoji });
    return out.sort((a, b) => Number(b.p.mine) - Number(a.p.mine));
  }, [sorted, cur]);
  if (!sorted.length) return null;
  const mine = sorted.some((r) => r.mine);
  return (
    <Popover open={open} onOpenChange={(v) => { setOpen(v); if (v) setTab('all'); }}>
      <PopoverTrigger asChild>
        <button type="button" className={cn('chat-rxpill', mine && 'is-mine', boom && 'boom')} aria-label={`${total} ${total === 1 ? 'reação' : 'reações'}. Ver quem reagiu`}>
          <span className="chat-rxpill-e">{sorted.slice(0, 3).map((r) => <span key={r.emoji}>{r.emoji}</span>)}</span>
          {total > 1 ? <b>{total}</b> : null}
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" align={isOwn ? 'end' : 'start'} sideOffset={6} collisionPadding={12} avoidCollisions className="chat-rxpanel z-[500] w-[300px] p-0" onOpenAutoFocus={(e) => e.preventDefault()}>
        <div className="chat-rxtabs" role="tablist" aria-label="Reações">
          <button type="button" role="tab" aria-selected={cur === 'all'} className={cn(cur === 'all' && 'on')} onClick={() => setTab('all')}>Todas <b>{total}</b></button>
          {sorted.map((r) => (
            <button key={r.emoji} type="button" role="tab" aria-selected={cur === r.emoji} className={cn(cur === r.emoji && 'on')} onClick={() => setTab(r.emoji)}><span>{r.emoji}</span> <b>{r.count}</b></button>
          ))}
        </div>
        <div className="chat-rxlist">
          {rows.length === 0 ? <p className="chat-rxnone">Carregando quem reagiu…</p> : rows.map(({ p, emoji }) => {
            const body = <>
              <span className="chat-rxav">{p.photo ? <img src={p.photo} alt="" /> : initials(p.name)}</span>
              <span className="chat-rxnm"><span>{p.mine ? 'Você' : p.name}</span>{p.mine ? <small>Clique para remover</small> : null}</span>
              <span className="chat-rxem">{emoji}</span>
            </>;
            return p.mine
              ? <button key={`${p.id}-${emoji}`} type="button" className="chat-rxrow is-mine" onClick={(e) => { onToggle(emoji, e.currentTarget); if (rows.length <= 1) setOpen(false); }}>{body}</button>
              : <div key={`${p.id}-${emoji}`} className="chat-rxrow">{body}</div>;
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function ChatReactionBar({ reactions, isOwn, onToggle, meId }: { reactions: { emoji: string; count: number; mine: boolean; who?: string[] }[]; isOwn: boolean; onToggle: (emoji: string) => void; meId?: string }) {
  useMentionPeople();
  const [open, setOpen] = useState(false);
  const boom = useReactionBoom(reactions.map((r) => r.emoji));
  const toggle = (emoji: string, origin: Element | null) => {
    if (!reactions.some((r) => r.emoji === emoji && r.mine)) reactionBurst(origin, emoji);
    onToggle(emoji);
  };
  const items: RxItem[] = reactions.map((r) => ({
    emoji: r.emoji, count: r.count, mine: r.mine,
    people: (r.who || []).map((id) => { const p = personById(id); return { id, name: p?.name || 'Usuário', photo: p?.photo || null, mine: !!meId && id === meId }; }),
  }));
  return (
    <div className={cn('chat-reactions', isOwn && 'is-own')}>
      <ReactionPill items={items} isOwn={isOwn} onToggle={toggle} boom={boom.length > 0} />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild><button type="button" className="chat-reaction-add" aria-label="Reagir"><SmilePlus className="h-3.5 w-3.5" /></button></PopoverTrigger>
        <PopoverContent side="top" align={isOwn ? 'end' : 'start'} collisionPadding={12} avoidCollisions className="chat-emoji-popover chat-rx-popover z-[500] w-auto p-2">
          <ChatEmojiGrid emojis={REACTION_EMOJIS} label="Escolher reação" onSelect={(e, origin) => { toggle(e, origin ?? null); setOpen(false); }} />
        </PopoverContent>
      </Popover>
    </div>
  );
}
