'use client';
import { useState } from 'react';
import type { Delivery } from '@/types';
import type { RefundMethod } from '@/lib/operation/redelivery-closure';
import { PremiumChoicePicker } from '@/components/ui/PremiumChoicePicker';

const money = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** Devoluções combinadas e ainda não feitas: somem da lista quando registradas. */
export function PendingRefunds({ items, disabled, onSettle }: { items: Delivery[]; disabled: boolean; onSettle: (id: string, refund: { amountCents: number; method: RefundMethod }) => void }) {
  const [method, setMethod] = useState<Record<string, RefundMethod | ''>>({});
  if (!items.length) return null;
  return <section aria-label="Reembolsos pendentes" className="space-y-3 rounded-[24px] border border-amber-500/25 bg-amber-500/5 p-4">
    <h2 className="text-sm font-bold text-amber-200">Reembolsos pendentes · {items.length}</h2>
    {items.map(item => { const owed = item.order_cancellation?.settlement === 'refund_pending' ? item.order_cancellation : item.redelivery_closure!, cents = owed.pending_cents || 0, chosen = method[item.id] || ''; return <div key={item.id} className="space-y-2 border-t border-zinc-800 pt-3">
      <p className="text-xs text-zinc-100"><b>{item.customer_name || 'Cliente'}</b> · {money(cents)}</p>
      <p className="text-[11px] text-zinc-400">{owed.reason}</p>
      <PremiumChoicePicker label="Como foi devolvido" value={chosen} onChange={value => setMethod(old => ({ ...old, [item.id]: value as RefundMethod | '' }))} options={[{ value: '', label: 'Como foi devolvido?' }, { value: 'pix', label: 'Pix' }, { value: 'dinheiro', label: 'Dinheiro' }, { value: 'cartao', label: 'Estorno no cartão' }, { value: 'plataforma', label: 'Pela plataforma' }]}/>
      <button type="button" disabled={disabled || !chosen} onClick={() => chosen && onSettle(item.id, { amountCents: cents, method: chosen })} className="min-h-12 w-full rounded-xl bg-emerald-500 text-xs font-bold text-zinc-950 disabled:opacity-40">Registrar devolução</button>
    </div>; })}
  </section>;
}
