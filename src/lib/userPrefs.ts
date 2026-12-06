// Visual preferences are PERSONAL (owner 03/12/2026): they live in localStorage, which the browser shares between every
// account that signs in on it, so the keys below are swapped per user. The browser keeps the active user's values in the
// plain keys (so every screen keeps reading them as before); `ewvon:prefs-owner` says whose they are, and switching user
// stores them as `ewvon:prefs@<old uid>` and loads `ewvon:prefs@<new uid>` (nothing saved = system defaults).
const KEYS = [
  'nuvexa:ui-personalization', 'theme',
  'ewvon:shell-bg', 'ewvon:shell-photo', 'ewvon:shell-deco', 'ewvon:shell-int', 'ewvon:shell-img', 'ewvon:shell-surface', 'ewvon:shell-op', 'ewvon:shell-blur', 'ewvon:season-ui',
  'ewvon:kb-look', 'ewvon:nt-look', 'ewvon:card-wide', 'ewvon:home-activity', 'ewvon:tl-deps',
];
const PREFIXES = ['ewvon:kb-look:', 'ewvon:board-view:'];
const OWNER = 'ewvon:prefs-owner';
const isPersonal = (k: string) => KEYS.includes(k) || PREFIXES.some((p) => k.startsWith(p));

/** Makes the plain preference keys belong to `uid`. Returns true when the stored values were swapped. */
export function switchPrefsOwner(uid: string | null | undefined): boolean {
  if (!uid) return false;
  try {
    const ls = window.localStorage;
    const owner = ls.getItem(OWNER);
    if (owner === uid) return false;
    if (!owner) { ls.setItem(OWNER, uid); return false; } // first run: what is here belongs to whoever signs in first
    const mine: Record<string, string> = {};
    const all: string[] = [];
    for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k && isPersonal(k)) all.push(k); }
    for (const k of all) { const v = ls.getItem(k); if (v != null) mine[k] = v; ls.removeItem(k); }
    try { ls.setItem(`ewvon:prefs@${owner}`, JSON.stringify(mine)); } catch { /* full storage: the old user's look is lost, never mixed */ }
    const next = ls.getItem(`ewvon:prefs@${uid}`);
    if (next) { try { const o = JSON.parse(next) as Record<string, string>; for (const k in o) if (isPersonal(k)) ls.setItem(k, o[k]); } catch { /* ignore */ } }
    ls.setItem(OWNER, uid);
    window.dispatchEvent(new Event('ewvon:shell-look'));
    window.dispatchEvent(new CustomEvent('nuvexa:ui-personalization-changed'));
    return true;
  } catch { return false; }
}

/** Boot: before React paints, adopt the signed-in user's values (the session token in storage names the user). */
export function bootPrefsOwner() {
  try {
    const ls = window.localStorage;
    for (let i = 0; i < ls.length; i++) {
      const k = ls.key(i);
      if (!k || !/^sb-.*-auth-token$/.test(k)) continue;
      const uid = (JSON.parse(ls.getItem(k) || '{}') as { user?: { id?: string } }).user?.id;
      if (uid) switchPrefsOwner(uid);
      return;
    }
  } catch { /* ignore */ }
}
