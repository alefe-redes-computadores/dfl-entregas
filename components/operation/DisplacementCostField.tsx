'use client';
import { useState } from 'react';

/** L18: parâmetro opcional do dono. Vazio ou zero desliga o deslocamento estimado. */
export function DisplacementCostField({ value, disabled, onSave }: { value?: number; disabled: boolean; onSave: (value: number) => void }) {
  const stored = value && value > 0 ? value.toFixed(2).replace('.', ',') : '';
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? stored;
  const parsed = shown.trim() ? Number(shown.trim().replace(',', '.')) : 0;
  const valid = Number.isFinite(parsed) && parsed >= 0 && parsed <= 50;
  return <div className="space-y-1.5">
    <label htmlFor="dfl-cost-per-km" className="block text-[11px] font-bold text-zinc-200">Custo do deslocamento por km (opcional)</label>
    <div className="flex gap-2">
      <span className="flex min-h-12 min-w-0 flex-1 items-center gap-1 rounded-[13px] bg-zinc-900 px-3 text-sm text-zinc-400">R$
        <input id="dfl-cost-per-km" inputMode="decimal" value={shown} placeholder="Não informado" onChange={event => setText(event.target.value.replace(/[^\d.,]/g, ''))} className="min-w-0 flex-1 bg-transparent text-sm text-zinc-100 outline-none" /></span>
      <button type="button" disabled={disabled || text === null || !valid} onClick={() => { onSave(Math.round(parsed * 100) / 100); setText(null); }} className="min-h-12 rounded-[13px] bg-sky-500/10 px-4 text-xs font-bold text-sky-300 disabled:opacity-45">Salvar</button>
    </div>
    <p className="text-[11px] leading-relaxed text-zinc-500">Entra só como estimativa no custo da rota, em linha reta. Não altera acerto, caixa nem cobrança. Se o combustível já está na remuneração do motoboy, deixe em branco para não contar duas vezes.</p>
  </div>;
}
