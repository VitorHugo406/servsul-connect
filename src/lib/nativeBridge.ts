// The Android app (WebView) exposes window.EwvonNative. After login the site registers this phone as a device of the
// signed-in person, so the app's background service can deliver messages and ring calls without Chrome or Firebase.
import { supabase } from '@/integrations/supabase/client';

type Native = { isNative(): boolean; getDevice(): string; getDeviceProfile(): string; setDevice(secret: string, profileId: string): void; clearDevice(): void; setBirthday?(mmdd: string): void; setBirthdayInfo?(mmdd: string, firstName: string): void; setBarStyle?(mode: string): void };
const native = (): Native | null => (typeof window !== 'undefined' ? ((window as unknown as { EwvonNative?: Native }).EwvonNative ?? null) : null);
export const isNativeApp = () => !!native();

export async function ensureNativeDevice(profileId: string) {
  const n = native(); if (!n) return;
  try {
    const cur = n.getDevice(), owner = n.getDeviceProfile();
    if (cur && (owner === profileId || owner === 'dev')) return;
    if (cur) { try { await (supabase as any).rpc('native_unregister', { _secret: cur }); } catch { /* ignore */ } n.clearDevice(); }   // another person's phone registration
    const { data, error } = await (supabase as any).rpc('native_register', { _label: navigator.userAgent.slice(0, 70) });
    if (!error && typeof data === 'string' && data) n.setDevice(data, profileId);
  } catch { /* retried on the next open */ }
}

export async function clearNativeDevice() {
  const n = native(); if (!n) return;
  try { const cur = n.getDevice(); if (cur) await (supabase as any).rpc('native_unregister', { _secret: cur }); } catch { /* ignore */ }
  n.clearDevice();
}

/** Tells the app the signed-in person's birthday (MM-DD, no year) and first name: the launcher icon celebrates that day and the app sends a "Feliz aniversário" notification. */
export function syncNativeBirthday(birthDate: string | null | undefined, name?: string | null) {
  const mmdd = birthDate && /^\d{4}-\d{2}-\d{2}/.test(birthDate) ? birthDate.slice(5, 10) : '';
  const first = (name || '').trim().split(/\s+/)[0] || '';
  // the web/app opening uses it too (src/lib/season.ts: birthday theme on the loader before login data loads)
  try { if (mmdd) localStorage.setItem('ewvon:bday', JSON.stringify({ md: mmdd, name: first })); else localStorage.removeItem('ewvon:bday'); } catch { /* ignore */ }
  const n = native(); if (!n) return;
  try { if (typeof n.setBirthdayInfo === 'function') n.setBirthdayInfo(mmdd, first); else if (typeof n.setBirthday === 'function') n.setBirthday(mmdd); } catch { /* older app */ }
}

/** Android app 2.1.8+: the system bars are transparent; dark icons on a light page, light icons on a dark one. */
export function setNativeBarStyle(light: boolean) {
  const n = native();
  try { if (n && typeof n.setBarStyle === 'function') n.setBarStyle(light ? 'light' : 'dark'); } catch { /* older app */ }
}
