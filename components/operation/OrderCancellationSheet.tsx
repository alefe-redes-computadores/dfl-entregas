'use client';
import { useRef, useState } from 'react';
import { Ban, CheckCircle2 } from 'lucide-react';
import { FilterSheet } from '@/components/ui/FilterSheet';
import { PremiumChoicePicker } from '@/components/ui/PremiumChoicePicker';
import { cancelOrder, receivedCents } from '@/lib/operation/order-cancellation';
import type { RefundMethod } from '@/lib/operation/redelivery-closure';
import { toast } from '@/lib/operational-toast';
import { useAppStore } from '@/store/useAppStore';
import type { Delivery } from '@/types';

const money = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const REFUND_METHODS = [{ value: 'pix', label: 'Pix' }, { value: 'dinheiro', label: 'Dinheiro' }, { value: 'cartao', label: 'Estorno no cartão' }, { value: 'plataforma', label: 'Pela plataforma' }];
type Destiny = 'refund_pending' | 'refunded' | 'kept_by_agreement';

/** DS23 — mostra o que o cancelamento faz e o que fica para a pessoa decidir, antes de gravar. */
export function OrderCancellationSheet({ delivery, onClose }: { delivery: Delivery; onClose: () => void }) {
  const updateDelivery = useAppStore(state => state.updateDelivery);
  const user = useAppStore(state => state.user);
  const [reason, setReason] = useState('');
  const [returned, setReturned] = useState<boolean | null>(null);
  const [destiny, setDestiny] = useState<Destiny>('refund_pending');
  const [method, setMethod] = useState<RefundMethod | ''>('');
  const [agreement, setAgreement] = useState('');
  const [busy, setBusy] = useState(false);
  const flight = useRef(false);
  const received = receivedCents(delivery);
  const delivered = delivery.completed === true;
  const ready = reason.trim().length >= 3 && (!delivered || returned !== null) &&
    (!received || destiny === 'refund_pending' || (destiny === 'refunded' ? Boolean(method) : agreement.trim().length >= 5));

  const confirm = async () => {
    if (flight.current || !ready) return;
    flight.current = true; setBusy(true);
    try {
      const patch = cancelOrder(delivery, {
        reason, stockRecovered: delivered ? returned : null,
        refund: received && destiny === 'refunded' && method ? { amountCents: received, method } : null,
        agreement: received && destiny === 'kept_by_agreement' ? agreement : null,
      }, { uid: user?.uid || '', name: user?.displayName || user?.email?.split('@')[0] || '' }, new Date().toISOString());
      await updateDelivery(delivery.id, patch, undefined, delivery.updated_at ?? null);
      toast.success('Pedido cancelado. O histórico foi preservado.');
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível cancelar agora.');
    } finally { flight.current = false; setBusy(false); }
  };

  const field = 'h-12 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100';
  const option = (selected: boolean) => `min-h-12 rounded-xl border px-2 text-xs font-bold ${selected ? 'border-sky-400/60 bg-sky-500/10 text-sky-200' : 'border-zinc-700 text-zinc-300'}`;
  return <FilterSheet title="Cancelar pedido" closeLabel="Fechar cancelamento" headerIcon={<Ban size={20} />} onClose={() => { if (!flight.current) onClose(); }}>
    <p className="break-words text-sm font-bold text-zinc-100">{delivery.customer_name || 'Cliente'}</p>
    <input aria-label="Motivo do cancelamento" placeholder="Motivo do cancelamento" maxLength={200} value={reason} onChange={event => setReason(event.target.value)} className={field} />
    {delivered && <fieldset className="space-y-2 border-t border-zinc-800 pt-3">
      <legend className="text-xs font-semibold text-zinc-200">Já foi entregue. Os produtos voltaram para a loja?</legend>
      <div className="grid grid-cols-2 gap-2">{([[true, 'Voltaram'], [false, 'Não voltaram']] as const).map(([value, label]) => <button key={label} type="button" aria-pressed={returned === value} onClick={() => setReturned(value)} className={option(returned === value)}>{label}</button>)}</div>
    </fieldset>}
    {received > 0 && <fieldset className="space-y-2 border-t border-zinc-800 pt-3">
      <legend className="text-xs font-semibold text-zinc-200">Recebido: {money(received)}. O que acontece com o dinheiro?</legend>
      <div className="grid grid-cols-3 gap-2">{([['refund_pending', 'Devolver depois'], ['refunded', 'Já devolvi'], ['kept_by_agreement', 'Fica por acordo']] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={destiny === value} onClick={() => setDestiny(value)} className={option(destiny === value)}>{label}</button>)}</div>
      {destiny === 'refunded' && <PremiumChoicePicker label="Como foi devolvido" value={method} onChange={value => setMethod(value as RefundMethod | '')} options={[{ value: '', label: 'Como foi devolvido?' }, ...REFUND_METHODS]} />}
      {destiny === 'kept_by_agreement' && <input aria-label="Acordo com o cliente" placeholder="O que foi combinado com o cliente" maxLength={240} value={agreement} onChange={event => setAgreement(event.target.value)} className={field} />}
    </fieldset>}
    <ul className="space-y-1.5 border-t border-zinc-800 pt-3 text-xs text-zinc-300">
      {['O pedido e o histórico continuam salvos', delivered ? 'O motoboy mantém o que ganhou por esta entrega' : 'Sai da rota e das cobranças pendentes',
        'Nenhum dinheiro é devolvido automaticamente', ...(delivery.origin && delivery.origin !== 'loja' ? ['Cancele também no aplicativo da plataforma'] : [])]
        .map(item => <li key={item} className="flex gap-2"><CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-300" aria-hidden="true" />{item}</li>)}
    </ul>
    <button type="button" disabled={!ready || busy} aria-busy={busy} onClick={() => void confirm()} className="min-h-12 w-full rounded-2xl bg-red-500 text-sm font-bold text-white disabled:bg-zinc-800 disabled:text-zinc-500">{busy ? 'Cancelando…' : 'Confirmar cancelamento'}</button>
  </FilterSheet>;
}
