'use client';

import { BadgeCheck, Banknote, Clock3, ShieldCheck, Wallet } from 'lucide-react';
import type { Delivery } from '@/types';
import { METHOD_LABEL, routeMoneySummary, type RouteMoneyMethod, type RouteMoneySummary } from '@/lib/operation/route-money-summary';
import { amountBR } from '@/lib/format-money';

/** Conferência financeira da rota: quem já pagou, quem paga na entrega e o total a receber. */
export function RouteMoneyPanel({ deliveries, hidden }: { deliveries: readonly Delivery[]; hidden: boolean }) {
  const summary = routeMoneySummary(deliveries);
  if (!summary.rows.length) return null;
  const money = (value: number) => hidden ? 'R$ •••' : `R$ ${amountBR(value / 100)}`;
  const methods = (Object.keys(METHOD_LABEL) as RouteMoneyMethod[]).filter(kind => summary.methods[kind]);
  return <section aria-label="Conferência financeira da rota" data-route-money className="border-b border-white/[.07] px-1 pb-4">
    <h2 className="flex items-center gap-2 font-heading text-base font-semibold text-zinc-100"><Wallet size={18} className="shrink-0 text-emerald-300" aria-hidden="true" />Conferência financeira da rota</h2>
    <RouteMoneyTotals summary={summary} money={money} />
    {methods.length > 0 && <p className="mt-2 text-xs text-zinc-400">Na entrega: {methods.map(kind => `${METHOD_LABEL[kind]} ${money(summary.methods[kind]!)}`).join(' · ')}</p>}
    <ul className="mt-2 divide-y divide-white/[.06] border-t border-white/[.08]">{summary.rows.map(row => <li key={row.id} data-money-row={row.tone} className="flex items-start gap-3 py-2.5">
      {row.tone === 'prepaid' ? <BadgeCheck size={16} className="mt-0.5 shrink-0 text-sky-300" aria-hidden="true" /> : <Wallet size={16} className="mt-0.5 shrink-0 text-emerald-300" aria-hidden="true" />}
      <span className="min-w-0 flex-1"><span className="block break-words text-[13px] font-semibold text-zinc-100">{row.name}</span><span className="block text-xs text-zinc-400">{row.origin} · {row.label}</span></span>
      <span className="shrink-0 text-[13px] font-semibold tabular-nums text-zinc-200">{money(row.cents)}</span>
    </li>)}</ul>
  </section>;
}

/** GOLD: valor comercial, a receber na entrega e o que já está pago — a mesma leitura em toda superfície. */
export function RouteMoneyTotals({ summary, money }: { summary: RouteMoneySummary; money: (cents: number) => string }) {
  const lines = [
    { key: 'receive', Icon: Banknote, title: 'A receber na entrega', note: summary.toReceiveCents ? 'Cobrança pelo entregador' : 'Nada a cobrar', cents: summary.toReceiveCents, tone: 'text-emerald-300', chip: 'bg-emerald-500/10', show: true },
    { key: 'platform', Icon: ShieldCheck, title: 'Pago pela plataforma', note: 'Não cobrar do cliente', cents: summary.platformCents, tone: 'text-sky-300', chip: 'bg-sky-500/10', show: summary.platformCents > 0 },
    { key: 'received', Icon: BadgeCheck, title: 'Já recebido', note: 'Não cobrar do cliente', cents: summary.receivedCents, tone: 'text-sky-300', chip: 'bg-sky-500/10', show: summary.receivedCents > 0 },
    { key: 'later', Icon: Clock3, title: 'A receber depois', note: 'Fora desta saída', cents: summary.laterCents, tone: 'text-amber-300', chip: 'bg-amber-500/10', show: summary.laterCents > 0 },
  ];
  return <>
    <p className="mt-2 flex items-baseline justify-between gap-3"><span className="text-xs text-zinc-400">Valor total dos pedidos</span><span className="text-xl font-semibold tabular-nums text-zinc-100">{money(summary.ordersCents)}</span></p>
    {summary.feeCents > 0 && <>
      <p data-money-fee className="mt-1 flex items-baseline justify-between gap-3"><span className="text-xs text-zinc-400">Taxa de nova entrega</span><span className="text-sm font-semibold tabular-nums text-amber-300">+ {money(summary.feeCents)}</span></p>
      <p data-money-grand-total className="mt-1 flex items-baseline justify-between gap-3"><span className="text-xs text-zinc-400">Total com taxa</span><span className="text-sm font-semibold tabular-nums text-zinc-100">{money(summary.totalCents)}</span></p>
    </>}
    <dl className="mt-2 space-y-2 border-t border-white/[.08] pt-2">{lines.filter(line => line.show).map(({ key, Icon, title, note, cents, tone, chip }) => <div key={key} data-money-total={key} className="flex items-center gap-2.5">
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${chip} ${tone}`}><Icon size={17} aria-hidden="true" /></span>
      <dt className="min-w-0 flex-1"><span className="block text-[13px] font-semibold text-zinc-100">{title}</span><span className="block text-xs text-zinc-400">{note}</span></dt>
      <dd {...(key === 'receive' ? { 'data-money-to-receive': true } : {})} className={`shrink-0 text-lg font-semibold tabular-nums ${tone}`}>{money(cents)}</dd>
    </div>)}</dl>
  </>;
}
