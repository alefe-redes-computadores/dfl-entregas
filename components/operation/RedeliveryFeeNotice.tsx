'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { useAppStore } from '@/store/useAppStore';
import { confirmOperationalAction } from '@/lib/operation/operational-confirmation';
import { acceptedRedeliveryFeeCents, receiveRedeliveryFee, redeliveryFeeDueCents, type RedeliveryFeeMethod } from '@/lib/delivery-finance';
import type { Delivery } from '@/types';

const brl = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const methods: [RedeliveryFeeMethod, string][] = [['dinheiro', 'Dinheiro'], ['pix', 'Pix'], ['cartao', 'Cartão']];

/** Taxa de nova entrega aceita: cobrada à parte do pedido, com recebimento confirmado por quem opera. */
export function RedeliveryFeeNotice({ delivery }: { delivery: Delivery }) {
  const updateDelivery = useAppStore(state => state.updateDelivery);
  const [busy, setBusy] = useState(false);
  const accepted = acceptedRedeliveryFeeCents(delivery), due = redeliveryFeeDueCents(delivery);
  if (!accepted) return null;
  if (!due) return <p className="mt-3 text-xs font-bold text-emerald-300">Taxa de nova entrega de {brl(accepted)} recebida.</p>;
  const receive = async (method: RedeliveryFeeMethod, label: string) => {
    if (busy) return;
    setBusy(true);
    try {
      if (!await confirmOperationalAction({ title: 'Confirmar recebimento da taxa', description: `${brl(due)} recebidos em ${label.toLowerCase()} pela nova entrega.`, confirmLabel: 'Confirmar recebimento' })) return;
      const latest = useAppStore.getState().deliveries.find(item => item.id === delivery.id);
      if (!latest) throw new Error('Pedido não encontrado neste aparelho.');
      await updateDelivery(delivery.id, { redelivery_fee_receipts: receiveRedeliveryFee(latest, method, new Date().toISOString()) });
      toast.success('Recebimento da taxa registrado.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível registrar. Nada foi confirmado.');
    } finally { setBusy(false); }
  };
  return <section aria-label="Taxa de nova entrega" className="mt-3 rounded-2xl border border-amber-500/25 bg-amber-500/[.07] p-3">
    <p className="text-sm font-black text-amber-200">Taxa de nova entrega a cobrar: {brl(due)}</p>
    <p className="mt-1 text-xs leading-relaxed text-zinc-400">{delivery.completed ? 'Como foi recebida?' : 'Aceita pelo cliente. Cobre na entrega; o valor do pedido não muda.'}</p>
    {delivery.completed && <div className="mt-2 grid grid-cols-3 gap-2">{methods.map(([method, label]) =>
      <button key={method} type="button" disabled={busy} onClick={() => void receive(method, label)} className="min-h-11 rounded-xl border border-zinc-700 text-xs font-black text-zinc-100 disabled:opacity-50">{label}</button>)}</div>}
  </section>;
}
