'use client';
import { History, Zap } from 'lucide-react';
import { useState } from 'react';
import { customerAddresses } from '@/lib/customer-contact-book';
import { addressKey, likelyTypoOf } from '@/lib/operation/address-correction';
import { useAppStore } from '@/store/useAppStore';
import type { CustomerAddress } from '@/types';

/** Desenho 08: aponta o possível erro e oferece o endereço do próprio cliente. Nada é trocado sozinho. */
export function KnownAddressSuggestion({ customerId, address, mapsLink, onUse }: { customerId?: string; address: string; mapsLink: string; onUse: (entry: CustomerAddress) => void }) {
  const customer = useAppStore(state => customerId ? state.customers.find(item => item.id === customerId) : undefined);
  const deliveries = useAppStore(state => state.deliveries);
  const [kept, setKept] = useState('');
  const known = customer ? likelyTypoOf(customerAddresses(customer), address) : null;
  if (!known || kept === address) return null;
  const usedBefore = deliveries.some(item => item.customer_id === customerId && item.completed && addressKey(item.address_string) === addressKey(known.address));
  return <section data-known-address="true" aria-label="Possível erro no endereço" className="rounded-2xl border border-emerald-500/30 bg-emerald-500/[.06] p-3">
    <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300"><Zap size={15} aria-hidden="true" />Ligeiro encontrou uma alternativa</p>
    <p className="mt-2 text-xs text-zinc-500">Parece um erro de digitação. Endereço conhecido do cliente:</p>
    <p className="mt-1 break-words text-base font-bold text-zinc-100">{known.address}</p>
    {usedBefore && <p className="mt-1 flex items-center gap-1.5 text-xs text-zinc-400"><History size={14} aria-hidden="true" />Já usado em entrega concluída</p>}
    {mapsLink.trim() && <p className="mt-1 text-xs text-zinc-400">O link informado neste pedido continua valendo.</p>}
    <button type="button" onClick={() => onUse(known)} className="mt-3 min-h-12 w-full rounded-xl bg-emerald-400 text-sm font-bold text-zinc-950">Usar endereço conhecido</button>
    <button type="button" onClick={() => setKept(address)} className="mt-1 min-h-11 w-full text-xs font-semibold text-zinc-400">Manter o que digitei</button>
  </section>;
}
