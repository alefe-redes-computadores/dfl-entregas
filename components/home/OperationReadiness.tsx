'use client';

import { openRouteSummary } from '@/lib/operation/open-routes';
import { departureChangeShortfalls } from '@/lib/operation/departure-change';
import { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight, ClipboardCheck, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import type { Delivery, Route } from '@/types';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { isDeliveryFulfillment } from '@/lib/delivery-mode';
import { isFutureScheduledDelivery } from '@/lib/scheduled-delivery';
import { LigeiroInsight } from '@/components/assistant/LigeiroNote';

type Highlight = { key: string; label: string; description: string; href: string; tone: 'red'|'amber'|'sky'; icon: typeof AlertTriangle };
interface Props { routes: Route[]; deliveries: Delivery[]; pendingSettlements: number; pendingSiteOrders: number; summaryOnly?:boolean; highlights?:Highlight[]; onOpen?:(href:string)=>void; }

export function OperationReadiness({ routes, deliveries, pendingSettlements, pendingSiteOrders, summaryOnly=false, highlights=[], onOpen }: Props) {
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);
  const active = deliveries.filter((delivery) =>
    !delivery.completed && !delivery.operational_dismissed_at &&
    !isCancelledSiteDelivery(delivery) && isDeliveryFulfillment(delivery) &&
    // Pedido do Site ainda sem rota pertence à Caixa; já alocado, conta como qualquer entrega.
    (delivery.source_system !== 'dfl_site' || Boolean(delivery.route_id)) && !isFutureScheduledDelivery(delivery),
  );
  const validRoutes = new Set(routes.map((route) => route.id));
  const withoutRoute = active.filter((delivery) => !delivery.route_id || !validRoutes.has(delivery.route_id));
  const withoutAddress = active.filter((delivery) => !String(delivery.address_string || '').trim());
  const routeSummary = openRouteSummary(routes, new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }));
  const openRoutes = routeSummary.total;
  const changeShort = departureChangeShortfalls(routes, deliveries);
  const issues = [
    { key: 'change', label: 'Rotas sem troco suficiente para sair', count: changeShort.length, href: changeShort.length === 1 ? `/rotas/details?id=${encodeURIComponent(changeShort[0].id)}` : '/rotas' },
    { key: 'route', label: 'Entregas sem rota válida', count: withoutRoute.length, href: withoutRoute[0]?.id ? `/entregas/editar?id=${encodeURIComponent(withoutRoute[0].id)}` : '/entregas' },
    { key: 'address', label: 'Endereço ausente', count: withoutAddress.length, href: withoutAddress[0]?.id ? `/entregas/editar?id=${encodeURIComponent(withoutAddress[0].id)}` : '/entregas' },
    { key: 'settle', label: 'Acertos de motoboys pendentes', count: pendingSettlements, href: '/motoboys' },
  ].filter((item) => item.count > 0);
  // Pedidos do Site têm autoridade e ação na própria Caixa de Entrada.
  const critical = issues.filter((item) => item.key !== 'settle').length;
  // Início: a operação e o nome de cada problema, na mesma autoridade da Central de alertas.
  if (summaryOnly) {
    // "Em rota" é quem já saiu: rota aberta com saída registrada, não apenas vinculada.
    const departed = new Set(routes.filter((route) => route.status === 'aberta' && (route.started_at || route.departure_time)).map((route) => route.id));
    const onRoute = active.filter((delivery) => departed.has(delivery.route_id)).length;
    const metric = (value: number, label: string, tone: string) => <div className="min-w-0"><p className={`font-heading text-2xl font-black leading-none tabular-nums ${tone}`}>{value}</p><p className="mt-1 text-[10px] text-zinc-400">{label}</p></div>;
    const openAll = () => window.dispatchEvent(new Event('dfl:open-operational-alerts'));
    // DE14: sem nada em ação, o resumo conta o que foi feito em vez de mostrar zeros.
    const quiet = !active.length && !openRoutes;
    const orders = deliveries.filter((delivery) => !isCancelledSiteDelivery(delivery));
    const finished = routes.filter((route) => route.status !== 'aberta').length;
    const calm = quiet && !highlights.length && !pendingSiteOrders;
    const counts = quiet ? <>
      {metric(orders.length, orders.length === 1 ? 'Pedido' : 'Pedidos', 'text-zinc-50')}
      {metric(orders.filter((delivery) => delivery.completed).length, 'Concluídos', 'text-emerald-300')}
      {metric(finished, finished === 1 ? 'Rota finalizada' : 'Rotas finalizadas', 'text-zinc-50')}
    </> : <>
      {metric(active.length, 'Em ação', 'text-zinc-50')}
      {metric(openRoutes, openRoutes === 1 ? 'Rota aberta' : 'Rotas abertas', 'text-sky-300')}
      {metric(onRoute, 'Em rota', 'text-zinc-50')}
    </>;
    if (calm) return (
      <section className="mb-2 rounded-[20px] border border-zinc-800 bg-zinc-900/65 p-3" aria-label="Prontidão da operação">
        <h2 className="flex items-center gap-2 text-sm font-black text-zinc-100"><ShieldCheck size={18} className="text-emerald-400" aria-hidden="true"/>Operação em dia</h2>
        <p className="mt-1 text-[11px] text-zinc-400">Nenhuma pendência requer atenção.</p>
        <div className="mt-3 grid grid-cols-3 gap-2 border-t border-zinc-800/70 pt-3">{counts}</div>
      </section>
    );
    return (
      <section className="mb-2 rounded-[20px] border border-zinc-800 bg-zinc-900/65 p-3" aria-label="Prontidão da operação">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-black text-zinc-100">Operação de hoje</h2>
          <span className={`text-[11px] font-bold ${highlights.length ? 'text-amber-300' : 'text-emerald-300'}`}>{highlights.length ? `${highlights.length} ${highlights.length === 1 ? 'ponto de atenção' : 'pontos de atenção'}` : 'Nada pede decisão'}</span>
        </div>
        {/* O Ligeiro põe a primeira decisão na frente; os números viram contexto. */}
        {highlights.length > 0 && (() => {
          const [lead, next] = highlights;
          const money = (key: string) => /change|cash|settle|pix/.test(key);
          const NextIcon = next?.icon;
          return <div className="mt-2">
            <LigeiroInsight variant="priority" domain={money(lead.key) ? 'financeiro' : 'rotas'} context="Comece por aqui" title={lead.label} detail={lead.description} action="Resolver agora" attention={lead.tone !== 'sky'} onAction={() => onOpen?.(lead.href)}/>
            {next && NextIcon && <button type="button" onClick={() => onOpen?.(next.href)} className="mt-1 flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left">
              <NextIcon size={16} className={`shrink-0 ${next.tone === 'red' ? 'text-red-400' : next.tone === 'sky' ? 'text-sky-300' : 'text-amber-400'}`}/>
              <span className="min-w-0 flex-1"><span data-dfl-action-title className="block break-words text-xs font-black text-zinc-100">{next.label}</span><span data-dfl-action-description className="mt-0.5 block break-words text-[11px] leading-snug text-zinc-400">{next.description}</span></span>
              <ChevronRight size={15} className="shrink-0 text-zinc-500"/>
            </button>}
          </div>;
        })()}
        <p className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1 px-1 py-1 text-[11px] text-zinc-400">{(quiet
          ? [[orders.length, orders.length === 1 ? 'pedido' : 'pedidos'], [orders.filter((delivery) => delivery.completed).length, 'concluídos'], [finished, finished === 1 ? 'rota finalizada' : 'rotas finalizadas']]
          : [[active.length, 'em ação'], [openRoutes, openRoutes === 1 ? 'rota aberta' : 'rotas abertas'], [onRoute, 'em rota']]
        ).map(([value, label]) => <span key={String(label)}><b className="mr-1 font-heading text-base font-black tabular-nums text-zinc-50">{value}</b>{label}</span>)}</p>
        {routeSummary.other > 0 && <p className="px-1 pb-1 text-[11px] text-amber-300">Rotas abertas: {routeSummary.scope}.</p>}
        {/* O sino é o acesso à Central; aqui só quando há decisões além das duas à vista. */}
        {highlights.length > 2 && <button type="button" onClick={openAll} aria-label="Ver pendências da operação" className="flex min-h-11 w-full items-center justify-between gap-2 border-t border-zinc-800/70 text-[11px] font-bold text-sky-300">
          <span>Ver todas as pendências ({highlights.length})</span><ChevronRight size={14}/>
        </button>}
      </section>
    );
  }
  return (
    <section className="mb-2 rounded-[20px] border border-zinc-800 bg-zinc-900/65 p-3" aria-label="Prontidão da operação">
      <button type="button" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded}
        className="flex min-h-12 w-full items-center gap-3 text-left">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${critical ? 'bg-amber-500/10 text-amber-400' : 'bg-emerald-500/10 text-emerald-400'}`}>
          {critical ? <ClipboardCheck size={19}/> : <ShieldCheck size={19}/>}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-black text-zinc-100">Prontidão operacional</span>
          <span className="mt-0.5 block text-[10px] text-zinc-400">
            {active.length} entrega{active.length === 1 ? '' : 's'} em ação · {openRoutes} rota{openRoutes === 1 ? '' : 's'} aberta{openRoutes === 1 ? '' : 's'}{pendingSiteOrders > 0 ? ' · pedidos do Site na Caixa' : ''}
          </span>
        </span>
        <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${critical ? 'bg-amber-500/10 text-amber-300' : 'bg-emerald-500/10 text-emerald-300'}`}>
          {critical ? `${critical} atenção` : 'Sem alerta crítico'}
        </span>
        <ChevronDown size={16} className={`shrink-0 text-zinc-400 transition-transform ${expanded ? 'rotate-180' : ''}`}/>
      </button>
      {expanded && <div className="mt-2 space-y-1.5 border-t border-zinc-800 pt-3">
        {issues.length ? issues.map((item) => <button key={item.key} type="button" onClick={() => router.push(item.href)}
          className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-zinc-800/80 bg-zinc-950/45 px-3 text-left text-[11px] text-zinc-300">
          <AlertTriangle size={14} className="shrink-0 text-amber-400"/>
          <span className="min-w-0 flex-1">{item.label}</span><span className="font-black tabular-nums">{item.count}</span><ChevronRight size={14}/>
        </button>) : <p className="rounded-xl border border-emerald-500/15 bg-emerald-500/[.04] p-3 text-[11px] text-emerald-300">Nenhuma pendência identificada nos dados carregados.</p>}
        <p className="px-1 pt-1 text-[10px] leading-relaxed text-zinc-500">Conferência baseada nos dados carregados neste dispositivo. Não substitui a conferência física dos pedidos, do caixa e do APK.</p>
      </div>}
    </section>
  );
}
