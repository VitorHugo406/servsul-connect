// Anotações no padrão de Tarefas (owner 03/12/2026): fundo do sistema (fotos corporativas, degradês ou liso) e painéis de
// vidro escuro/claro ou sólidos. Salvo por pessoa neste navegador (localStorage `ewvon:nt-look`).
import { useState } from 'react';
import { Palette, Check } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { MURAL_COVERS } from '@/components/tasks/taskConstants';

export type NotesLook = { tone: 'glass-dark' | 'glass-light' | 'solid'; bg: string };
const DEF: NotesLook = { tone: 'glass-dark', bg: 'corp-2' };
const KEY = 'ewvon:nt-look';
export function loadNotesLook(): NotesLook { try { const r = localStorage.getItem(KEY); if (r) return { ...DEF, ...JSON.parse(r) }; } catch { /* blocked */ } return DEF; }

export const NOTE_BGS: { id: string; name: string; css: string }[] = [
  ...[1, 2, 3, 4, 5, 6].map((n) => ({ id: `corp-${n}`, name: `Escritório ${n}`, css: `url(/covers/corp-${n}.webp) center/cover` })),
  ...MURAL_COVERS.map((c) => ({ id: c.id, name: c.name, css: `linear-gradient(135deg, ${c.a}, ${c.b})` })),
  { id: 'aurora', name: 'Aurora', css: 'radial-gradient(60% 60% at 15% 10%, #5b7cfa 0%, transparent 70%), radial-gradient(55% 55% at 90% 20%, #c86dd7 0%, transparent 70%), radial-gradient(60% 60% at 60% 100%, #2bb5a0 0%, transparent 70%), #141a2e' },
  { id: 'night', name: 'Noite', css: 'linear-gradient(160deg, #0f172a, #1e293b 60%, #0b1220)' },
  { id: 'plain', name: 'Liso', css: 'hsl(var(--background))' },
];
const bgCss = (id: string) => (NOTE_BGS.find((b) => b.id === id) || NOTE_BGS[1]).css;

export function notesLookProps(look: NotesLook) {
  return { className: `nt-look nt-${look.tone}`, style: { background: bgCss(look.bg) } };
}

const TONES: { id: NotesLook['tone']; name: string; hint: string }[] = [
  { id: 'glass-dark', name: 'Vidro escuro', hint: 'Padrão' },
  { id: 'glass-light', name: 'Vidro claro', hint: 'Painéis claros translúcidos' },
  { id: 'solid', name: 'Sólido', hint: 'Mais leve, sem desfoque' },
];

export function NotesLookButton({ look, onChange }: { look: NotesLook; onChange: (l: NotesLook) => void }) {
  const [open, setOpen] = useState(false);
  const set = (p: Partial<NotesLook>) => { const n = { ...look, ...p }; try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* blocked */ } onChange(n); };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className="nt-lookbtn" aria-label="Personalizar a aba Anotações" title="Personalizar"><Palette className="h-4 w-4" /></button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[320px] p-3">
        <p className="text-sm font-semibold">Personalização</p>
        <p className="mb-2 text-xs text-muted-foreground">Vale só para você, neste navegador.</p>
        <p className="mb-1 text-xs font-medium">Painéis</p>
        <div className="mb-3 grid grid-cols-3 gap-1.5">
          {TONES.map((t) => (
            <button key={t.id} type="button" onClick={() => set({ tone: t.id })} className={`rounded-lg border px-2 py-1.5 text-left text-xs ${look.tone === t.id ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted'}`}>
              <span className="block font-medium">{t.name}</span><span className="block text-[10px] text-muted-foreground">{t.hint}</span>
            </button>
          ))}
        </div>
        <p className="mb-1 text-xs font-medium">Fundo</p>
        <div className="grid grid-cols-4 gap-1.5">
          {NOTE_BGS.map((b) => (
            <button key={b.id} type="button" title={b.name} aria-label={b.name} onClick={() => set({ bg: b.id })} className={`relative h-12 overflow-hidden rounded-lg border-2 ${look.bg === b.id ? 'border-primary' : 'border-transparent'}`} style={{ background: b.css }}>
              {look.bg === b.id && <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-primary-foreground"><Check className="h-2.5 w-2.5" /></span>}
              <span className="absolute inset-x-0 bottom-0 truncate bg-black/45 px-1 text-[9px] text-white">{b.name}</span>
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
