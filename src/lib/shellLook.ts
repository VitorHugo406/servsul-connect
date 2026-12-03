// Desktop shell look (owner 03/12/2026): background effect behind the system + seasonal navigation.
// Saved per browser; changed in Personalização do sistema › Fundo. Event `ewvon:shell-look` repaints the shell.
import { useEffect, useState } from 'react';
import { currentSeason, type SeasonId } from '@/lib/season';

export type ShellBg = 'auto' | 'plain' | 'season' | 'aurora' | 'mesh' | 'bokeh' | 'grid' | 'waves' | 'photo';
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
];
const KB = 'ewvon:shell-bg';
const KS = 'ewvon:season-ui';
const KP = 'ewvon:shell-photo';

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } window.dispatchEvent(new Event('ewvon:shell-look')); };

export interface ShellLook { bg: ShellBg; seasonNav: boolean; photo: number; season: SeasonId | null; effective: Exclude<ShellBg, 'auto'> }

export function getShellLook(): ShellLook {
  const saved = read(KB) as ShellBg | null;
  const bg: ShellBg = saved && SHELL_BGS.some((b) => b.id === saved) ? saved : 'auto';
  const seasonNav = read(KS) !== 'off';
  const photo = Math.min(6, Math.max(1, Number(read(KP)) || 1));
  const season = currentSeason();
  let effective: Exclude<ShellBg, 'auto'> = bg === 'auto' ? (season ? 'season' : 'mesh') : bg;
  if (effective === 'season' && !season) effective = 'mesh';
  return { bg, seasonNav, photo, season, effective };
}
export const setShellBg = (bg: ShellBg) => write(KB, bg);
export const setSeasonNav = (on: boolean) => write(KS, on ? 'on' : 'off');
export const setShellPhoto = (n: number) => write(KP, String(n));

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
