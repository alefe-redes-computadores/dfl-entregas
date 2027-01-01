'use client';

import { useState } from 'react';
import { MapPin } from 'lucide-react';
import { toast } from 'sonner';
import { useAppStore } from '@/store/useAppStore';
import { learnedDestination, learnedDestinationPatch } from '@/lib/operation/learned-destination';
import type { Customer, Delivery } from '@/types';

/** Aprendizado integrado à conclusão: aparece só quando há o que guardar e some depois de salvo. */
export function LearnedDestinationCard({ delivery, customer }: { delivery: Delivery; customer?: Customer }) {
  const updateCustomer = useAppStore(state => state.updateCustomer);
  const [saving, setSaving] = useState(false);
  const learned = learnedDestination(customer, delivery);
  if (!customer || !learned) return null;
  const save = async () => {
    setSaving(true);
    try {
      await updateCustomer(customer.id, learnedDestinationPatch(customer, learned), customer.updated_at ?? null);
      toast.success('Destino salvo para os próximos pedidos.');
    } catch { toast.error('Não foi possível salvar. Atualize a ficha e tente novamente.'); }
    finally { setSaving(false); }
  };
  return <section data-learned-destination className="rounded-2xl bg-emerald-500/[.07] p-3">
    <p className="flex items-center gap-2 text-sm font-bold text-zinc-100"><MapPin size={16} className="text-emerald-300" aria-hidden="true"/>Aproveitar nas próximas entregas</p>
    <p className="mt-1 text-xs text-zinc-400">{[learned.mapsLink ? 'Localização nova' : '', learned.reference ? `Referência: ${learned.reference}` : ''].filter(Boolean).join(' · ')}</p>
    <button type="button" disabled={saving} onClick={() => void save()} className="mt-2 min-h-11 w-full rounded-xl bg-emerald-500 text-xs font-black text-zinc-950 disabled:opacity-40">{saving ? 'Salvando...' : 'Salvar neste endereço'}</button>
  </section>;
}
