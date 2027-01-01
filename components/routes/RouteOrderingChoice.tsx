'use client';

import { GripVertical, Sparkles } from 'lucide-react';

export type RouteOrderingMode = 'manual' | 'smart';

/** Ordem das paradas desta rota; a preferência da Loja é o ponto de partida e não muda aqui. */
export function RouteOrderingChoice({ value, storeDefault, onChange }: { value: RouteOrderingMode; storeDefault: RouteOrderingMode; onChange: (next: RouteOrderingMode) => void }) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-xs font-semibold text-zinc-300">Ordem das paradas</legend>
      <div className="grid grid-cols-2 gap-2">
        {([['manual', 'Manual', GripVertical], ['smart', 'Inteligente', Sparkles]] as const).map(([mode, label, Icon]) => (
          <button key={mode} type="button" aria-pressed={value === mode} onClick={() => onChange(mode)}
            className={`flex min-h-12 items-center justify-center gap-2 rounded-2xl border px-3 text-xs font-semibold ${value === mode ? 'border-sky-400/60 bg-sky-500/10 text-sky-200' : 'border-zinc-800 text-zinc-400'}`}>
            <Icon size={15} aria-hidden="true" />{label}
          </button>
        ))}
      </div>
      <p className="text-[11px] text-zinc-400">{value === storeDefault ? 'Padrão da loja.' : 'Vale só para esta rota.'}</p>
    </fieldset>
  );
}
