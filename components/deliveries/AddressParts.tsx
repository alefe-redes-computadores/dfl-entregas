'use client';

import { useState } from 'react';
import { ShieldCheck, Zap } from 'lucide-react';
import { composeAddressLine, interpretAddressLine } from '@/lib/operation/address-interpreter';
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
  // Só oferece quando a linha ainda não está organizada e há algo além da rua para separar. Nada é trocado sozinho.
  const read = interpretAddressLine(value);
  const offer = !parts.number && !parts.neighborhood && Boolean(read.street) && Boolean(read.number || read.neighborhood) && composeAddressLine(read) !== value.trim();
  const [original, setOriginal] = useState<{ before: string; after: string } | null>(null);
  const apply = () => {
    const address = composeAddressLine(read);
    setOriginal({ before: value, after: address });
    setDraft({ source: address, parts: splitAddressParts(address) });
    onChange(address);
    if (read.neighborhood) onNeighborhood(read.neighborhood);
  };
  const rows = ([['Rua ou avenida', read.street], ['Número', read.number], ['Bairro', read.neighborhood], ['Complemento', read.complement], ['Ponto de referência', read.reference]] as const).filter(([, text]) => text);
  return <div data-address-parts="true" className="flex flex-col gap-2">
    {offer && <section data-address-suggestion="true" aria-label="Endereço organizado pelo Ligeiro" className="rounded-2xl bg-emerald-500/[.07] p-3">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300"><Zap size={15} aria-hidden="true" />Ligeiro organizou o endereço</p>
      <dl className="mt-2 space-y-1 text-xs">{rows.map(([label, text]) => <div key={label} className="flex justify-between gap-3"><dt className="shrink-0 text-zinc-500">{label}</dt><dd className="min-w-0 break-words text-right font-semibold text-zinc-100">{text}</dd></div>)}</dl>
      <button type="button" onClick={apply} className="mt-2 min-h-11 w-full rounded-xl bg-emerald-400 text-xs font-bold text-zinc-950">Usar endereço organizado</button>
    </section>}
    {original && original.after === value && <div className="flex items-center gap-2 text-xs text-zinc-400"><ShieldCheck size={15} className="shrink-0 text-emerald-300" aria-hidden="true" /><span className="min-w-0 flex-1">O texto original foi guardado enquanto você edita.</span><button type="button" onClick={() => { setDraft({ source: original.before, parts: splitAddressParts(original.before) }); onChange(original.before); setOriginal(null); }} className="min-h-11 shrink-0 font-bold text-sky-300">Desfazer</button></div>}
    <div className="grid grid-cols-[minmax(0,1fr)_96px] gap-2">{field('street', 'Rua / Avenida', 'Logradouro')}{field('number', 'Número', 'Nº')}</div>
    {field('neighborhood', 'Bairro', 'Bairro')}
  </div>;
}
