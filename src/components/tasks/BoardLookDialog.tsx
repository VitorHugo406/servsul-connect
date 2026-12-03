import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { RotateCcw } from 'lucide-react';
import { type BoardLook, DEFAULT_LOOK, LOOK_PRESETS, COL_SWATCHES } from '@/lib/boardLook';
import { cn } from '@/lib/utils';

/** Configurar › Personalização: aparência das colunas e dos cards (aplica ao vivo). */
export function BoardLookDialog({ open, onOpenChange, look, onChange }: { open: boolean; onOpenChange: (o: boolean) => void; look: BoardLook; onChange: (l: BoardLook) => void }) {
  const set = (p: Partial<BoardLook>) => onChange({ ...look, ...p });
  const same = (a: BoardLook, b: BoardLook) => JSON.stringify(a) === JSON.stringify(b);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="kbl-dlg max-w-md flex flex-col">
        <DialogHeader>
          <DialogTitle>Personalização do quadro</DialogTitle>
          <DialogDescription>As mudanças aparecem na hora e ficam salvas para você neste mural.</DialogDescription>
        </DialogHeader>
        <div className="kbl min-h-0 flex-1 overflow-auto space-y-6 pr-1">
          <section>
            <h4 className="kbl-h">Estilo</h4>
            <div className="kbl-presets">
              {LOOK_PRESETS.map((p) => (
                <button key={p.id} type="button" className={cn('kbl-preset', same(p.look, look) && 'on')} onClick={() => onChange(p.look)} aria-pressed={same(p.look, look)}>
                  <span className={cn('kbl-prev', `t-${p.look.tone}`)} style={{ background: p.look.colBg, opacity: Math.max(0.55, p.look.opacity / 100) }}>
                    <i style={{ background: p.look.cards === 'solid' ? '#5b7aa6' : '#e8eefb' }} />
                    <i style={{ background: p.look.cards === 'solid' ? '#8a9a2e' : '#f2f6dc' }} />
                  </span>
                  <b>{p.label}</b><small>{p.hint}</small>
                </button>
              ))}
            </div>
          </section>

          <section>
            <h4 className="kbl-h">Fundo das colunas</h4>
            <div className="kbl-sw">
              {COL_SWATCHES.map((c) => (
                <span key={c} role="radio" tabIndex={0} aria-checked={look.colBg === c} aria-label={c} className={cn('kbl-dot', look.colBg === c && 'on')} style={{ background: c }}
                  onClick={() => set({ colBg: c, tone: isLight(c) ? 'light' : 'dark' })}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') set({ colBg: c, tone: isLight(c) ? 'light' : 'dark' }); }} />
              ))}
              <label className="kbl-dot kbl-pick" title="Outra cor">
                <input type="color" value={look.colBg} onChange={(e) => set({ colBg: e.target.value, tone: isLight(e.target.value) ? 'light' : 'dark' })} />
              </label>
            </div>
            <div className="kbl-row"><span>Texto</span>
              <div className="kbl-seg">
                <button type="button" className={look.tone === 'dark' ? 'on' : ''} onClick={() => set({ tone: 'dark' })}>Claro</button>
                <button type="button" className={look.tone === 'light' ? 'on' : ''} onClick={() => set({ tone: 'light' })}>Escuro</button>
              </div>
            </div>
          </section>

          <section>
            <h4 className="kbl-h">Vidro</h4>
            <div className="kbl-range"><span>Opacidade</span><Slider min={10} max={100} step={1} value={[look.opacity]} onValueChange={([v]) => set({ opacity: v })} /><b>{look.opacity}%</b></div>
            <div className="kbl-range"><span>Desfoque</span><Slider min={0} max={30} step={1} value={[look.blur]} onValueChange={([v]) => set({ blur: v })} /><b>{look.blur}px</b></div>
            <p className="kbl-note">100% de opacidade ou desfoque 0 deixam as colunas sólidas, que é a opção mais leve para computadores simples.</p>
          </section>

          <section>
            <h4 className="kbl-h">Cards</h4>
            <div className="kbl-row"><span>Cor dos cards</span>
              <div className="kbl-seg">
                <button type="button" className={look.cards === 'solid' ? 'on' : ''} onClick={() => set({ cards: 'solid' })}>Cor da coluna</button>
                <button type="button" className={look.cards === 'light' ? 'on' : ''} onClick={() => set({ cards: 'light' })}>Claros</button>
              </div>
            </div>
            <div className="kbl-row"><span>Abrir o card com fundo de vidro</span><Switch checked={look.glassCard} onCheckedChange={(v) => set({ glassCard: v })} /></div>
          </section>
        </div>
        <div className="flex justify-between pt-3">
          <Button variant="ghost" size="sm" onClick={() => onChange(DEFAULT_LOOK)} disabled={same(look, DEFAULT_LOOK)}><RotateCcw className="h-4 w-4 mr-1.5" />Restaurar padrão</Button>
          <Button size="sm" onClick={() => onOpenChange(false)}>Pronto</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function isLight(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex); if (!m) return false;
  const n = parseInt(m[1], 16); const r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) > 150;
}
