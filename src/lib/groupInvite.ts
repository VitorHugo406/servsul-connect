import { supabase } from '@/integrations/supabase/client';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- RPCs newer than the generated types
const sb = supabase as any;

/** Link that makes whoever opens it (same company, signed in) join the group. Group admins only. */
export async function groupInviteLink(groupId: string, regen = false): Promise<string> {
  const { data, error } = await sb.rpc('group_invite_token', { _group_id: groupId, _regen: regen });
  if (error) throw error;
  return `${window.location.origin}/?convite=${encodeURIComponent(String(data))}`;
}

/** Joins the group of the invite token and returns its id. */
export async function joinGroupByInvite(token: string): Promise<string> {
  const { data, error } = await sb.rpc('join_group_by_invite', { _token: token });
  if (error) throw error;
  return String(data);
}

export function inviteErrorText(e: unknown): string {
  const m = String((e as { message?: string })?.message || e || '');
  const i = m.indexOf('CONVITE_INVALIDO:');
  return i >= 0 ? m.slice(i + 17).trim() : 'Não foi possível entrar no grupo por este convite.';
}

const KEY = 'ewvon:pending-invite';

/** Called at boot: keeps ?convite= across the login screen (a logged-out visitor lands on /auth first). */
export function stashInviteParam() {
  try { const t = new URLSearchParams(window.location.search).get('convite'); if (t) localStorage.setItem(KEY, t); } catch { /* storage off */ }
}

/** Returns the pending invite (address or stash) and clears both, so it never runs twice. */
export function takeInviteParam(): string | null {
  let t: string | null = null;
  try {
    const u = new URL(window.location.href);
    t = u.searchParams.get('convite');
    if (t) { u.searchParams.delete('convite'); window.history.replaceState(window.history.state, '', u.pathname + u.search + u.hash); }
  } catch { /* ignore */ }
  try { t = t || localStorage.getItem(KEY); localStorage.removeItem(KEY); } catch { /* storage off */ }
  return t;
}

/** Share sheet on phones (Android app included); otherwise copy, with an old-WebView fallback. */
export async function shareOrCopy(url: string, title: string): Promise<'shared' | 'copied' | 'failed'> {
  const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
  if (typeof nav.share === 'function' && window.matchMedia?.('(max-width: 767px)').matches) {
    try { await nav.share({ title, text: title, url }); return 'shared'; }
    catch (e) { if ((e as { name?: string })?.name === 'AbortError') return 'shared'; }
  }
  try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(url); return 'copied'; } } catch { /* fallback below */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = url; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, url.length);
    const ok = document.execCommand('copy'); ta.remove();
    return ok ? 'copied' : 'failed';
  } catch { return 'failed'; }
}
