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
  const { effective, season, seasonNav, photo } = look;
  const th = season ? SEASONS[season] : null;

  useEffect(() => {
    const h = document.documentElement;
    h.dataset.shellBg = effective;
    if (season && seasonNav) { h.dataset.season = season; h.style.setProperty('--season-bar', th?.bar || 'none'); h.style.setProperty('--season-tint', TINT[season] || '#888'); }
    else { delete h.dataset.season; h.style.removeProperty('--season-bar'); h.style.removeProperty('--season-tint'); }
    return () => { delete h.dataset.shellBg; delete h.dataset.season; h.style.removeProperty('--season-bar'); };
  }, [effective, season, seasonNav, th]);

  if (effective === 'plain') return null;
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
      {effective === 'season' && th && <><i className="sb-sg" /><Snowfall subtle kind={th.home.kind} count={Math.round(th.home.count * 1.6)} colors={th.colors} className="sb-snow" /></>}
    </div>
  );
}
