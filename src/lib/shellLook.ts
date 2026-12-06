// Desktop shell look (owner 03/12/2026): background effect behind the system + seasonal navigation.
// Saved per browser; changed in Personalização do sistema › Fundo. Event `ewvon:shell-look` repaints the shell.
import { useEffect, useState } from 'react';
import { currentSeason, type SeasonId } from '@/lib/season';

export type ShellBg = 'auto' | 'plain' | 'season' | 'aurora' | 'mesh' | 'bokeh' | 'grid' | 'waves' | 'photo' | 'image';
export type ShellDeco = 'lights' | 'beams' | 'shapes';
export const SHELL_BGS: { id: ShellBg; name: string; hint: string }[] = [
  { id: 'auto', name: 'Automático', hint: 'Data comemorativa quando houver; nos outros dias, Degradê suave' },
  { id: 'plain', name: 'Liso', hint: 'Sem efeitos' },
  { id: 'season', name: 'Data comemorativa', hint: 'Natal, Ano Novo, Páscoa… (só na época)' },
  { id: 'aurora', name: 'Aurora', hint: 'Luzes na cor da empresa, em movimento lento' },
  { id: 'mesh', name: 'Degradê suave', hint: 'Manchas de cor paradas' },
  { id: 'bokeh', name: 'Bolhas de luz', hint: 'Círculos desfocados flutuando' },
  { id: 'grid', name: 'Grade tech', hint: 'Grade fina com brilho' },
  { id: 'waves', name: 'Ondas', hint: 'Ondas suaves no rodapé' },
  { id: 'photo', name: 'Escritório', hint: 'Foto corporativa com véu' },
  { id: 'image', name: 'Minha imagem', hint: 'Envie uma foto ou arte sua' },
];
export const SHELL_DECOS: { id: ShellDeco; name: string; hint: string }[] = [
  { id: 'lights', name: 'Pisca-pisca', hint: 'Cordão de luzes coloridas no alto da tela' },
  { id: 'beams', name: 'Faixas de luz', hint: 'Feixes de luz suaves na diagonal' },
  { id: 'shapes', name: 'Elementos', hint: 'Formas leves flutuando ao fundo' },
];
const KB = 'ewvon:shell-bg';
const KS = 'ewvon:season-ui';
const KP = 'ewvon:shell-photo';
const KD = 'ewvon:shell-deco';
const KI = 'ewvon:shell-int';
const KM = 'ewvon:shell-img';
const KF = 'ewvon:shell-surface';
const KO = 'ewvon:shell-op';
const KL = 'ewvon:shell-blur';

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } window.dispatchEvent(new Event('ewvon:shell-look')); };

export interface ShellLook { bg: ShellBg; seasonNav: boolean; photo: number; season: SeasonId | null; effective: Exclude<ShellBg, 'auto'>; deco: ShellDeco[]; intensity: 1 | 2 | 3; image: string | null;
  /** personal surface (owner 06/12/2026, like the mural's Personalização): glass or solid, panel opacity 20–100 (null = default), blur 0–30 px for the navigation and side panels (null = default 18) */
  surface: 'glass' | 'solid'; opacity: number | null; blur: number | null }

export function getShellLook(): ShellLook {
  const saved = read(KB) as ShellBg | null;
  const bg: ShellBg = saved && SHELL_BGS.some((b) => b.id === saved) ? saved : 'auto';
  const seasonNav = read(KS) !== 'off';
  const photo = Math.min(6, Math.max(1, Number(read(KP)) || 1));
  const season = currentSeason();
  let effective: Exclude<ShellBg, 'auto'> = bg === 'auto' ? (season ? 'season' : 'mesh') : bg;
  if (effective === 'season' && !season) effective = 'mesh';
  let deco: ShellDeco[] = [];
  try { const d = JSON.parse(read(KD) || '[]'); if (Array.isArray(d)) deco = d.filter((x) => SHELL_DECOS.some((s) => s.id === x)); } catch { /* ignore */ }
  const iv = Number(read(KI)); const intensity = (iv === 1 || iv === 3 ? iv : 2) as 1 | 2 | 3;
  const image = read(KM);
  if (effective === 'image' && !image) effective = 'mesh';
  const surface = read(KF) === 'solid' ? 'solid' : 'glass';
  const ov = Number(read(KO)); const opacity = read(KO) && ov >= 20 && ov <= 100 ? Math.round(ov) : null;
  const bv = Number(read(KL)); const blur = read(KL) !== null && read(KL) !== '' && bv >= 0 && bv <= 30 ? Math.round(bv) : null;
  return { bg, seasonNav, photo, season, effective, deco, intensity, image, surface, opacity, blur };
}
export const setShellBg = (bg: ShellBg) => write(KB, bg);
export const setSeasonNav = (on: boolean) => write(KS, on ? 'on' : 'off');
export const setShellPhoto = (n: number) => write(KP, String(n));
export const setShellDeco = (d: ShellDeco[]) => write(KD, JSON.stringify(d));
export const setShellIntensity = (n: 1 | 2 | 3) => write(KI, String(n));
export const setShellSurface = (v: 'glass' | 'solid') => write(KF, v);
export const setShellOpacity = (n: number) => write(KO, String(n));
export const setShellBlur = (n: number) => write(KL, String(n));
export const resetShellSurface = () => { try { localStorage.removeItem(KF); localStorage.removeItem(KO); localStorage.removeItem(KL); } catch { /* ignore */ } window.dispatchEvent(new Event('ewvon:shell-look')); };
/** Saves a downscaled copy of the person's image (data URL) for the 'image' background. Returns false when storage is full. */
export async function setShellImage(file: File): Promise<boolean> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    const k = Math.min(1, 1920 / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    let data = c.toDataURL('image/webp', 0.8); if (!data.startsWith('data:image/webp')) data = c.toDataURL('image/jpeg', 0.8);
    try { localStorage.setItem(KM, data); } catch { return false; }
    write(KB, 'image');
    return true;
  } finally { URL.revokeObjectURL(url); }
}

export function useShellLook(): ShellLook {
  const [look, setLook] = useState(getShellLook);
  useEffect(() => {
    const up = () => setLook(getShellLook());
    window.addEventListener('ewvon:shell-look', up);
    window.addEventListener('storage', up);
    const t = window.setInterval(up, 60_000 * 30); // date changes (season starts/ends) while open
    return () => { window.removeEventListener('ewvon:shell-look', up); window.removeEventListener('storage', up); window.clearInterval(t); };
  }, []);
  return look;
}
