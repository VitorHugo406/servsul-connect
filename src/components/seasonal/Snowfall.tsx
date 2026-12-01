// Seasonal particle layer (CSS transform/opacity animations only, no JS per frame): snow, confetti, hearts, petals,
// balloons, bats, sparkles, eggs, embers and firework bursts. `subtle` = a few small, slow, faint pieces for screens
// people work on (Início); the full version is for the seasonal loading screen. It never takes clicks and it is hidden
// for people who ask the system for reduced motion. Themes and dates: src/lib/season.ts.
import { useMemo } from 'react';
import type { ParticleKind } from '@/lib/season';
import './snowfall.css';

type P = { l: number; t: number; s: number; d: number; dl: number; x: number; o: number; c: string; star: boolean };

const GLYPH: Partial<Record<ParticleKind, string>> = { hearts: '♥', bats: '🦇', sparkles: '✦' };

export function Snowfall({ kind = 'snow', count = 50, subtle = false, colors = ['#fff'], className }: { kind?: ParticleKind; count?: number; subtle?: boolean; colors?: string[]; className?: string }) {
  const items = useMemo<P[]>(() => Array.from({ length: count }, (_, i) => {
    const r = (a: number, b: number) => a + Math.random() * (b - a);
    const star = kind === 'snow' && !subtle && i % 7 === 0;
    const big = kind === 'balloons' ? [16, 28] : kind === 'bats' ? [16, 30] : kind === 'bursts' ? [1, 1] : kind === 'hearts' ? [10, 22] : kind === 'eggs' ? [10, 18] : kind === 'sparkles' ? [8, 16] : kind === 'petals' ? [8, 14] : kind === 'confetti' ? [5, 9] : [2.5, 7];
    const small = kind === 'balloons' ? [10, 14] : kind === 'bats' ? [10, 14] : kind === 'hearts' ? [7, 11] : kind === 'eggs' ? [7, 10] : kind === 'sparkles' ? [6, 10] : kind === 'petals' ? [6, 9] : kind === 'confetti' ? [3, 6] : [2, 4.5];
    const [a, b] = subtle ? small : big;
    const slow = kind === 'balloons' || kind === 'bats' ? 1.6 : 1;
    return {
      l: r(0, 100), t: r(4, 92),
      s: star ? r(12, 18) : r(a, b),
      d: (subtle ? r(16, 26) : kind === 'bursts' ? r(2.2, 3.4) : kind === 'sparkles' ? r(1.6, 3.2) : r(6, 13)) * slow,
      dl: -r(0, subtle ? 26 : 13),
      x: r(-40, 40),
      o: subtle ? r(0.3, 0.6) : r(0.6, 1),
      c: colors[i % colors.length],
      star,
    };
  }), [kind, count, subtle, colors]);
  return (
    <div className={`snw snw-${kind}` + (subtle ? ' snw-subtle' : '') + (className ? ' ' + className : '')} aria-hidden="true">
      {items.map((p, i) => {
        const style: Record<string, string | number> = {
          left: `${p.l}%`, opacity: p.o, animationDuration: `${p.d}s`, animationDelay: `${p.dl}s`, '--snw-x': `${p.x}px`, '--c': p.c,
        };
        if (kind === 'bursts' || kind === 'sparkles') style.top = `${kind === 'bursts' ? p.t * 0.6 + 4 : p.t}%`;
        if (kind === 'bats') { style.top = `${p.t * 0.7}%`; style.left = '0'; }
        if (GLYPH[kind] || p.star) style.fontSize = p.s; else { style.width = p.s; style.height = kind === 'confetti' ? p.s * 1.7 : kind === 'balloons' ? p.s * 1.25 : kind === 'eggs' ? p.s * 1.3 : p.s; }
        if (kind === 'bursts') return <i key={i} style={style}>{Array.from({ length: 12 }, (_, k) => <b key={k} style={{ ['--a' as string]: `${k * 30}deg` }} />)}</i>;
        return <i key={i} className={p.star ? 'snw-star' : undefined} style={style}>{p.star ? '❄' : GLYPH[kind] || null}</i>;
      })}
    </div>
  );
}

export default Snowfall;
