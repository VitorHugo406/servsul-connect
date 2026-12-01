// Falling snow layer (CSS transform animations only, no JS per frame). `subtle` = a few small, slow, faint flakes for
// screens people work on (Início); the full version is for the Christmas loading screen. It never takes clicks and it
// is hidden for people who ask the system for reduced motion.
import { useMemo } from 'react';
import './snowfall.css';

type Flake = { l: number; s: number; d: number; dl: number; x: number; o: number; star: boolean };

export function Snowfall({ count = 50, subtle = false, className }: { count?: number; subtle?: boolean; className?: string }) {
  const flakes = useMemo<Flake[]>(() => Array.from({ length: count }, (_, i) => {
    const r = (a: number, b: number) => a + Math.random() * (b - a);
    const star = !subtle && i % 7 === 0;
    return {
      l: r(0, 100),
      s: subtle ? r(2, 4.5) : star ? r(12, 18) : r(2.5, 7),
      d: subtle ? r(14, 24) : r(6, 13),
      dl: -r(0, subtle ? 24 : 13),
      x: r(-40, 40),
      o: subtle ? r(0.25, 0.55) : r(0.5, 1),
      star,
    };
  }), [count, subtle]);
  return (
    <div className={'snw' + (subtle ? ' snw-subtle' : '') + (className ? ' ' + className : '')} aria-hidden="true">
      {flakes.map((f, i) => (
        <i key={i} className={f.star ? 'snw-star' : undefined}
          style={{ left: `${f.l}%`, width: f.s, height: f.s, fontSize: f.s, opacity: f.o, animationDuration: `${f.d}s`, animationDelay: `${f.dl}s`, ['--snw-x' as string]: `${f.x}px` }}>
          {f.star ? '❄' : null}
        </i>
      ))}
    </div>
  );
}

export default Snowfall;
