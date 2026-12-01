// Ewwon loading animation: the logo outline is drawn stroke by stroke, then the
// shape fills in and gently breathes while the app loads. Replaces every old
// spinner/loading screen (mobile and desktop).
import { useEffect, useState, useSyncExternalStore } from 'react';
import { seasonTheme, birthdayInfo, type Accessory } from '@/lib/season';
import { Snowfall } from '@/components/seasonal/Snowfall';
import './ewwon-loader.css';

// One clock for every loader on the page: when one loading screen replaces
// another (auth → app → data), the drawing continues instead of restarting.
let firstShownAt: number | null = null;
const elapsed = () => {
  const now = performance.now();
  if (firstShownAt === null || now - firstShownAt > 20000) firstShownAt = now;
  return (now - firstShownAt) / 1000;
};

// ---- Boot curtain (owner 01/12/2026: "the opening must FINISH before the app opens; if the app is not ready yet the
// animation keeps going"). Every full-screen loader registers here. While the app boots, ONE loader (BootCurtain,
// mounted at the App root) stays on top with the shared clock until (a) no other full-screen loader is mounted
// (= the app is ready) AND (b) the opening has played for MIN seconds; then it fades out. Loaders underneath render
// an empty screen (no duplicated animation). Only for people who are signed in or inside the installed app — a
// visitor on the landing page is never delayed.
let active = 0;
let bootDone = false;
let curtainOn = false;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const curtainSnap = () => curtainOn;
const sinceFirst = () => (firstShownAt === null ? 0 : (performance.now() - firstShownAt) / 1000);
function bootWanted(): boolean {
  try {
    if ((window as unknown as { EwvonNative?: unknown }).EwvonNative || window.matchMedia?.('(display-mode: standalone)').matches) return true;
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i) || ''; if (k.startsWith('sb-') && k.endsWith('-auth-token')) return true; }
  } catch { /* ignore */ }
  return false;
}
const bootAllowed = typeof window !== 'undefined' && bootWanted();

// Traced from public/ewwon/img/icon-512.png (viewBox 263x202).
const LOGO_PATHS = ['M262 85 L253 76 L253 75 L251 74 L143 74 L142 75 L138 75 L137 76 L132 77 L119 84 L70 132 L69 132 L45 156 L44 156 L41 159 L41 161 L69 192 L80 198 L82 198 L86 200 L91 200 L92 201 L167 201 L168 200 L173 200 L174 199 L180 198 L190 193 L198 186 L199 186 L240 145 L230 150 L228 150 L221 153 L218 153 L217 154 L212 154 L211 155 L109 155 L108 153 L135 127 L142 123 L144 123 L148 121 L154 121 L155 120 L218 120 L219 119 L225 118 L234 113 L242 105 L243 105 L262 86Z', 'M235 57 L206 26 L206 25 L190 9 L187 8 L185 6 L183 6 L178 3 L176 3 L172 1 L168 1 L167 0 L121 0 L120 1 L116 1 L115 2 L109 3 L97 9 L93 12 L70 35 L69 35 L28 75 L27 75 L9 93 L8 93 L3 98 L1 102 L1 104 L0 105 L0 115 L3 122 L22 141 L23 141 L102 64 L103 64 L110 57 L116 53 L126 49 L130 49 L131 48 L208 48 L209 49 L214 49 L215 50 L223 51Z'];

export function EwwonLogo({ size = 96, animate = true, className, t = 0 }: { size?: number; animate?: boolean; className?: string; t?: number }) {
  return (
    <svg className={'ewl-logo' + (animate ? ' ewl-anim' : '') + (className ? ' ' + className : '')} viewBox="-6 -6 275 214" width={size} height={(size * 214) / 275} aria-hidden="true">
      {LOGO_PATHS.map((d, i) => <path key={i} d={d} pathLength={1} style={{ animationDelay: `${i * 0.18 - t}s, ${0.95 + i * 0.12 - t}s` }} />)}
    </svg>
  );
}

// "ewvon" wordmark: the real lettering (public/ewwon/img/wordmark.png, from the official logo) revealed left to
// right like a pen writing it. It is used as a mask so it follows the current text color.
export function EwvonWordmark({ height = 30, animate = true, t = 0, className }: { height?: number; animate?: boolean; t?: number; className?: string }) {
  return (
    <span className={'ewl-wordmark' + (animate ? ' ewl-anim' : '') + (className ? ' ' + className : '')} role="img" aria-label="ewvon"
      style={{ height, width: (height * 652) / 116, animationDelay: `${0.9 - t}s` }} />
  );
}

export function EwwonLoader({ message, inline = false, curtain = false }: { message?: string; inline?: boolean; curtain?: boolean }) {
  // read the shared clock ONCE per mounted loader: re-renders must not move the animation (it used to jump ahead on
  // every re-render while the app was booting, which looked like a stutter/restart)
  const [t] = useState(() => (inline ? 0 : elapsed()));
  const under = useSyncExternalStore(subscribe, curtainSnap, curtainSnap) && !curtain && !inline;
  useEffect(() => {
    if (inline || curtain) return;
    active++; emit();
    return () => { active--; emit(); };
  }, [inline, curtain]);
  // Seasonal opening (same dates as the launcher icon, src/lib/season.ts): themed sky, particles, an accessory that
  // drops straight onto the logo, a greeting and a themed bar — only on the full-screen loader
  const [th] = useState(() => (inline ? null : seasonTheme()));
  if (under) return <div className="ewl-screen" style={th ? { background: th.bg } : undefined} aria-hidden="true" />;
  return (
    <div className={'ewl-screen' + (inline ? ' inline' : '') + (th ? ` ewl-season ewl-s-${th.id}` : '')} role="status" aria-live="polite" aria-label={message || 'Carregando'}
      style={{ ['--ewl-t' as string]: `${t}s`, ...(th ? { background: th.bg, ['--ewl-glow' as string]: th.glow, ['--ewl-barc' as string]: th.bar } : {}) }}>
      {th ? <>
        {th.loader.map((p, i) => <Snowfall key={i} kind={p.kind} count={p.count} colors={p.kind === 'embers' ? (th.id === 'halloween' ? ['#c084fc', '#ff8c1a'] : ['#ffb347', '#ff8c1a', '#ffd27a']) : th.colors} />)}
        {th.ground ? <span className={`ewl-ground g-${th.ground}`} aria-hidden="true" /> : null}
        {th.garland ? <Garland colors={th.colors} /> : null}
      </> : null}
      <div className="ewl-stage">
        <EwwonLogo size={inline ? 64 : 104} t={t} />
        {th?.acc ? <LogoAccessory kind={th.acc} /> : null}
        <span className="ewl-glow" />
      </div>
      <EwvonWordmark t={t} />
      {message ? <p className="ewl-msg">{message}</p> : th ? <p className="ewl-msg ewl-greet">{th.greet(birthdayInfo()?.name)}</p> : null}
      <div className="ewl-bar"><i /></div>
    </div>
  );
}

// Accessories sit STRAIGHT on the flat top edge of the logo (centred over it, no tilt) and drop in after the drawing.
function LogoAccessory({ kind }: { kind: Accessory }) {
  return (
    <svg className={`ewl-acc acc-${kind}`} viewBox="0 0 100 90" aria-hidden="true">
      {kind === 'santa' ? <>
        <path d="M16 70 C20 44 34 18 56 12 C70 8 82 12 88 22 C80 22 74 28 72 38 C70 48 72 60 78 70 Z" fill="#d62839" />
        <path d="M44 22 C52 15 62 12 72 12" stroke="#ff6b78" strokeWidth="4" fill="none" strokeLinecap="round" opacity=".5" />
        <rect x="8" y="64" width="84" height="18" rx="9" fill="#fff" />
        <circle cx="88" cy="24" r="9" fill="#fff" />
      </> : kind === 'party' ? <>
        <path d="M28 84 L50 6 L72 84 Z" fill="#ff5c8a" />
        <path d="M44 27 L56 27 L59.5 40 L40.5 40 Z M36 55 L64 55 L67.5 68 L32.5 68 Z" fill="#ffcf3f" />
        <ellipse cx="50" cy="84" rx="24" ry="4" fill="#ffcf3f" />
        <circle cx="50" cy="7" r="7" fill="#4fd1c5" />
      </> : kind === 'bunny' ? <>
        <ellipse cx="34" cy="44" rx="11" ry="40" transform="rotate(-10 34 84)" fill="#fff" />
        <ellipse cx="34" cy="48" rx="5.5" ry="30" transform="rotate(-10 34 84)" fill="#f7b7d2" />
        <ellipse cx="66" cy="44" rx="11" ry="40" transform="rotate(10 66 84)" fill="#fff" />
        <ellipse cx="66" cy="48" rx="5.5" ry="30" transform="rotate(10 66 84)" fill="#f7b7d2" />
      </> : kind === 'witch' ? <>
        <path d="M30 76 C36 52 42 30 54 10 C58 4 68 2 74 8 C64 8 60 16 60 26 C60 44 64 62 70 76 Z" fill="#5b2a7a" stroke="#ff8c1a" strokeWidth="2" />
        <rect x="31" y="62" width="39" height="8" fill="#ff8c1a" />
        <ellipse cx="50" cy="78" rx="48" ry="9" fill="#5b2a7a" stroke="#ff8c1a" strokeWidth="2" />
      </> : <>
        <ellipse cx="50" cy="76" rx="48" ry="11" fill="#d9a441" />
        <path d="M8 74 Q50 82 92 74" stroke="#b5832a" strokeWidth="2" fill="none" />
        <path d="M24 74 C24 44 36 34 50 34 C64 34 76 44 76 74 Z" fill="#e8b85a" />
        <rect x="24" y="62" width="52" height="9" fill="#e63946" />
        <path d="M32 50 L68 50 M30 58 L70 58" stroke="#c99536" strokeWidth="1.5" />
      </>}
    </svg>
  );
}

// Festa Junina bunting across the top of the screen.
function Garland({ colors }: { colors: string[] }) {
  const n = 18;
  return (
    <svg className="ewl-garland" viewBox="0 0 1000 90" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 10 Q500 60 1000 10" stroke="rgba(255,255,255,.55)" strokeWidth="2" fill="none" vectorEffect="non-scaling-stroke" />
      {Array.from({ length: n }, (_, i) => {
        const x = (i + 0.5) * (1000 / n), y = 10 + 25 * (1 - Math.pow((x - 500) / 500, 2)), w = 22;
        return <path key={i} d={`M${x - w} ${y} L${x + w} ${y} L${x} ${y + 40} Z`} fill={colors[i % colors.length]} />;
      })}
    </svg>
  );
}

/** While the opening is still on screen, a section/chunk that is loading keeps it up (instead of showing its own
 *  logo afterwards — that looked like the loading screen playing twice, owner 01/12/2026). Renders nothing. */
export const bootPending = () => bootAllowed && !bootDone;
export function BootHold() {
  useEffect(() => {
    if (bootDone) return;
    active++; emit();
    return () => { active--; emit(); };
  }, []);
  return null;
}

/** Mounted once at the App root: keeps the opening on top until it has finished AND the app is ready. */
export function BootCurtain() {
  const [, force] = useState(0);
  const [fade, setFade] = useState(false);
  useEffect(() => {
    if (!bootAllowed) { bootDone = true; return; }
    let timer = 0;
    const check = () => {
      window.clearTimeout(timer);
      if (bootDone) return;
      if (!curtainOn && active > 0) { curtainOn = true; emit(); force((n) => n + 1); }
      if (!curtainOn) return;
      const min = seasonTheme() ? 3.6 : 2.6;      // the drawing + wordmark (+ seasonal accessory/greeting) has played
      const left = min - sinceFirst();
      if (active === 0 && left <= 0) {
        // the app must stay ready for a moment (one loader often replaces another: auth → company → data)
        timer = window.setTimeout(() => {
          if (active > 0) return;
          setFade(true);
          timer = window.setTimeout(() => { bootDone = true; curtainOn = false; emit(); force((n) => n + 1); }, 380);
        }, 650);
      } else timer = window.setTimeout(check, Math.max(60, left * 1000));
    };
    const off = subscribe(check);
    check();
    // nothing loading at start (e.g. a public page): never show the curtain later on
    const idle = window.setTimeout(() => { if (!curtainOn) bootDone = true; }, 1500);
    return () => { off(); window.clearTimeout(timer); window.clearTimeout(idle); };
  }, []);
  if (!curtainOn || bootDone) return null;
  return <div className={'ewl-curtain' + (fade ? ' out' : '')}><EwwonLoader curtain /></div>;
}

export default EwwonLoader;
