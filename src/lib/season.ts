// Seasonal theme of the app, using the SAME dates as the Android launcher icon (android-app Icons.java):
// Natal = 1 to 25 December (São Paulo date). Only Natal is themed for now.
// Preview outside the season: localStorage.setItem('ewvon:season', 'natal') ('off' disables it).
export type Season = 'natal' | null;

export function currentSeason(now: Date = new Date()): Season {
  try {
    const o = localStorage.getItem('ewvon:season');
    if (o === 'natal') return 'natal';
    if (o === 'off') return null;
  } catch { /* storage blocked */ }
  const [m, d] = now.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }).split('-').slice(1).map(Number);
  if (m === 12 && d <= 25) return 'natal';
  return null;
}
