'use client';
import { useState } from 'react';
import type { Delivery } from '@/types';
import { paidBeforeDelivery, type RefundMethod } from '@/lib/operation/redelivery-closure';
import { parseMoneyDraft } from '@/lib/route-cash-flow';
import { PremiumChoicePicker } from '@/components/ui/PremiumChoicePicker';

type Input = { reason: string; refund: { amountCents: number; method: RefundMethod } | null; pendingCents?: number; agreement?: string };
type Money = 'refunded' | 'refund_pending' | 'kept_by_agreement';

/** Saída secundária do retorno: recolhida para não competir com a nova tentativa. */
export function RedeliveryClosureForm({ delivery, disabled, onClose }: { delivery: Delivery; disabled: boolean; onClose: (input: Input) => void }) {
  const [reason, setReason] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<RefundMethod | ''>('');
  const [money, setMoney] = useState<Money>('refunded');
  const [agreement, setAgreement] = useState('');
  const paid = paidBeforeDelivery(delivery);
  const cents = Math.round(parseMoneyDraft(amount) * 100);
  const ready = reason.trim().length >= 3 && (!paid || (money === 'refunded' ? cents > 0 && Boolean(method) : money === 'refund_pending' ? cents > 0 : agreement.trim().length >= 5));
  const field = 'h-12 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100';
  return <details><summary className="flex min-h-10 cursor-pointer items-center text-[11px] font-bold text-zinc-400">Encerrar sem entregar</summary>
    <div className="space-y-2 pt-1">
      {delivery.source_system === 'dfl_site' && <p className="text-[11px] leading-relaxed text-amber-200">Isto encerra só a tentativa de entrega. A venda continua aberta: o cancelamento é feito no Admin do Site.</p>}
      <input aria-label="Motivo do encerramento" placeholder="Motivo" maxLength={200} value={reason} onChange={event => setReason(event.target.value)} className={field}/>
      {paid && <>
        <p className="text-[11px] text-amber-200">Pedido pago. O que acontece com o dinheiro?</p>
        <div role="group" aria-label="Destino do pagamento" className="grid grid-cols-3 gap-2">{([['refunded', 'Já devolvi'], ['refund_pending', 'Devolver depois'], ['kept_by_agreement', 'Fica por acordo']] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={money === value} onClick={() => setMoney(value)} className={`min-h-12 rounded-xl border px-1 text-[11px] font-bold ${money === value ? 'border-sky-400/60 bg-sky-500/10 text-sky-200' : 'border-zinc-700 text-zinc-300'}`}>{label}</button>)}</div>
        {money === 'kept_by_agreement'
          ? <input aria-label="Acordo com o cliente" placeholder="O que foi combinado com o cliente" maxLength={240} value={agreement} onChange={event => setAgreement(event.target.value)} className={field}/>
          : <input inputMode="decimal" aria-label="Valor do reembolso em reais" placeholder={money === 'refunded' ? 'Valor devolvido' : 'Valor a devolver'} value={amount} onChange={event => setAmount(event.target.value)} className={field}/>}
        {money === 'refunded' && <PremiumChoicePicker label="Como foi devolvido" value={method} onChange={value => setMethod(value as RefundMethod | '')} options={[{ value: '', label: 'Como foi devolvido?' }, { value: 'pix', label: 'Pix' }, { value: 'dinheiro', label: 'Dinheiro' }, { value: 'cartao', label: 'Estorno no cartão' }, { value: 'plataforma', label: 'Pela plataforma' }]}/>}
      </>}
      <button type="button" disabled={disabled || !ready} onClick={() => onClose({ reason, refund: paid && money === 'refunded' && method ? { amountCents: cents, method } : null, ...(paid && money === 'refund_pending' ? { pendingCents: cents } : {}), ...(paid && money === 'kept_by_agreement' ? { agreement } : {}) })} className="min-h-12 w-full rounded-xl border border-red-500/40 text-xs font-bold text-red-300 disabled:opacity-40">Confirmar encerramento</button>
    </div>
  </details>;
}
