'use client';
import {siteStatusLabel} from '@/lib/delivery-presentation';
import {withCurrentOperationalReturnTo} from '@/lib/native/navigation';
import {DeliveryOriginBadge} from '@/components/deliveries/DeliveryOriginBadge';

import {
  Banknote,
  Bike,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  History,
  PackageCheck,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { toast } from '@/lib/operational-toast';
import { useAppStore } from '@/store/useAppStore';
import { openDflAdmin } from '@/lib/native/admin-bridge';
import {
  isSiteOrderAwaitingConfirmation,
  isSiteOrderReleasedToLogistics,
  isCancelledSiteDelivery,
} from '@/lib/integration/site-order';
import { isDeliveryFulfillment } from '@/lib/delivery-mode';
import type { Delivery } from '@/types';
import { acknowledgeSiteOrders } from '@/lib/site-order-inbox';

const money = (value: number) =>
  value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });

export function SiteAdminHub({
  selectedDateOrders,
  selectedDateLabel,
  liveContext=true,
}: {
  selectedDateOrders: Delivery[];
  selectedDateLabel: string;
  liveContext?:boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const focusPending = searchParams.get('site') === 'pending';
  const [expanded, setExpanded] = useState(focusPending);
  const [openingAdmin, setOpeningAdmin] = useState(false);
  const deliveries = useAppStore((state) => state.deliveries);
  const routes = useAppStore((state) => state.routes);

  const stats = useMemo(() => {
    const routeIds = new Set(routes.map((route) => route.id));
    const site = deliveries.filter(
      (delivery) => delivery.source_system === 'dfl_site',
    );

    // O dashboard já aplica o contrato temporal canônico da Loja.
    // Usamos a projeção pronta para não criar uma segunda regra de data.
    const selectedDateSite = selectedDateOrders.filter(
      (delivery) => delivery.source_system === 'dfl_site',
    );

    const awaitingConfirmation = selectedDateSite.filter(
      isSiteOrderAwaitingConfirmation,
    ).length;

    const awaitingRoute = selectedDateSite.filter(
      (delivery) =>
        !delivery.completed &&
        !delivery.operational_dismissed_at &&
        !isCancelledSiteDelivery(delivery) &&
        isDeliveryFulfillment(delivery) &&
        !delivery.route_id &&
        isSiteOrderReleasedToLogistics(delivery),
    ).length;

    const routed = selectedDateSite.filter(
      (delivery) =>
        !delivery.completed &&
        !isCancelledSiteDelivery(delivery) &&
        isDeliveryFulfillment(delivery) &&
        Boolean(delivery.route_id) &&
        routeIds.has(delivery.route_id),
    ).length;

    const completed = selectedDateSite.filter(
      (delivery) => delivery.completed&&!isCancelledSiteDelivery(delivery),
    ).length;
    const active = selectedDateSite.filter(
      (delivery) => !delivery.completed && !isCancelledSiteDelivery(delivery),
    ).length;
    const cancelled = selectedDateSite.filter(isCancelledSiteDelivery).length;
    const totalValue = selectedDateSite.reduce((sum, delivery) => {
      if (isCancelledSiteDelivery(delivery)) return sum;
      const commercialTotal = delivery.site_order_commercial?.total;
      const value =
        typeof commercialTotal === 'number'
          ? commercialTotal
          : typeof delivery.customer_charge === 'number'
            ? delivery.customer_charge
            : delivery.value || 0;
      return sum + Math.max(0, value);
    }, 0);

    return {
      total: selectedDateSite.length,
      active,
      cancelled,
      awaitingConfirmation,
      awaitingRoute,
      routed,
      completed,
      totalValue,
    };
  }, [deliveries, routes, selectedDateOrders]);

  const hasAttention = stats.awaitingConfirmation > 0 || stats.awaitingRoute > 0;
  const pendingTasks = stats.awaitingConfirmation + stats.awaitingRoute;

  useEffect(() => {
    if (!expanded||!liveContext) return;
    acknowledgeSiteOrders(
      selectedDateOrders
        .filter((delivery) => delivery.source_system === 'dfl_site')
        .map((delivery) => delivery.id),
    );
  }, [selectedDateOrders, expanded,liveContext]);

  return (
    <section
      className={`dfl-v26-site overflow-hidden rounded-[20px] border transition-colors ${
        hasAttention
          ? 'border-amber-400/25 bg-amber-400/[.045]'
          : 'border-transparent bg-sky-500/[.08]'
      }`}
    >
      <button
        type="button"
        onClick={() => setExpanded((value) => !value)}
        aria-expanded={expanded}
        className="flex w-full items-center gap-3 px-3.5 py-3 text-left active:scale-[.99]"
      >
        <DeliveryOriginBadge channel="site" size="compact"/>

        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <strong className="truncate text-[13px] font-black text-zinc-100">
              Pedidos do Site
            </strong>

          </span>

          <span className="mt-0.5 block text-[10px] text-zinc-500">
            {stats.total === 0
              ? 'Nenhum pedido recebido'
              : `${stats.active} ativo${stats.active === 1 ? '' : 's'} · ${stats.completed} concluído${stats.completed === 1 ? '' : 's'} · ${stats.cancelled} cancelado${stats.cancelled === 1 ? '' : 's'}`}
          </span>

          {hasAttention && (
            <span className="mt-1 block text-[10px] font-bold text-amber-300">
              {pendingTasks} {pendingTasks === 1 ? 'ação' : 'ações'} · {[
                stats.awaitingConfirmation
                  ? `${stats.awaitingConfirmation} para confirmar`
                  : '',
                stats.awaitingRoute ? `${stats.awaitingRoute} sem rota` : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          )}
        </span>

        <span className="text-right">
          {stats.total > 0 && <span className="block text-xs font-black text-zinc-200">
            {money(stats.totalValue)}
          </span>}
          <span className="mt-0.5 block text-[8px] font-bold text-zinc-600">
            {selectedDateLabel}
          </span>
          <ChevronDown
            size={17}
            className={`ml-auto mt-1 text-zinc-600 transition-transform ${
              expanded ? 'rotate-180' : ''
            }`}
          />
        </span>
      </button>

      {/* HL66: a lista fica na divulgação do cartão; fechada, os mesmos pedidos já constam em "Pontos para conferir". */}
      {expanded&&selectedDateOrders.filter(d=>d.source_system==='dfl_site'&&!d.completed&&!isCancelledSiteDelivery(d)).length>0&&<div className="space-y-1 border-t border-zinc-800 p-2">{selectedDateOrders.filter(d=>d.source_system==='dfl_site'&&!d.completed&&!isCancelledSiteDelivery(d)).map(d=><button key={d.id} type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/entregas/details?id='+encodeURIComponent(d.id),true))} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl bg-zinc-950/50 px-3 text-left"><span className="min-w-0 truncate text-xs font-bold text-zinc-200">{d.customer_name||'Pedido do Site'}</span><span className={'shrink-0 text-[10px] font-bold '+(isSiteOrderAwaitingConfirmation(d)?'text-amber-300':'text-sky-300')}>{siteStatusLabel(d.site_order_status)} ›</span></button>)}</div>}
      {expanded && (
        <div className="border-t border-zinc-800/80 px-4 pb-4 pt-3">
          <div className="grid grid-cols-4 gap-1.5">
            <Metric
              icon={<ShieldCheck size={13} />}
              value={stats.awaitingConfirmation}
              label="Confirmar"
              attention={stats.awaitingConfirmation > 0}
            />
            <Metric
              icon={<PackageCheck size={13} />}
              value={stats.awaitingRoute}
              label="Sem rota"
              attention={stats.awaitingRoute > 0}
            />
            <Metric
              icon={<Bike size={13} />}
              value={stats.routed}
              label="Em rota"
            />
            <Metric
              icon={<CheckCircle2 size={13} />}
              value={stats.completed}
              label="Concluídos"
            />
          </div>

          <div className="mt-3 flex items-center justify-between rounded-2xl border border-zinc-800 bg-black/20 px-3 py-2.5">
            <span className="flex min-w-0 items-center gap-2 text-[10px] text-zinc-500">
              <Banknote size={14} className="shrink-0 text-emerald-400" />
              Valor dos pedidos · {selectedDateLabel}
            </span>
            <strong className="ml-2 shrink-0 text-xs font-black text-zinc-200">
              {money(stats.totalValue)}
            </strong>
          </div>

          <button
            type="button"
            onClick={async (event) => {
              event.stopPropagation();
              if (openingAdmin) return;
              setOpeningAdmin(true);
              try {
                const result = await openDflAdmin();
                if (!result.opened) {
                  toast.error(result.message || 'Não foi possível abrir o DFL Admin.');
                } else if (result.target === 'browser') {
                  toast.info('DFL Admin não instalado. Abrindo no navegador.');
                }
              } finally {
                setOpeningAdmin(false);
              }
            }}
            disabled={openingAdmin}
            className="mt-2 flex h-11 w-full items-center justify-between rounded-2xl border border-amber-400/20 bg-amber-400/[.07] px-3 text-left text-amber-300 active:scale-[.99]"
          >
            <span>
              <strong className="block text-[11px] font-black">
                {openingAdmin ? 'Abrindo DFL Admin…' : 'Abrir Admin do Site'}
              </strong>
              <small className="block text-[9px] text-zinc-600">
                Administração comercial oficial · pedidos e confirmações
              </small>
            </span>
            <ExternalLink size={15} />
          </button>

          <button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/loja/caixa-de-entrada?aba=site&historico=1',true))} aria-label="Consultar histórico dos pedidos do Site" className="mt-2 flex w-full min-h-11 items-center gap-2 rounded-xl border border-sky-500/20 bg-sky-500/[.055] p-3 text-left"><History size={19} className="shrink-0 text-sky-300"/><span className="min-w-0"><b className="block text-[11px]">Histórico do Site</b><small className="text-[10px] text-zinc-400">Pedidos anteriores</small></span></button>

          {focusPending && stats.awaitingConfirmation > 0 && (
            <p className="mt-2 rounded-xl border border-amber-400/15 bg-amber-400/[.05] px-3 py-2 text-[9px] font-bold leading-relaxed text-amber-200/80">
              Há {stats.awaitingConfirmation} pedido{stats.awaitingConfirmation === 1 ? '' : 's'} aguardando confirmação comercial. Abra o Admin do Site para confirmar; o Entregas atualiza o reflexo operacional pela integração.
            </p>
          )}
          <p className="mt-2 text-[9px] leading-relaxed text-zinc-700">
            O Entregas mostra o reflexo operacional. Confirmação, preços e
            demais regras comerciais continuam no DFL Site.
          </p>
        </div>
      )}
    </section>
  );
}

function Metric({
  icon,
  value,
  label,
  attention = false,
}: {
  icon: React.ReactNode;
  value: number;
  label: string;
  attention?: boolean;
}) {
  return (
    <div
      className={`min-w-0 rounded-xl border px-1.5 py-2 text-center ${
        attention
          ? 'border-amber-400/20 bg-amber-400/[.06]'
          : 'border-zinc-800 bg-black/20'
      }`}
    >
      <span
        className={`mx-auto flex justify-center ${
          attention ? 'text-amber-300' : 'text-zinc-600'
        }`}
      >
        {icon}
      </span>
      <strong className="mt-1 block text-sm font-black text-zinc-100">
        {value}
      </strong>
      <span className="block truncate text-[8px] font-bold uppercase tracking-tight text-zinc-600">
        {label}
      </span>
    </div>
  );
}
