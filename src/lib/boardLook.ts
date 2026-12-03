/** Personalização visual do quadro (kanban do PC), salva por pessoa e por mural no navegador. */
import type React from 'react';

export type BoardLook = {
  /** Tom das colunas: escuro (texto claro) ou claro (texto escuro). */
  tone: 'dark' | 'light';
  /** Cor de fundo das colunas (hex). */
  colBg: string;
  /** Opacidade do fundo das colunas, 10–100 (100 = sólido). */
  opacity: number;
  /** Desfoque do vidro em px, 0–30 (0 = sem vidro). */
  blur: number;
  /** Cards na cor sólida da coluna ou claros. */
  cards: 'solid' | 'light';
  /** Card aberto com fundo de vidro escuro. */
  glassCard: boolean;
};

export const DEFAULT_LOOK: BoardLook = { tone: 'dark', colBg: '#16181d', opacity: 62, blur: 18, cards: 'solid', glassCard: true };

export const LOOK_PRESETS: { id: string; label: string; hint: string; look: BoardLook }[] = [
  { id: 'glass-dark', label: 'Vidro escuro', hint: 'Padrão', look: DEFAULT_LOOK },
  { id: 'glass-light', label: 'Vidro claro', hint: 'Colunas claras translúcidas', look: { tone: 'light', colBg: '#ffffff', opacity: 70, blur: 18, cards: 'solid', glassCard: true } },
  { id: 'solid-dark', label: 'Sólido escuro', hint: 'Mais leve, sem desfoque', look: { tone: 'dark', colBg: '#1b1d22', opacity: 100, blur: 0, cards: 'solid', glassCard: true } },
  { id: 'solid-light', label: 'Sólido claro', hint: 'Colunas brancas e cards claros', look: { tone: 'light', colBg: '#ffffff', opacity: 100, blur: 0, cards: 'light', glassCard: false } },
];

export const COL_SWATCHES = ['#16181d', '#1f2937', '#0f172a', '#1e1b2e', '#14261f', '#2a1a14', '#ffffff', '#f1f5f9', '#eef2ff', '#fdf6ec'];

const key = (boardId: string) => `ewvon:kb-look:${boardId}`;

export function loadLook(boardId: string): BoardLook {
  try {
    const raw = localStorage.getItem(key(boardId)) || localStorage.getItem('ewvon:kb-look');
    if (raw) return { ...DEFAULT_LOOK, ...JSON.parse(raw) };
  } catch { /* storage blocked */ }
  return DEFAULT_LOOK;
}

export function saveLook(boardId: string, look: BoardLook) {
  try {
    localStorage.setItem(key(boardId), JSON.stringify(look));
    localStorage.setItem('ewvon:kb-look', JSON.stringify(look)); // vale como padrão para murais ainda não personalizados
  } catch { /* storage blocked */ }
}

/** Classes + variáveis CSS aplicadas ao contêiner das colunas. */
export function lookProps(look: BoardLook): { className: string; style: React.CSSProperties } {
  return {
    className: `kb-board kb-tone-${look.tone} kb-cards-${look.cards}${look.blur > 0 && look.opacity < 100 ? ' kb-glass' : ''}`,
    style: {
      '--kb-colbg': look.colBg,
      '--kb-alpha': `${Math.max(10, Math.min(100, look.opacity))}%`,
      '--kb-blur': `${Math.max(0, Math.min(30, look.blur))}px`,
    } as React.CSSProperties,
  };
}
