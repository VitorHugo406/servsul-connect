// Files inside the Android app (owner 01/12/2026: opening the monthly report PDF closed the app). The WebView hands
// every download to Android's DownloadManager, which only accepts http(s): a `blob:` URL (our in-memory files) made it
// fall back to ACTION_VIEW on blob:, which no app handles — an uncaught exception that killed the app (APK ≤ 2.2.2).
// So inside the app we NEVER click a blob: link: storage files go out as a short signed https link with
// "Content-Disposition: attachment" (DownloadManager saves it in Downloads and notifies), and a file that only exists
// in this device's cache is handed to the native `saveFile` bridge (APK 2.2.3+).
import { supabase } from '@/integrations/supabase/client';
import { maskUrl } from '@/lib/maskUrl';

type Native = { saveFile?: (name: string, mime: string, b64: string) => void };
const nat = (): Native | null => (typeof window !== 'undefined' ? ((window as unknown as { EwvonNative?: Native }).EwvonNative ?? null) : null);
export const inNativeApp = () => !!nat();

const toast = (m: string) => window.dispatchEvent(new CustomEvent('ew:toast', { detail: m }));

/** Starts a native download of an https URL without leaving the page. */
export function nativeDownloadUrl(url: string) {
  const f = document.createElement('iframe');
  f.style.display = 'none';
  f.src = maskUrl(url);
  document.body.appendChild(f);
  window.setTimeout(() => f.remove(), 60_000);
  toast('Baixando… o arquivo vai para Downloads');
}

/** Signed download link of a storage object (null when the server copy no longer exists). */
export async function signedDownloadUrl(bucket: string, path: string, name: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 600, { download: name || true });
  return error || !data?.signedUrl ? null : data.signedUrl;
}

/** Hands an in-memory file to the app (APK 2.2.3+). Returns false on older apps. */
export async function nativeSaveBlob(blob: Blob, name: string): Promise<boolean> {
  const n = nat();
  if (!n || typeof n.saveFile !== 'function') return false;
  const b64 = await new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1] || '');
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
  n.saveFile(name || 'arquivo', blob.type || 'application/octet-stream', b64);
  return true;
}

// Safety net for every other in-memory download in the code (CSV/PDF exports, signature images…): inside the app a
// click on a blob:/data: link is caught before the WebView sees it and goes to the native bridge instead.
let guarded = false;
export function installNativeDownloadGuard() {
  if (guarded || !inNativeApp()) return;
  guarded = true;
  document.addEventListener('click', (e) => {
    const a = (e.target as Element | null)?.closest?.('a[href^="blob:"], a[href^="data:"]') as HTMLAnchorElement | null;
    if (!a) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const name = a.getAttribute('download') || 'arquivo';
    void (async () => {
      try {
        const blob = await (await fetch(a.href)).blob();
        if (!(await nativeSaveBlob(blob, name))) toast('Atualize o app para salvar este arquivo no aparelho');
      } catch { toast('Não foi possível salvar o arquivo'); }
    })();
  }, true);
}
