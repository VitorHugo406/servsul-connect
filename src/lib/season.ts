// Seasonal theme of the app, using the SAME rules as the Android launcher icon (android-app Icons.java `choose`):
// the person's birthday wins, then Carnaval (Easter −52..−46), Páscoa (−7..0), Dia das Mães (7 days up to the
// 2nd Sunday of May), Ano Novo 26/12–2/1, Natal 1–25/12, Namorados 7–12/6, Junina 13–30/6, Crianças 8–12/10,
// Halloween 24–31/10. Dates are taken in São Paulo time.
// Preview: localStorage.setItem('ewvon:season', '<id>') ('off' disables); the birthday comes from
// localStorage 'ewvon:bday' = {"md":"MM-DD","name":"First"} written by syncNativeBirthday on login.
export type SeasonId = 'aniversario' | 'natal' | 'anonovo' | 'carnaval' | 'pascoa' | 'maes' | 'namorados' | 'junina' | 'criancas' | 'halloween';
export type Season = SeasonId | null;
export type ParticleKind = 'snow' | 'confetti' | 'hearts' | 'petals' | 'balloons' | 'bats' | 'sparkles' | 'eggs' | 'embers' | 'bursts';
export type Accessory = 'santa' | 'party' | 'bunny' | 'witch' | 'straw';

export interface SeasonTheme {
  id: SeasonId;
  greet: (name?: string) => string;
  bg: string;                       // loader background
  glow: string;                     // halo behind the logo
  bar: string;                      // progress bar fill
  colors: string[];                 // particle palette
  loader: { kind: ParticleKind; count: number }[];
  home: { kind: ParticleKind; count: number };
  acc?: Accessory;
  ground?: 'snow' | 'fire';
  garland?: boolean;
}

const stripe = (a: string, b: string) => `repeating-linear-gradient(-45deg, ${a} 0 6px, ${b} 6px 12px)`;

export const SEASONS: Record<SeasonId, SeasonTheme> = {
  aniversario: { id: 'aniversario', greet: (n) => `Feliz aniversário${n ? ', ' + n : ''}!`, bg: 'radial-gradient(circle at 50% 38%, #2a2f6e 0%, #141738 48%, #07081a 100%)', glow: 'rgba(255, 200, 80, .22)', bar: stripe('#ffcf3f', '#ff5c8a'), colors: ['#ffcf3f', '#ff5c8a', '#4fd1c5', '#7c8cff', '#ff8a3d'], loader: [{ kind: 'confetti', count: 60 }, { kind: 'balloons', count: 9 }], home: { kind: 'confetti', count: 14 }, acc: 'party' },
  natal: { id: 'natal', greet: () => 'Boas festas!', bg: 'radial-gradient(circle at 50% 38%, #17305a 0%, #0b1a33 45%, #050b17 100%)', glow: 'rgba(255, 90, 100, .2)', bar: stripe('#e03344', '#fff'), colors: ['#fff'], loader: [{ kind: 'snow', count: 70 }], home: { kind: 'snow', count: 16 }, acc: 'santa', ground: 'snow' },
  anonovo: { id: 'anonovo', greet: () => { const [y, m] = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }).split('-').map(Number); return `Feliz ${m === 12 ? y + 1 : y}!`; }, bg: 'radial-gradient(circle at 50% 38%, #1d1d40 0%, #0c0c22 50%, #040409 100%)', glow: 'rgba(255, 210, 110, .22)', bar: stripe('#f2c14e', '#fff6d6'), colors: ['#f2c14e', '#ffffff', '#ff7aa8', '#7fd6ff', '#b18cff'], loader: [{ kind: 'bursts', count: 9 }, { kind: 'sparkles', count: 26 }], home: { kind: 'sparkles', count: 12 } },
  carnaval: { id: 'carnaval', greet: () => 'Bom Carnaval!', bg: 'radial-gradient(circle at 50% 38%, #6a1f99 0%, #2c0c4d 50%, #12041f 100%)', glow: 'rgba(255, 220, 60, .22)', bar: stripe('#ffd23f', '#ff3fa4'), colors: ['#ffd23f', '#ff3fa4', '#3fe0ff', '#4dff88', '#ff7a2f', '#a56bff'], loader: [{ kind: 'confetti', count: 90 }, { kind: 'sparkles', count: 10 }], home: { kind: 'confetti', count: 14 } },
  pascoa: { id: 'pascoa', greet: () => 'Feliz Páscoa!', bg: 'radial-gradient(circle at 50% 38%, #4c3a78 0%, #2a1f47 50%, #120c22 100%)', glow: 'rgba(255, 214, 240, .2)', bar: stripe('#f7b7d2', '#bfe3ff'), colors: ['#f7b7d2', '#bfe3ff', '#ffe59e', '#c9f2c7', '#d9c6ff'], loader: [{ kind: 'eggs', count: 22 }, { kind: 'petals', count: 14 }], home: { kind: 'eggs', count: 8 }, acc: 'bunny' },
  maes: { id: 'maes', greet: () => 'Feliz Dia das Mães!', bg: 'radial-gradient(circle at 50% 38%, #74234e 0%, #3c1029 50%, #1a0611 100%)', glow: 'rgba(255, 170, 200, .24)', bar: stripe('#ff8fb8', '#fff'), colors: ['#ff8fb8', '#ffc2d6', '#ff5c93', '#ffe1ea'], loader: [{ kind: 'petals', count: 45 }, { kind: 'hearts', count: 10 }], home: { kind: 'petals', count: 12 } },
  namorados: { id: 'namorados', greet: () => 'Feliz Dia dos Namorados!', bg: 'radial-gradient(circle at 50% 38%, #85172d 0%, #45081a 50%, #1c030a 100%)', glow: 'rgba(255, 110, 140, .26)', bar: stripe('#ff4d6d', '#ffd6de'), colors: ['#ff4d6d', '#ff8fa3', '#ffccd5', '#ff2e55'], loader: [{ kind: 'hearts', count: 34 }], home: { kind: 'hearts', count: 10 } },
  junina: { id: 'junina', greet: () => 'Arraiá do ewvon!', bg: 'radial-gradient(circle at 50% 38%, #2a1d4a 0%, #150e2b 50%, #070412 100%)', glow: 'rgba(255, 150, 60, .26)', bar: stripe('#ff9f1c', '#ffe08a'), colors: ['#e63946', '#ffb703', '#2a9d8f', '#3a86ff', '#ff6b9e', '#8ac926'], loader: [{ kind: 'embers', count: 30 }, { kind: 'sparkles', count: 14 }], home: { kind: 'confetti', count: 12 }, acc: 'straw', ground: 'fire', garland: true },
  criancas: { id: 'criancas', greet: () => 'Feliz Dia das Crianças!', bg: 'radial-gradient(circle at 50% 38%, #2f6fe0 0%, #163f99 50%, #0a1f52 100%)', glow: 'rgba(255, 255, 255, .2)', bar: stripe('#ffd23f', '#4dff88'), colors: ['#ff5c5c', '#ffd23f', '#4dff88', '#3fe0ff', '#c77dff', '#ff8a3d'], loader: [{ kind: 'balloons', count: 14 }, { kind: 'confetti', count: 40 }], home: { kind: 'balloons', count: 6 }, acc: 'party' },
  halloween: { id: 'halloween', greet: () => 'Feliz Halloween!', bg: 'radial-gradient(circle at 50% 38%, #3d1752 0%, #1c0a2a 50%, #090410 100%)', glow: 'rgba(255, 140, 30, .28)', bar: stripe('#ff8c1a', '#2b1238'), colors: ['#ff8c1a', '#8a2be2'], loader: [{ kind: 'bats', count: 12 }, { kind: 'embers', count: 16 }], home: { kind: 'bats', count: 4 }, acc: 'witch' },
};

function easter(y: number): Date {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(y, month - 1, day));
}
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 864e5);
const within = (t: Date, a: Date, b: Date) => t.getTime() >= a.getTime() && t.getTime() <= b.getTime();

export function birthdayInfo(): { md: string; name: string } | null {
  try { const v = JSON.parse(localStorage.getItem('ewvon:bday') || 'null'); return v && typeof v.md === 'string' ? v : null; } catch { return null; }
}

export function currentSeason(now: Date = new Date()): Season {
  try {
    const o = localStorage.getItem('ewvon:season');
    if (o === 'off') return null;
    if (o && o in SEASONS) return o as SeasonId;
  } catch { /* storage blocked */ }
  const [y, mo, d] = now.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }).split('-').map(Number);
  const t = new Date(Date.UTC(y, mo - 1, d));
  const bd = birthdayInfo();
  if (bd && bd.md === `${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`) return 'aniversario';
  const ea = easter(y);
  if (within(t, addDays(ea, -52), addDays(ea, -46))) return 'carnaval';
  if (within(t, addDays(ea, -7), ea)) return 'pascoa';
  const may1 = new Date(Date.UTC(y, 4, 1)); const mothers = addDays(may1, ((7 - may1.getUTCDay()) % 7) + 7);
  if (within(t, addDays(mothers, -7), mothers)) return 'maes';
  if ((mo === 12 && d >= 26) || (mo === 1 && d <= 2)) return 'anonovo';
  if (mo === 12) return 'natal';
  if (mo === 6 && d >= 7 && d <= 12) return 'namorados';
  if (mo === 6 && d >= 13) return 'junina';
  if (mo === 10 && d >= 8 && d <= 12) return 'criancas';
  if (mo === 10 && d >= 24) return 'halloween';
  return null;
}

/** Theme of today (or null) + remembers its background so index.html can paint it before React starts. */
export function seasonTheme(): SeasonTheme | null {
  const s = currentSeason();
  const th = s ? SEASONS[s] : null;
  try {
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
    if (th) localStorage.setItem('ewvon:season-bg', JSON.stringify({ d: today, bg: th.bg })); else localStorage.removeItem('ewvon:season-bg');
  } catch { /* ignore */ }
  return th;
}
