'use client';

import { useState } from 'react';
import { joinAddressParts, splitAddressParts, type AddressParts as Parts } from '@/lib/operation/address-parts';

const FIELD = 'h-12 w-full min-w-0 rounded-2xl border border-zinc-800 bg-zinc-900/50 px-4 text-sm text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-emerald-500';

export function AddressParts({ value, onChange, onNeighborhood }: {
  value: string; onChange: (address: string) => void; onNeighborhood: (name: string) => void;
}) {
  // O que está sendo digitado fica como foi digitado; só mudança vinda de fora separa de novo.
  const [draft, setDraft] = useState<{ source: string; parts: Parts }>(() => ({ source: value, parts: splitAddressParts(value) }));
  const parts = draft.source === value ? draft.parts : splitAddressParts(value);
  const update = (key: keyof Parts, text: string) => {
    const next = { ...parts, [key]: text };
    const address = joinAddressParts(next);
    setDraft({ source: address, parts: next });
    onChange(address);
    if (key === 'neighborhood') onNeighborhood(text.trim());
  };
  const field = (key: keyof Parts, label: string, placeholder: string, mode: 'text' | 'numeric' = 'text') => (
    <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-zinc-400">{label}
      <input type="text" inputMode={mode} autoComplete="off" value={parts[key]} placeholder={placeholder} onChange={event => update(key, event.target.value)} className={FIELD} />
    </label>
  );
  return <div data-address-parts="true" className="flex flex-col gap-2">
    <div className="grid grid-cols-[minmax(0,1fr)_96px] gap-2">{field('street', 'Rua / Avenida', 'Logradouro')}{field('number', 'Número', 'Nº')}</div>
    {field('neighborhood', 'Bairro', 'Bairro')}
  </div>;
}
