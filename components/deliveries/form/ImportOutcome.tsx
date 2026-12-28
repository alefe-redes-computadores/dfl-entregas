'use client';
import { Check } from 'lucide-react';
import { importValueText, type ImportConflict, type ImportKey, type ImportPlan } from '@/lib/operation/contextualImport';

/** CI-R15-08: o que o texto acrescenta, o que fica, o que diverge e o que ainda falta. */
export function ImportOutcome({ plan, pending, onUse, onKeep, summary = true, storeDelivery = true }: { storeDelivery?: boolean; summary?: boolean; plan: ImportPlan; pending: string[]; onUse: (key: ImportKey, value: string) => void; onKeep: (conflict: ImportConflict) => void }) {
  const { added, preserved, conflicts } = plan;
  return (
    <section data-import-outcome role="status" aria-label="Resultado da importação" className="mt-1 flex flex-col gap-2 text-xs">
      {summary && <p className="font-bold text-zinc-300">
        {added.length > 0 && `${added.length} ${added.length === 1 ? 'identificado' : 'identificados'} · `}{preserved.length} {preserved.length === 1 ? 'preservado' : 'preservados'} · <span className={pending.length ? 'text-amber-300' : 'text-emerald-300'}>{pending.length} {pending.length === 1 ? 'pendência' : 'pendências'}</span>
      </p>}
      {added.length > 0 && <ul className="flex flex-col gap-1.5 rounded-xl bg-emerald-500/[.08] px-3 py-2">
        {added.map(item => <li key={item.key} className="flex items-start gap-2"><Check size={14} aria-hidden="true" className="mt-0.5 shrink-0 text-emerald-300" /><span className="min-w-0 break-words text-zinc-100"><span className="text-zinc-400">{item.label}: </span>{importValueText(item.key, item.value)}{!storeDelivery && ['address', 'mapsLink', 'deliveryFee'].includes(item.key) && <span className="block text-zinc-500">Só aparece se a entrega for da loja.</span>}</span></li>)}
      </ul>}
      {conflicts.map(conflict => <div key={conflict.key} data-import-conflict className="rounded-xl bg-amber-500/[.08] px-3 py-2">
        <p className="font-bold text-amber-200">{conflict.label}: o texto traz outra informação</p>
        <p className="mt-0.5 break-words text-zinc-400">No pedido: <span className="text-zinc-100">{importValueText(conflict.key, conflict.current)}</span></p>
        <p className="break-words text-zinc-400">No texto: <span className="text-zinc-100">{importValueText(conflict.key, conflict.incoming)}</span></p>
        <div className="mt-1 flex gap-2">
          <button type="button" onClick={() => onKeep(conflict)} className="min-h-11 rounded-lg px-3 font-bold text-zinc-300">Manter</button>
          <button type="button" onClick={() => onUse(conflict.key, conflict.incoming)} className="min-h-11 rounded-lg px-3 font-bold text-amber-200">Usar o do texto</button>
        </div>
      </div>)}
      {pending.length > 0 && <p className="text-amber-300">Falta: {pending.join(', ')}.</p>}
      {preserved.length > 0 && <details className="text-zinc-400"><summary className="min-h-11 cursor-pointer py-3">Ver o que foi preservado</summary>
        <dl className="divide-y divide-zinc-800">{preserved.map(item => <div key={item.key} className="flex items-start justify-between gap-3 py-1.5"><dt>{item.label}</dt><dd className="min-w-0 break-words text-right text-zinc-200">{importValueText(item.key, item.value)}</dd></div>)}</dl>
      </details>}
    </section>
  );
}

export const importActionLabel = (plan: ImportPlan | null, fallback = 'Identificar informações') =>
  !plan || !plan.added.length ? fallback : plan.added.length === 1 ? `Aplicar ${plan.added[0].label.toLocaleLowerCase('pt-BR')}` : `Aplicar ${plan.added.length} informações`;
