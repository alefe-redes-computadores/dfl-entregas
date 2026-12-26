'use client';

import { BadgeCheck, Wallet } from 'lucide-react';
import type { Delivery } from '@/types';
import { METHOD_LABEL, routeMoneySummary, type RouteMoneyMethod } from '@/lib/operation/route-money-summary';
import { amountBR } from '@/lib/format-money';

/** Conferência financeira da rota: quem já pagou, quem paga na entrega e o total a receber. */
export function RouteMoneyPanel({ deliveries, hidden }: { deliveries: readonly Delivery[]; hidden: boolean }) {
  const summary = routeMoneySummary(deliveries);
  if (!summary.rows.length) return null;
  const money = (value: number) => hidden ? 'R$ •••' : `R$ ${amountBR(value / 100)}`;
  const methods = (Object.keys(METHOD_LABEL) as RouteMoneyMethod[]).filter(kind => summary.methods[kind]);
  return <section aria-label="Conferência financeira da rota" data-route-money className="border-b border-white/[.07] px-1 pb-4">
    <h2 className="font-heading text-base font-black text-zinc-100">Financeiro da rota</h2>
    <ul className="mt-1 divide-y divide-white/[.06]">{summary.rows.map(row => <li key={row.id} data-money-row={row.tone} className="flex items-start gap-3 py-2.5">
      {row.tone === 'prepaid' ? <BadgeCheck size={16} className="mt-0.5 shrink-0 text-emerald-300" aria-hidden="true" /> : <Wallet size={16} className="mt-0.5 shrink-0 text-amber-300" aria-hidden="true" />}
      <span className="min-w-0 flex-1"><span className="block break-words text-[13px] font-bold text-zinc-100">{row.name}</span><span className="block text-xs text-zinc-400">{row.origin} · {row.label}</span></span>
      <span className="shrink-0 text-[13px] font-bold tabular-nums text-zinc-200">{money(row.cents)}</span>
    </li>)}</ul>
    <dl className="space-y-1.5 border-t border-white/[.08] pt-3 text-[13px]">
      <div className="flex justify-between gap-3 text-zinc-300"><dt>Valor dos pedidos</dt><dd className="tabular-nums">{money(summary.ordersCents)}</dd></div>
      {summary.prepaidCents > 0 && <div className="flex justify-between gap-3 text-emerald-300"><dt>Sem cobrança na entrega</dt><dd className="tabular-nums">{money(summary.prepaidCents)}</dd></div>}
      <div className="flex items-baseline justify-between gap-3 pt-1 font-black text-zinc-100"><dt>A receber na entrega</dt><dd data-money-to-receive className="text-xl tabular-nums text-amber-300">{money(summary.toReceiveCents)}</dd></div>
    </dl>
    {methods.length > 0 && <p className="mt-1 text-xs text-zinc-400">{methods.map(kind => `${METHOD_LABEL[kind]} ${money(summary.methods[kind]!)}`).join(' · ')}</p>}
  </section>;
}
