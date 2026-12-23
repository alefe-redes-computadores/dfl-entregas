'use client';
import { useState } from 'react';
import type { Delivery } from '@/types';
import { paidBeforeDelivery, type RefundMethod } from '@/lib/operation/redelivery-closure';
import { parseMoneyDraft } from '@/lib/route-cash-flow';
import { PremiumChoicePicker } from '@/components/ui/PremiumChoicePicker';

type Input = { reason: string; refund: { amountCents: number; method: RefundMethod } | null };

/** Saída secundária do retorno: recolhida para não competir com a nova tentativa. */
export function RedeliveryClosureForm({ delivery, disabled, onClose }: { delivery: Delivery; disabled: boolean; onClose: (input: Input) => void }) {
  const [reason, setReason] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<RefundMethod | ''>('');
  if (delivery.source_system === 'dfl_site') return <p className="text-[11px] text-zinc-500">Não vai haver nova entrega? Cancele pelo Admin do Site.</p>;
  const paid = paidBeforeDelivery(delivery);
  const cents = Math.round(parseMoneyDraft(amount) * 100);
  const ready = reason.trim().length >= 3 && (!paid || (cents > 0 && Boolean(method)));
  const field = 'h-12 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100';
  return <details><summary className="flex min-h-10 cursor-pointer items-center text-[11px] font-bold text-zinc-400">Encerrar sem entregar</summary>
    <div className="space-y-2 pt-1">
      <input aria-label="Motivo do encerramento" placeholder="Motivo" maxLength={200} value={reason} onChange={event => setReason(event.target.value)} className={field}/>
      {paid && <>
        <p className="text-[11px] text-amber-200">Pedido pago. Devolva o valor ao cliente e registre aqui.</p>
        <input inputMode="decimal" aria-label="Valor reembolsado em reais" placeholder="Valor reembolsado" value={amount} onChange={event => setAmount(event.target.value)} className={field}/>
        <PremiumChoicePicker label="Como foi devolvido" value={method} onChange={value => setMethod(value as RefundMethod | '')} options={[{ value: '', label: 'Como foi devolvido?' }, { value: 'pix', label: 'Pix' }, { value: 'dinheiro', label: 'Dinheiro' }, { value: 'cartao', label: 'Estorno no cartão' }, { value: 'plataforma', label: 'Pela plataforma' }]}/>
      </>}
      <button type="button" disabled={disabled || !ready} onClick={() => onClose({ reason, refund: paid && method ? { amountCents: cents, method } : null })} className="min-h-12 w-full rounded-xl border border-red-500/40 text-xs font-black text-red-300 disabled:opacity-40">Confirmar encerramento</button>
    </div>
  </details>;
}
