'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronDown, Wallet, Bike } from 'lucide-react';
import type { Delivery, Route } from '@/types';
import { buildRouteChangePlan } from '@/lib/route-change-plan';
import { groupDeliveriesByStop } from '@/lib/route-stops';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { useAppStore } from '@/store/useAppStore';

const formatBRL = (amount: number) => amount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** Projeção conservadora: não são lançamentos de caixa nem conciliação. */
export function RouteCashPulse({ routes, deliveries }: { routes: Route[]; deliveries: Delivery[] }) {
  const [expanded, setExpanded] = useState(false);
  const privateMode = useAppStore((state) => state.isPrivacyMode);
  const customers = useAppStore((state) => state.customers);
  const report = useMemo(() => {
    const ids = new Set(routes.map((route) => route.id));
    const customerMap = new Map(customers.map((customer) => [customer.id, customer] as const));
    const byRoute = new Map<string, Delivery[]>();
    for (const delivery of deliveries) {
      if (!delivery.route_id || !ids.has(delivery.route_id) || isCancelledSiteDelivery(delivery)) continue;
      const bucket = byRoute.get(delivery.route_id);
      if (bucket) bucket.push(delivery);
      else byRoute.set(delivery.route_id, [delivery]);
    }
    return routes.map((route) => {
      const ordered = groupDeliveriesByStop(byRoute.get(route.id) || []).flatMap((stop) => stop.deliveries);
      const { flow, lines } = buildRouteChangePlan(ordered, route.change_money || 0, (id) => customerMap.get(id), 'initial_fund_only');
      return { id: route.id, name: route.name, driver: route.motoboy_name, lines, ...flow };
    }).filter((item) => item.initialCash > 0 || item.cashOrders.length > 0);
  }, [routes, deliveries, customers]);
  if (report.length === 0) return null;
  const totalBag = report.reduce((sum, route) => sum + route.initialCash, 0);
  const totalReturn = report.reduce((sum, route) => sum + route.expectedPhysicalReturn, 0);
  const totalPixChange = report.reduce((sum, route) => sum + route.plannedPixChange, 0);
  const totalCashChange = report.reduce((sum, route) => sum + route.plannedCashChange, 0);
  const count = report.reduce((sum, route) => sum + route.lines.length, 0);
  const showAmount = (value: number) => privateMode ? 'R$ •••' : formatBRL(value);
  const row = (label: string, value: string, tone = 'text-zinc-100') => <div className="flex items-baseline justify-between gap-3 text-[11px]"><span className="text-zinc-400">{label}</span><strong className={`shrink-0 tabular-nums ${tone}`}>{value}</strong></div>;
  // Superfície única: linhas e espaço separam, sem caixa dentro de caixa.
  return (
    <div className="mb-3 rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.04] p-3" aria-label="Previsão de dinheiro das rotas abertas">
      <button type="button" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)} className="flex min-h-11 w-full items-center justify-between gap-2 text-left">
        <span className="flex min-w-0 items-center gap-2"><Wallet size={17} className="shrink-0 text-emerald-400"/><span className="min-w-0"><span className="block text-xs font-black text-zinc-100">Dinheiro nas rotas</span><span className="block text-[10px] text-zinc-400">Previsão · {report.length} rota{report.length !== 1 ? 's' : ''} · {count} pedido{count !== 1 ? 's' : ''} em dinheiro</span></span></span>
        <ChevronDown size={16} className={`shrink-0 text-zinc-400 transition-transform ${expanded ? 'rotate-180' : ''}`}/>
      </button>
      <div className="mt-2 grid grid-cols-2 gap-3">
        <div className="min-w-0"><p className="text-[10px] text-zinc-400">Fundo de troco</p><p className="text-lg font-black tabular-nums text-zinc-100">{showAmount(totalBag)}</p></div>
        <div className="min-w-0"><p className="text-[10px] text-emerald-200/80">Retorno previsto</p><p className="text-lg font-black tabular-nums text-emerald-300">{showAmount(totalReturn)}</p></div>
      </div>
      {(totalCashChange > 0 || totalPixChange > 0) && <div className="mt-2 space-y-1 border-t border-emerald-500/10 pt-2">
        {totalCashChange > 0 && row('Troco em espécie previsto', showAmount(totalCashChange))}
        {totalPixChange > 0 && row('Troco via Pix previsto', showAmount(totalPixChange), 'text-amber-300')}
      </div>}
      {expanded && <div className="mt-3 divide-y divide-zinc-800/70 border-t border-zinc-800/70">
        {report.map((route) => <section key={route.id} className="space-y-1.5 py-3">
          <div className="flex items-center justify-between gap-2">
            <span className="min-w-0"><span className="block break-words text-xs font-black text-zinc-100">{route.name}</span><span className="flex items-center gap-1 text-[10px] text-sky-300"><Bike size={12}/>{route.driver || 'Motoboy não informado'}</span></span>
            <span className="shrink-0 text-right"><span className="block text-[9px] text-zinc-400">Retorno previsto</span><strong className="text-sm tabular-nums text-emerald-300">{showAmount(route.expectedPhysicalReturn)}</strong></span>
          </div>
          {row('Fundo de troco', showAmount(route.initialCash))}
          {route.tenderedCash > 0 && row('A receber dos clientes', `+ ${showAmount(route.tenderedCash)}`)}
          {route.plannedCashChange > 0 && row('Troco em espécie', `− ${showAmount(route.plannedCashChange)}`)}
          {route.plannedPixChange > 0 && <div className="border-l-2 border-amber-400/60 pl-2.5">
            {row('Troco complementar', showAmount(route.plannedPixChange), 'text-amber-300')}
            <p className="mt-0.5 text-[10px] leading-relaxed text-zinc-400">O fundo não cobre todo o troco. A previsão considera essa parte via Pix: confira antes da saída.</p>
            <Link href={`/rotas/details?id=${encodeURIComponent(route.id)}`} className="inline-flex min-h-11 items-center gap-1 text-[11px] font-bold text-amber-300">Conferir na rota <ArrowRight size={13}/></Link>
          </div>}
          {route.lines.length > 0 && <ul className="divide-y divide-zinc-800/60 pt-1">
            {route.lines.map((line) => {
              const delivery = line.delivery;
              const orderId = delivery.external_order_id || delivery.order_id || delivery.id;
              const channel = delivery.source_system === 'dfl_site' ? 'Site' : delivery.origin === 'ifood' ? 'iFood' : delivery.origin === 'keeta' ? 'Keeta' : delivery.origin === 'food99' ? '99' : 'Loja';
              return <li key={delivery.id} className="py-2">
                <p className="break-words text-xs font-bold text-zinc-100"><span className="text-zinc-500">{line.stop}. </span><span>{line.customer}</span></p>
                <p className="mt-0.5 break-all text-[10px] text-zinc-500">{channel} · Pedido {privateMode ? '•••' : orderId}{delivery.ifood_id ? ` · ID iFood ${privateMode ? '•••' : delivery.ifood_id}` : ''}{delivery.completed ? ' · Baixada, conferir' : ''}</p>
                <p className="mt-0.5 text-[11px] text-zinc-300">{delivery.completed ? 'Cobrança cadastrada' : 'Cobrar'} <strong className="tabular-nums">{showAmount(line.charge)}</strong> · {delivery.completed ? 'bruto' : 'receber'} <strong className="tabular-nums text-emerald-300">{showAmount(line.tendered)}</strong>{line.change > 0 ? <> · troco <strong className="tabular-nums">{showAmount(line.change)}</strong></> : null}</p>
                {!delivery.completed && line.pixChange > 0 && <p className="mt-0.5 text-[11px] font-semibold text-amber-300">Troco via Pix previsto: {showAmount(line.pixChange)}</p>}
              </li>;
            })}
          </ul>}
          {!route.lines.length && <p className="text-[11px] text-zinc-400">Somente fundo inicial cadastrado.</p>}
        </section>)}
        <p className="pt-3 text-[10px] leading-relaxed text-zinc-400">Valores previstos, ainda não conferidos. O troco em espécie considera só o fundo inicial, sem reaproveitar recebimentos de outras paradas; não substitui o acerto.</p>
      </div>}
    </div>
  );
}
