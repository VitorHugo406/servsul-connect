// The database address (…supabase.co) must never be visible to people (owner 06/12/2026): not in links they open,
// copy or hover, not in downloads (the browser's download list and the Android notification show the source), not
// in e-mails. Files are served through ewvon.com/arquivos/… (vercel.json rewrites it to the storage), so every URL
// that leaves the page goes through `maskUrl`. <img>/<video> sources stay direct (never shown, and no extra hop).
const RX = /https:\/\/scslfueixmuolkmgdslk\.supabase\.co\/storage\/v1\//g;
export const PUBLIC_FILES = 'https://ewvon.com/arquivos/';

function base(): string | null {
  if (typeof location === 'undefined') return null;
  const h = location.hostname;
  // the rewrite exists on every deployment of the project (the Android app runs on ewvon.vercel.app)
  if (h === 'ewvon.com' || h.endsWith('.ewvon.com') || h.endsWith('.vercel.app')) return location.origin + '/arquivos/';
  return null; // local dev server: no rewrite there
}

export function maskUrl(u: string): string;
export function maskUrl(u: string | null | undefined): string | null | undefined;
export function maskUrl(u: string | null | undefined) {
  if (!u || typeof u !== 'string' || !u.includes('.supabase.co/storage/v1/')) return u;
  const b = base();
  return b ? u.replace(RX, b) : u;
}

/** For text that leaves the browser (e-mail signatures, HTML code to copy): always the public domain. */
export const maskForExport = (s: string) => (s ? s.replace(RX, PUBLIC_FILES) : s);

let installed = false;
/** Catch-all: links, window.open and the clipboard never carry the database address. */
export function installUrlMask() {
  if (installed || typeof window === 'undefined' || !base()) return;
  installed = true;
  const fix = (e: Event) => {
    const a = (e.target as Element | null)?.closest?.('a[href*=".supabase.co/storage/v1/"]') as HTMLAnchorElement | null;
    if (a) a.href = maskUrl(a.href) as string;
  };
  // hover (status bar), focus, right click (copy link), touch and click all see the masked address
  for (const ev of ['pointerover', 'focusin', 'pointerdown', 'contextmenu', 'click', 'auxclick']) document.addEventListener(ev, fix, true);
  // programmatic downloads (a.click() on a detached link never reaches document listeners)
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    if (this.href && this.href.includes('.supabase.co/storage/v1/')) this.href = maskUrl(this.href) as string;
    return click.call(this);
  };
  const open = window.open.bind(window);
  window.open = ((url?: string | URL, ...rest: unknown[]) => open(typeof url === 'string' ? maskUrl(url) : url, ...(rest as [string?, string?]))) as typeof window.open;
  const cb = navigator.clipboard;
  if (cb?.writeText) {
    const wt = cb.writeText.bind(cb);
    try { cb.writeText = (t: string) => wt(maskForExport(t)); } catch { /* read-only in some browsers */ }
  }
  const assign = window.location.assign.bind(window.location);
  try { window.location.assign = (u: string | URL) => assign(typeof u === 'string' ? (maskUrl(u) as string) : u); } catch { /* ignore */ }
}
