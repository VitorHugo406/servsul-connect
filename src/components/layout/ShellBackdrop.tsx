// Background layer behind the desktop shell (navigation pills + main panel). CSS-only motion (transform/opacity),
// never clickable, static for reduced motion. Choice: src/lib/shellLook.ts (Personalização › Fundo).
import { useEffect } from 'react';
import { useShellLook } from '@/lib/shellLook';
import { SEASONS } from '@/lib/season';
import { Snowfall } from '@/components/seasonal/Snowfall';
import '@/styles/shell-look.css';

const TINT: Record<string, string> = { aniversario: '#ffcf3f', natal: '#e03344', anonovo: '#d4af37', carnaval: '#ff3fa4', pascoa: '#f7b7d2', maes: '#ff8fb8', namorados: '#ff4d6d', junina: '#ff9f1c', criancas: '#3f8cff', halloween: '#ff8c1a' };

export function ShellBackdrop() {
  const look = useShellLook();
  const { effective, season, seasonNav, photo, deco, intensity, image, surface, opacity, blur } = look;
  const th = season ? SEASONS[season] : null;

  // performance guard: modest machines (few cores / little memory) or a slow first measurement (median frame > 28 ms
  // over ~2 s with the effects running) switch the animated background off (`html[data-fx-lite]`, static picture stays)
  useEffect(() => {
    const h = document.documentElement;
    const nav = navigator as Navigator & { deviceMemory?: number };
    if ((nav.hardwareConcurrency && nav.hardwareConcurrency <= 4) || (nav.deviceMemory && nav.deviceMemory <= 4)) { h.dataset.fxLite = '1'; return; }
    let raf = 0; let stop = false; const fr: number[] = [];
    const start = window.setTimeout(() => {
      let last = performance.now();
      const tick = (t: number) => {
        if (stop) return;
        if (!document.hidden) fr.push(t - last);
        last = t;
        if (fr.length < 120) { raf = requestAnimationFrame(tick); return; }
        const sorted = fr.slice().sort((a, b) => a - b);
        if (sorted[sorted.length >> 1] > 28) h.dataset.fxLite = '1';
      };
      raf = requestAnimationFrame(tick);
    }, 4000);
    return () => { stop = true; window.clearTimeout(start); cancelAnimationFrame(raf); };
  }, []);
  useEffect(() => {
    const h = document.documentElement;
    h.dataset.shellBg = effective;
    h.dataset.shellInt = String(intensity);
    if (season && seasonNav) { h.dataset.season = season; h.style.setProperty('--season-bar', th?.bar || 'none'); h.style.setProperty('--season-tint', TINT[season] || '#888'); }
    else { delete h.dataset.season; h.style.removeProperty('--season-bar'); h.style.removeProperty('--season-tint'); }
    return () => { delete h.dataset.shellInt; delete h.dataset.shellBg; delete h.dataset.season; h.style.removeProperty('--season-bar'); };
  }, [effective, season, seasonNav, th, intensity]);

  // personal surface: glass/solid + opacity + blur (shell-look.css, end: html[data-surface], html[data-ux-op], html[data-ux-blur])
  useEffect(() => {
    const h = document.documentElement;
    h.dataset.surface = surface;
    if (opacity !== null) { h.dataset.uxOp = '1'; h.style.setProperty('--ux-a', String(opacity / 100)); } else { delete h.dataset.uxOp; h.style.removeProperty('--ux-a'); }
    if (blur !== null) { h.dataset.uxBlur = '1'; h.style.setProperty('--ux-blur', blur + 'px'); } else { delete h.dataset.uxBlur; h.style.removeProperty('--ux-blur'); }
    return () => { delete h.dataset.surface; delete h.dataset.uxOp; delete h.dataset.uxBlur; h.style.removeProperty('--ux-a'); h.style.removeProperty('--ux-blur'); };
  }, [surface, opacity, blur]);

  const decos = (
    <>
      {deco.includes('beams') && <div className="sbd sbd-beams"><i /><i /><i /><i /></div>}
      {deco.includes('shapes') && <div className="sbd sbd-shapes">{Array.from({ length: 12 }, (_, i) => <i key={i} className={`sbs sbs${i}`} />)}</div>}
      {deco.includes('lights') && <div className="sbd sbd-lights"><svg viewBox="0 0 1600 60" preserveAspectRatio="none"><path d="M0 8 Q100 46 200 8 T400 8 T600 8 T800 8 T1000 8 T1200 8 T1400 8 T1600 8" /></svg><i className="sbl sbl-a" /><i className="sbl sbl-b" /></div>}
    </>
  );
  if (effective === 'plain') return deco.length ? <div className="sb sb-plain" aria-hidden="true">{decos}</div> : null;
  return (
    <div className={`sb sb-${effective}${effective === 'season' && season ? ' sb-s-' + season : ''}`} aria-hidden="true"
      style={effective === 'season' && th ? { ['--sb-glow' as string]: th.glow, ['--sb-c1' as string]: th.colors[0], ['--sb-c2' as string]: th.colors[1] || th.colors[0] } : undefined}>
      {effective === 'aurora' && <><i className="sb-a1" /><i className="sb-a2" /><i className="sb-a3" /></>}
      {effective === 'bokeh' && Array.from({ length: 9 }, (_, i) => <i key={i} className={`sb-b sb-b${i}`} />)}
      {effective === 'waves' && (
        <svg className="sb-wv" viewBox="0 0 2880 240" preserveAspectRatio="none">
          <path className="sb-w1" d="M0 120 C240 60 480 180 720 120 S1200 60 1440 120 S1920 180 2160 120 S2640 60 2880 120 V240 H0Z" />
          <path className="sb-w2" d="M0 150 C240 200 480 100 720 150 S1200 200 1440 150 S1920 100 2160 150 S2640 200 2880 150 V240 H0Z" />
        </svg>
      )}
      {effective === 'photo' && <i className="sb-ph" style={{ backgroundImage: `url(/covers/corp-${photo}.webp)` }} />}
      {effective === 'image' && image && <i className="sb-ph" style={{ backgroundImage: `url(${image})` }} />}
      <i className="sb-tint" />
      {effective === 'season' && th && <><i className="sb-sg" /><Snowfall subtle kind={th.home.kind} count={Math.round(th.home.count * 1.6)} colors={th.colors} className="sb-snow" /></>}
      {decos}
    </div>
  );
}
