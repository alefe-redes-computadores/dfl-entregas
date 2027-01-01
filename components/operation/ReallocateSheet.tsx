'use client';

import { useRef, useState } from 'react';
import { ArrowRight, Bike, CheckCircle2, Shuffle } from 'lucide-react';
import { addressDetailsLine } from '@/lib/operation/address-reference';
import { FilterSheet } from '@/components/ui/FilterSheet';
import { toast } from '@/lib/operational-toast';
import { useAppStore } from '@/store/useAppStore';
import type { Delivery, Route } from '@/types';

const driverName = (route?: Route) => route?.motoboy_name?.trim() || 'Sem motoboy';
const attempt = (delivery: Delivery) => (delivery.delivery_attempts?.length ? `${delivery.delivery_attempts.length + 1}ª tentativa` : '');

/** OI12: mostra de onde sai, para onde vai e o que muda antes de gravar. */
export function ReallocateSheet({ delivery, from, targets, onClose }: { delivery: Delivery; from?: Route; targets: Route[]; onClose: () => void }) {
  const updateDelivery = useAppStore(state => state.updateDelivery);
  const [targetId, setTargetId] = useState(targets.length === 1 ? targets[0].id : '');
  const [busy, setBusy] = useState(false);
  const flight = useRef(false);
  const target = targets.find(route => route.id === targetId);

  const confirm = async () => {
    if (flight.current || !target) return;
    flight.current = true; setBusy(true);
    try {
      await updateDelivery(delivery.id, { route_id: target.id });
      toast.success(`Entrega realocada para ${target.name}`);
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível realocar agora.');
    } finally { flight.current = false; setBusy(false); }
  };

  return <FilterSheet title="Realocar entrega" closeLabel="Fechar realocação" headerIcon={<Shuffle size={20} />} onClose={() => { if (!flight.current) onClose(); }}>
    <div className="rounded-2xl bg-zinc-900 p-3">
      <p className="break-words text-sm font-bold text-zinc-100">{delivery.customer_name || 'Cliente'}</p>
      {attempt(delivery) && <p className="text-xs text-amber-300">{attempt(delivery)}</p>}
      <p className="mt-1 break-words text-xs text-zinc-400">{[delivery.address_string, addressDetailsLine(delivery)].filter(Boolean).join(' · ')}</p>
    </div>
    {targets.length > 1 && <fieldset className="space-y-1">
      <legend className="text-xs font-semibold text-zinc-300">Para qual rota?</legend>
      {targets.map(route => <label key={route.id} className="flex min-h-11 items-center gap-3 rounded-xl px-1 text-sm text-zinc-200">
        <input type="radio" name="reallocate-route" className="h-4 w-4 accent-emerald-400" checked={targetId === route.id} onChange={() => setTargetId(route.id)} />
        <span className="min-w-0 break-words">{route.name} · {driverName(route)}</span>
      </label>)}
    </fieldset>}
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
      <div className="rounded-2xl bg-rose-500/[.08] p-3"><Bike size={18} className="mx-auto text-rose-300" aria-hidden="true" /><p className="mt-1 break-words text-sm font-bold text-zinc-100">{driverName(from)}</p><p className="break-words text-xs text-zinc-400">{from?.name || 'Rota atual'}</p><p className="text-xs text-rose-300">Retira a entrega</p></div>
      <ArrowRight size={18} className="text-zinc-500" aria-hidden="true" />
      <div className="rounded-2xl bg-emerald-500/[.08] p-3"><Bike size={18} className="mx-auto text-emerald-300" aria-hidden="true" /><p className="mt-1 break-words text-sm font-bold text-zinc-100">{target ? driverName(target) : 'Escolha'}</p><p className="break-words text-xs text-zinc-400">{target?.name || 'rota de destino'}</p><p className="text-xs text-emerald-300">Recebe a entrega</p></div>
    </div>
    <div className="rounded-2xl bg-zinc-900/65 p-3">
      <p className="text-sm font-semibold text-zinc-100">O que muda</p>
      <ul className="mt-2 space-y-1.5 text-xs text-zinc-300">
        {['Rotas e sequência de paradas', 'Endereço, referência e cobrança acompanham o pedido', 'O aviso aos motoboys entra na próxima atualização da rota'].map(item => <li key={item} className="flex gap-2"><CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-300" aria-hidden="true" />{item}</li>)}
      </ul>
      <p className="mt-2 border-t border-zinc-800 pt-2 text-xs text-zinc-400">Visitas anteriores e pagamentos confirmados são preservados. Nada é enviado sozinho.</p>
    </div>
    <button type="button" disabled={!target || busy} aria-busy={busy} onClick={() => void confirm()} className="min-h-12 w-full rounded-2xl bg-amber-500 text-sm font-bold text-zinc-950 disabled:bg-zinc-800 disabled:text-zinc-500">{busy ? 'Realocando…' : 'Confirmar realocação'}</button>
  </FilterSheet>;
}
