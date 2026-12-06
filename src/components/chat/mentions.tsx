// Mentions drawn as chips: small photo + name.
//
// * In messages (PC ChatMessage / groups / DMs via formatText, phone MsgBody via RichText) every "@Full Name"
//   of a colleague of the company becomes a chip (`.mch`). Names come from a small shared store loaded once.
// * In the composer (PC ChatInput and phone composer, both a transparent textarea over `ComposerMirror`) a mention
//   picked from the list is written with invisible spaces around the name (TOKEN_RE) that reserve room for the photo
//   and the "×" — and the mirror
//   draws it as a tinted box with the photo over the "@" (`.ewm`). `MentionXLayer` puts clickable "×" buttons over
//   the reserved space; Backspace right after a mention removes it whole. `cleanMentions` strips the EM SPACEs
//   before sending, so the stored text stays "@Full Name …" (push mention matching is unchanged).
import { Fragment, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { AI_SENDER_ID } from '@/lib/systemSender';
import './mentions.css';

export type MentionPerson = { id: string; name: string; photo: string | null };

let people: MentionPerson[] = [];
let byName = new Map<string, MentionPerson>();
let byId = new Map<string, MentionPerson>();
let names: string[] = [];
let state: 'idle' | 'loading' | 'ready' = 'idle';
let ver = 0;
const subs = new Set<() => void>();

function setPeople(list: MentionPerson[]) {
  people = list;
  byName = new Map();
  byId = new Map();
  for (const p of list) if (!byId.has(p.id)) byId.set(p.id, p);
  for (const p of list) if (p.name && !byName.has(p.name.toLowerCase())) byName.set(p.name.toLowerCase(), p);
  byName.set('ewvonai', { id: AI_SENDER_ID, name: 'EwvonAI', photo: null });
  names = [...byName.keys()].sort((a, b) => b.length - a.length);
  ver++;
  subs.forEach((f) => f());
}

export function loadMentionPeople(force = false) {
  if (state === 'loading' || (state === 'ready' && !force)) return;
  state = 'loading';
  void (async () => {
    try {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) { state = 'idle'; return; }
      const { data: me } = await supabase.from('profiles').select('company_id').eq('user_id', u.user.id).maybeSingle();
      let q = supabase.from('profiles').select('id, name, display_name, avatar_url').eq('is_active', true);
      if (me?.company_id) q = q.eq('company_id', me.company_id);
      const { data } = await q.limit(2000);
      const list: MentionPerson[] = [];
      for (const r of (data || []) as { id: string; name: string | null; display_name: string | null; avatar_url: string | null }[]) {
        const photo = r.avatar_url && /^https:\/\//.test(r.avatar_url) ? r.avatar_url : null;
        // Both the display name and the full name are valid ways to mention someone.
        for (const n of new Set([r.display_name, r.name].filter(Boolean) as string[])) list.push({ id: r.id, name: n.trim(), photo });
      }
      state = 'ready';
      setPeople(list);
    } catch { state = 'idle'; }
  })();
}

/** Re-renders the caller when the people list arrives. */
export function useMentionPeople() {
  useEffect(() => { loadMentionPeople(); }, []);
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => ver);
}

/** Person by profile id (first name registered = display name when there is one). */
export function personById(id: string): MentionPerson | null { if (state === 'idle') loadMentionPeople(); return byId.get(id) || null; }

export function findPerson(name: string): MentionPerson | null { return byName.get(name.trim().toLowerCase()) || null; }

const WORD = /[\p{L}\p{N}_]/u;
/** Splits text into plain strings and mentions of known people ("@" + full name, case-insensitive). */
export function splitMentions(text: string): (string | { p: MentionPerson; raw: string })[] {
  if (state === 'idle') loadMentionPeople();
  if (!names.length || text.indexOf('@') < 0) return [text];
  const out: (string | { p: MentionPerson; raw: string })[] = [];
  const low = text.toLowerCase();
  let last = 0;
  for (let i = text.indexOf('@'); i >= 0; i = text.indexOf('@', i + 1)) {
    if (i > 0 && WORD.test(text[i - 1])) continue; // e-mail addresses
    let hit: string | null = null;
    for (const n of names) {
      if (low.startsWith(n, i + 1) && !WORD.test(text[i + 1 + n.length] || '')) { hit = n; break; }
    }
    if (!hit) continue;
    if (i > last) out.push(text.slice(last, i));
    out.push({ p: byName.get(hit)!, raw: text.slice(i, i + 1 + hit.length) });
    last = i + 1 + hit.length;
    i = last - 1;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const HUES = [210, 152, 28, 270, 340, 190, 45, 120];
function hue(s: string) { let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return HUES[h % HUES.length]; }
function initials(s: string) { const p = s.trim().split(/\s+/); return ((p[0]?.[0] || '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase(); }

function MiniAvatar({ name, photo, ai, cls }: { name: string; photo: string | null; ai?: boolean; cls: string }) {
  const [bad, setBad] = useState(false);
  if (ai) return <span className={cls + ' mch-ai'} aria-hidden="true" />;
  if (photo && !bad) return <img className={cls} src={photo} alt="" loading="lazy" onError={() => setBad(true)} />;
  const h = hue(name);
  return <span className={cls} aria-hidden="true" style={{ background: `hsl(${h} 62% 86%)`, color: `hsl(${h} 55% 28%)` }}>{initials(name).slice(0, 1)}</span>;
}

/** Chip used inside sent messages. */
export function MentionChip({ p, raw }: { p: MentionPerson; raw: string }) {
  const name = raw.slice(1);
  return <span className="mch" title={p.name}><MiniAvatar name={p.name} photo={p.photo} ai={p.id === AI_SENDER_ID} cls="mch-av" /><span className="mch-n">{name}</span></span>;
}

/** formatText / RichText helper: renders known mentions as chips and passes the rest to `plain`. */
export function withMentions(text: string, plain: (s: string, k: string) => ReactNode, k = 'm'): ReactNode[] {
  return splitMentions(text).map((part, i) => typeof part === 'string' ? <Fragment key={k + i}>{plain(part, k + i)}</Fragment> : <MentionChip key={k + i} p={part.p} raw={part.raw} />);
}

// ---------- composer ----------
// Picked mention in the composer: "@" EM-SPACE name EN-SPACE EM-SPACE 2 THIN-SPACES. The invisible spaces only reserve
// room in the textarea: photo + gap after the "@", gap + "×" + end padding after the name.
const TOKEN_RE = /@\u2003([^@\n\u2002\u2003\u2009\u2009]{1,80})\u2002\u2003\u2009\u2009/g;

/** Splits composer text into plain strings and picked mentions ("@Name\u2003"). */
export function splitComposerMentions(text: string): (string | { start: number; len: number; name: string })[] {
  const out: (string | { start: number; len: number; name: string })[] = [];
  let last = 0;
  for (const m of text.matchAll(TOKEN_RE)) {
    if (m.index! > last) out.push(text.slice(last, m.index));
    out.push({ start: m.index!, len: m[0].length, name: m[1] });
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Mirror rendering of a picked mention: same glyphs as the textarea (widths unchanged), tinted box, photo over "@". */
export function ComposerMention({ name, start, len }: { name: string; start: number; len: number }) {
  const p = findPerson(name);
  return <span className="ewm" data-ms={start} data-ml={len}><span className="ewm-at">{'@\u2003'}<MiniAvatar name={name} photo={p?.photo || null} ai={p?.id === AI_SENDER_ID} cls="ewm-av" /></span>{name}{'\u2002'}<span className="ewm-sp">{'\u2003'}</span>{'\u2009\u2009'}</span>;
}

/** Text that goes to the server: the reserved spaces are removed. */
export function cleanMentions(text: string) { return text.replace(TOKEN_RE, '@$1'); }
export function mentionToken(name: string) { return `@\u2003${name}\u2002\u2003\u2009\u2009 `; }

/** Backspace right after a mention (or after its trailing space) removes the whole mention. Returns the new state or null. */
export function backspaceMention(text: string, caret: number): { text: string; caret: number } | null {
  const before = text.slice(0, caret);
  const m = /@\u2003[^@\n\u2002\u2003\u2009\u2009]{1,80}\u2002\u2003\u2009\u2009 ?$/.exec(before);
  if (!m) return null;
  return { text: before.slice(0, m.index) + text.slice(caret), caret: m.index };
}

/** Clickable "×" over each mention's reserved space. Place it inside the same positioned wrapper as the mirror. */
export function MentionXLayer({ mirrorRef, text, tick, onRemove }: { mirrorRef: RefObject<HTMLDivElement>; text: string; tick?: number; onRemove: (start: number, len: number) => void }) {
  const layer = useRef<HTMLDivElement>(null);
  const [xs, setXs] = useState<{ s: number; l: number; x: number; y: number; h: number }[]>([]);
  const [rz, setRz] = useState(0);
  useEffect(() => {
    const el = mirrorRef.current; if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setRz((v) => v + 1)); ro.observe(el); return () => ro.disconnect();
  }, [mirrorRef]);
  useLayoutEffect(() => {
    const m = mirrorRef.current, L = layer.current;
    if (!m || !L || text.indexOf('\u2003') < 0) { setXs((v) => (v.length ? [] : v)); return; }
    const base = L.getBoundingClientRect();
    const next: typeof xs = [];
    m.querySelectorAll<HTMLElement>('.ewm').forEach((chip) => {
      const sp = chip.querySelector('.ewm-sp'); if (!sp) return;
      const rects = sp.getClientRects(); const r = rects[rects.length - 1]; if (!r) return;
      next.push({ s: Number(chip.dataset.ms), l: Number(chip.dataset.ml), x: r.left - base.left + r.width / 2, y: r.top - base.top + r.height / 2, h: r.height });
    });
    setXs(next);
  }, [text, tick, rz, mirrorRef]);
  return (
    <div ref={layer} className="ewm-layer" aria-hidden={xs.length ? undefined : true}>
      {xs.map((x) => (
        <button key={x.s + ':' + x.l} type="button" className="ewm-x" tabIndex={-1} aria-label="Remover menção" title="Remover menção"
          style={{ left: x.x, top: x.y }} onMouseDown={(e) => e.preventDefault()} onClick={(e) => { e.stopPropagation(); onRemove(x.s, x.l); }}>
          <svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 2l6 6M8 2L2 8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" fill="none" /></svg>
        </button>
      ))}
    </div>
  );
}

/** Removes the mention at [start, start+len) and the space after it. */
export function removeMentionAt(text: string, start: number, len: number) {
  return text.slice(0, start) + text.slice(start + len).replace(/^ /, '');
}
