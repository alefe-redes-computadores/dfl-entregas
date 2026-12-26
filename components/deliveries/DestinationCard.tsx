'use client';

import { useState, type ReactNode } from 'react';
import { ChevronRight, CircleCheck, Link2, MapPin } from 'lucide-react';
import { splitAddressParts } from '@/lib/operation/address-parts';

/**
 * Destino do pedido conforme o "Formulário" E01: endereço conhecido vira cartão;
 * os campos abrem só para digitar ou corrigir. O editor permanece montado para
 * preservar o que ele calcula (bairro, link de mapa, sugestões).
 */
export function DestinationCard({ address, neighborhood = '', status = 'Destino selecionado', invalid = false, origin = 'none', completed = false, children, location }: {
  address: string; neighborhood?: string; status?: string; invalid?: boolean; origin?: 'point' | 'text' | 'none'; completed?: boolean; children: ReactNode; location: ReactNode;
}) {
  // null = automático (abre enquanto não há endereço); o foco no editor prende aberto.
  const [open, setOpen] = useState<boolean | null>(null);
  const filled = Boolean(address.trim());
  const expanded = invalid || (open ?? !filled);
  const parts = splitAddressParts(address);
  const title = parts.street && parts.number ? `${parts.street}, ${parts.number}` : parts.street || address;
  const area = parts.neighborhood || neighborhood;
  return <div data-destination-card={expanded ? 'editing' : 'summary'} className={expanded ? 'flex flex-col gap-3' : 'flex flex-col gap-1 rounded-2xl bg-zinc-800/40 p-4'}>
    {!expanded && <>
      <button type="button" aria-label="Editar endereço de entrega" onClick={() => setOpen(true)} className="flex min-h-11 items-center gap-3 text-left">
        <MapPin size={21} aria-hidden="true" className="shrink-0 text-emerald-300" />
        <span className="min-w-0 flex-1 break-words text-base font-bold text-zinc-50">{title}</span>
        <ChevronRight size={19} aria-hidden="true" className="shrink-0 text-zinc-300" />
      </button>
      <p className="break-words text-xs text-zinc-400">{[area, status].filter(Boolean).join(' · ')}</p>
    </>}
    <div hidden={!expanded} className={expanded ? 'flex flex-col gap-3' : 'hidden'} onFocusCapture={() => setOpen(true)}>
      {children}
      {filled && !invalid && <button type="button" onClick={() => setOpen(false)} className="min-h-11 self-start text-xs font-bold text-emerald-300">Concluir endereço</button>}
    </div>
    {filled && <p data-location-origin={origin} className={'flex items-center gap-2 text-xs font-semibold ' + (origin === 'point' ? 'text-emerald-300' : 'text-zinc-400')}>
      {origin === 'point' ? <CircleCheck size={15} aria-hidden="true" className="shrink-0" /> : <Link2 size={15} aria-hidden="true" className="shrink-0" />}
      {origin === 'point' ? (completed ? 'Localização original preservada' : 'Localização vinculada') : 'Link gerado pelo endereço'}
    </p>}
    {location}
  </div>;
}
