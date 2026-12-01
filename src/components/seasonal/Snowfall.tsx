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
  // Snow is drawn as 3 tiled layers of dots that only slide (3 compositor layers instead of dozens of animated
  // flakes with shadows — the per-flake version stuttered on phones, owner 01/12/2026)
  const field = useMemo(() => {
    if (kind !== 'snow') return null;
    // seeded: every loader instance draws the SAME snow, so a loader replacing another (boot curtain) never jumps
    let seed = subtle ? 7 : 3;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    const r = (a: number, b: number) => a + rnd() * (b - a);
    return [
      { tile: 260, n: subtle ? 3 : 9, rad: subtle ? [1, 1.6] : [1.2, 2.2], dur: subtle ? 26 : 13, op: 0.55 },
      { tile: 340, n: subtle ? 2 : 7, rad: subtle ? [1.6, 2.2] : [2, 3.2], dur: subtle ? 20 : 9, op: 0.8 },
      { tile: 420, n: subtle ? 1 : 5, rad: subtle ? [2, 2.6] : [3, 4.4], dur: subtle ? 16 : 6.5, op: 1 },
    ].map((l) => ({
      ...l,
      bg: Array.from({ length: l.n }, () => { const rr = r(l.rad[0], l.rad[1]); return `radial-gradient(circle at ${r(0, l.tile).toFixed(0)}px ${r(0, l.tile).toFixed(0)}px, var(--snw-dot) 0 ${rr.toFixed(1)}px, transparent ${(rr + 1).toFixed(1)}px)`; }).join(','),
    }));
  }, [kind, subtle]);
  if (field) {
    return (
      <div className={'snw snw-field' + (subtle ? ' snw-subtle' : '') + (className ? ' ' + className : '')} aria-hidden="true">
        {field.map((l, i) => <i key={i} style={{ backgroundImage: l.bg, backgroundSize: `${l.tile}px ${l.tile}px`, top: -l.tile, opacity: l.op, animationDuration: `${l.dur}s`, ['--tile' as string]: `${l.tile}px` }} />)}
      </div>
    );
  }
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
