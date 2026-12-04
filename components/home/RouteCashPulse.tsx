'use client';

import { useMemo, useState } from 'react';
import { Banknote, ChevronDown, Wallet, Bike, Hash, Smartphone } from 'lucide-react';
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
  const totalTendered = report.reduce((sum, route) => sum + route.tenderedCash, 0);
  const count = report.reduce((sum, route) => sum + route.lines.length, 0);
  const showAmount = (value: number) => privateMode ? 'R$ •••' : formatBRL(value);
  return (
    <div className="mb-3 rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.04] p-3" aria-label="Previsão de dinheiro das rotas abertas">
      <button type="button" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)} className="flex min-h-11 w-full items-center justify-between gap-2 text-left">
        <span className="flex min-w-0 items-center gap-2"><Wallet size={17} className="shrink-0 text-emerald-400"/><span className="min-w-0"><span className="block text-xs font-black text-zinc-100">Dinheiro nas rotas</span><span className="block text-[10px] text-zinc-400">Projeção · {report.length} rota{report.length !== 1 ? 's' : ''} · {count} pedido{count !== 1 ? 's' : ''} em dinheiro</span></span></span>
        <ChevronDown size={16} className={`shrink-0 text-zinc-400 transition-transform ${expanded ? 'rotate-180' : ''}`}/>
      </button>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-zinc-950/50 px-3 py-2"><p className="text-[10px] text-zinc-400">Saiu na bag</p><p className="text-sm font-black tabular-nums text-zinc-100">{showAmount(totalBag)}</p></div>
        <div className="rounded-xl border border-emerald-500/15 bg-emerald-500/[.06] px-3 py-2"><p className="text-[10px] text-emerald-200/80">Retorno previsto</p><p className="text-base font-black tabular-nums text-emerald-300">{showAmount(totalReturn)}</p></div>
      </div>
      {totalPixChange > 0 && <p className="mt-2 flex items-center gap-1.5 text-[11px] text-amber-300"><Smartphone size={14}/>Troco via Pix previsto: <strong className="tabular-nums">{showAmount(totalPixChange)}</strong></p>}
      {totalCashChange > 0 && <p className="mt-1 flex items-center gap-1.5 text-[11px] text-zinc-300"><Banknote size={14}/>Troco em espécie previsto: <strong className="tabular-nums">{showAmount(totalCashChange)}</strong></p>}
      {expanded && <div className="mt-3 space-y-3 border-t border-zinc-800/70 pt-3">
        <div className="flex justify-between gap-2 text-[11px] text-zinc-300"><span>Dinheiro bruto dos clientes</span><strong className="tabular-nums">{showAmount(totalTendered)}</strong></div>
        {report.map((route) => <section key={route.id} className="rounded-xl border border-zinc-800 bg-zinc-950/40 p-2.5">
          <div className="flex items-center justify-between gap-2 pb-2">
            <span className="min-w-0"><span className="block text-xs font-black text-zinc-100">{route.name}</span><span className="flex items-center gap-1 text-[10px] text-sky-300"><Bike size={12}/>{route.driver || 'Motoboy não informado'}</span></span>
            <span className="shrink-0 text-right"><span className="block text-[9px] text-zinc-400">Retorno previsto</span><strong className="text-sm tabular-nums text-emerald-300">{showAmount(route.expectedPhysicalReturn)}</strong></span>
          </div>
          <div className="space-y-2">
            {route.lines.map((line) => {
              const delivery = line.delivery;
              const orderId = delivery.external_order_id || delivery.order_id || delivery.id;
              const channel = delivery.source_system === 'dfl_site' ? 'Site' : delivery.origin === 'ifood' ? 'iFood' : delivery.origin === 'keeta' ? 'Keeta' : delivery.origin === 'food99' ? '99' : 'Loja';
              return <article key={delivery.id} className="rounded-xl border border-zinc-800/90 bg-zinc-900/70 p-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0"><p className="break-words text-xs font-bold text-zinc-100">{line.customer}</p><p className="mt-0.5 text-[10px] text-zinc-400">Parada {line.stop} · {channel}{delivery.completed ? ' · Baixada, conferir' : ''}</p></div>
                  <span className="shrink-0 rounded-md bg-amber-500/10 px-1.5 py-1 text-[10px] font-bold text-amber-200">{showAmount(line.change)} troco</span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-zinc-400"><span className="flex min-w-0 items-center gap-1 break-all"><Hash size={11} className="shrink-0"/>Pedido {privateMode ? '•••' : orderId}</span>{delivery.ifood_id && <span className="break-all">ID iFood {privateMode ? '•••' : delivery.ifood_id}</span>}</div>
                <div className="mt-2 grid grid-cols-2 gap-2 rounded-lg bg-zinc-950/60 p-2 text-[11px]"><span className="text-zinc-400">{delivery.completed ? 'Cobrança cadastrada' : 'Cobrar'} <strong className="block tabular-nums text-zinc-200">{showAmount(line.charge)}</strong></span><span className="text-zinc-400">{delivery.completed ? 'Bruto cadastrado' : 'Receber'} <strong className="block tabular-nums text-emerald-300">{showAmount(line.tendered)}</strong></span></div>
                {!delivery.completed && line.pixChange > 0 && <p className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold text-amber-300"><Smartphone size={13}/>Pix previsto: {showAmount(line.pixChange)}</p>}
                {!delivery.completed && line.cashChange > 0 && <p className="mt-1 flex items-center gap-1.5 text-[11px] text-zinc-300"><Banknote size={13}/>Espécie prevista: {showAmount(line.cashChange)}</p>}
              </article>;
            })}
            {!route.lines.length && <p className="text-[11px] text-zinc-400">Somente fundo inicial cadastrado.</p>}
          </div>
        </section>)}
        <p className="text-[10px] leading-relaxed text-zinc-400">Previsão sem reaproveitar recebimentos de outras paradas. Considera apenas o fundo inicial para troco em espécie; o restante é previsto via Pix. Não confirma recebimentos nem substitui o acerto.</p>
      </div>}
    </div>
  );
}
