// app/entregas/page.tsx
'use client';
import {OperationEmptyState} from '@/components/operation/OperationEmptyState';
import {useFilterDraft} from '@/hooks/useFilterDraft';
import {FilterSheet,FilterTrigger} from '@/components/ui/FilterSheet';
import {CreateAction} from '@/components/layout/CreateAction';
import {GlobalSearchTrigger} from '@/components/layout/GlobalSearchTrigger';
import {DeliveryOriginBadge} from '@/components/deliveries/DeliveryOriginBadge';
import {deliveryChannel} from '@/lib/delivery-presentation';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { datedOperationKey, datedOperationHref } from '@/lib/operation/dated-operation-navigation';
import {
  AlertTriangle,
  Bike,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Filter,
  MapPin,
  Package,
  Search,
  ShoppingBag,
  Smartphone,
  Store,
  UserRound,
  X,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { deliveryCustomerCharge, deliveryPaymentStateLabel, deriveDeliveryPaymentState, deliveryIfoodSubsidy } from '@/lib/delivery-finance';
import { fulfillmentLabel, fulfillmentOperationalLabel, getFulfillmentMode, isDeliveryFulfillment } from '@/lib/delivery-mode';
import {
  dateKey,
  deliveryDate,
  operationalDateFromKey,
  operationalDayLabel,
  shiftOperationalDateKey,
} from '@/lib/operational-time';
import type { FulfillmentMode } from '@/types';
import { deliveryBelongsToCustomer, getCustomerStats } from '@/lib/customer-analytics';
import { operationalBackTarget, withOperationalReturnTo } from '@/lib/native/navigation';
import { OPERATION_BATCH, OPERATION_FIRST_BATCH, nextProgressiveCount, progressiveCount } from '@/lib/operation/progressiveWindow';

type StatusFilter = 'todas' | 'pendentes' | 'concluidas' | 'incompletas' | 'canceladas';
type OriginFilter = 'todas' | 'ifood' | 'food99' | 'keeta' | 'loja' | 'site';
type FulfillmentFilter = 'todas' | FulfillmentMode;

const normalize = (value: unknown) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const fulfillmentMeta = (mode: FulfillmentMode) => {
  if (mode === 'external_delivery') {
    return {
      Icon: ShoppingBag,
      badge: 'border-amber-400/25 bg-amber-400/10 text-amber-300',
      compact: 'Plataforma',
    };
  }
  if (mode === 'pickup') {
    return {
      Icon: ShoppingBag,
      badge: 'border-violet-500/25 bg-violet-500/10 text-violet-400',
      compact: 'Retirada',
    };
  }

  if (mode === 'counter') {
    return {
      Icon: Store,
      badge: 'border-amber-500/25 bg-amber-500/10 text-amber-400',
      compact: 'Balcão',
    };
  }

  return {
    Icon: Bike,
    badge: 'border-sky-500/25 bg-sky-500/10 text-sky-400',
    compact: 'Entrega',
  };
};

export default function DeliveriesPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialDate = searchParams.get('date');
  const customerFilterId = searchParams.get('customer') || '';
  const allDatesForCustomer = Boolean(customerFilterId && searchParams.get('allDates') === '1');
  const globalSelectedDate = useAppStore((state) => state.selectedDate);
  const setGlobalSelectedDate = useAppStore((state) => state.setSelectedDate);
  const today = dateKey(new Date());
  const initialDateKey = datedOperationKey(initialDate, dateKey(globalSelectedDate));
  const deliveries = useAppStore((state) => state.deliveries);
  const routes = useAppStore((state) => state.routes);
  const customers = useAppStore((state) => state.customers);
  const selectedCustomer = useMemo(() => customers.find((customer) => customer.id === customerFilterId) || null, [customers, customerFilterId]);

  const selectedDate = datedOperationKey(initialDate, dateKey(globalSelectedDate));

  useEffect(() => {
    if (
      initialDate &&
      datedOperationKey(initialDate, '') === initialDate &&
      dateKey(useAppStore.getState().selectedDate) !== initialDate
    ) {
      setGlobalSelectedDate(
        operationalDateFromKey(initialDate),
      );
    }
  }, [initialDate, setGlobalSelectedDate]);
  const setSelectedDate = (key: string | ((value: string) => string)) => {
    const next =
      typeof key === 'function'
        ? key(selectedDate)
        : key;

    setGlobalSelectedDate(operationalDateFromKey(next));
    router.replace(datedOperationHref('/entregas', searchParams.toString(), next), { scroll: false });
  };
  const [calendarMonth, setCalendarMonth] = useState(() => operationalDateFromKey(initialDateKey));
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [query, setQuery] = useState(() => searchParams.get('q')?.slice(0, 110) || '');
  const [status, setStatus] = useState<StatusFilter>(() => { const initial = searchParams.get('status'); return initial === 'pendentes' || initial === 'incompletas' ? initial : 'todas'; });
  const paymentPending = searchParams.get('payment') === 'pending';
  const [origin, setOrigin] = useState<OriginFilter>('todas');
  const [fulfillment, setFulfillment] = useState<FulfillmentFilter>('todas');
  const filterDraft=useFilterDraft({status,origin,fulfillment});
  const advancedFiltersOpen=filterDraft.open;
  const [visibleLimit, setVisibleLimit] = useState(OPERATION_FIRST_BATCH);
  useEffect(() => { setVisibleLimit(OPERATION_FIRST_BATCH); }, [selectedDate, status, origin, fulfillment, query]);

  const metricScope = searchParams.get('customerMetrics') === '1';
  const metricIds = useMemo(() => metricScope && selectedCustomer ? new Set(getCustomerStats(selectedCustomer, deliveries).deliveries.map(item => item.id)) : null, [metricScope, selectedCustomer, deliveries]);
  const dayDeliveries = useMemo(
    () =>
      deliveries.filter((delivery) => {
        if (customerFilterId && (!selectedCustomer || !deliveryBelongsToCustomer(delivery, selectedCustomer))) return false;
        if (metricIds && !metricIds.has(delivery.id)) return false;
        if (allDatesForCustomer) return true;
        const value = deliveryDate(delivery);
        return value ? dateKey(value) === selectedDate : false;
      }),
    [deliveries, selectedDate, customerFilterId, selectedCustomer, allDatesForCustomer, metricIds],
  );

  // A lista diária pode conter centenas de pedidos. Resolver cliente e rota
  // apenas uma vez por atualização do snapshot evita buscas N×M na renderização.
  const routeById = useMemo(() => new Map(routes.map((route) => [route.id, route])), [routes]);
  const customerById = useMemo(() => new Map(customers.map((customer) => [customer.id, customer])), [customers]);
  const normalizedQuery = useMemo(() => normalize(query.trim()), [query]);

  const selectRows = useCallback(
    ({status,origin,fulfillment}:{status:StatusFilter;origin:OriginFilter;fulfillment:FulfillmentFilter}) =>
      dayDeliveries
        // Filtrar critérios baratos antes de criar texto de busca, resolver cliente e rota.
        // Os casos "incompletas" ainda usam a validação completa abaixo.
        .filter((delivery) => {
          if (paymentPending && (isCancelledSiteDelivery(delivery) || deriveDeliveryPaymentState(delivery) === 'paid')) return false;
          if (origin !== 'todas' && deliveryChannel(delivery) !== (origin==='loja'?'store':origin)) return false;
          if (fulfillment !== 'todas' && getFulfillmentMode(delivery) !== fulfillment) return false;
          if (status === 'concluidas') return delivery.completed === true;
          if (status === 'pendentes') return !delivery.completed && !isCancelledSiteDelivery(delivery);
          if (status === 'canceladas') return isCancelledSiteDelivery(delivery);
          return true;
        })
        .map((delivery) => {
          const route = routeById.get(delivery.route_id || '');
          const customer = customerById.get(delivery.customer_id || '');
          const mode = getFulfillmentMode(delivery);
          const logistics = isDeliveryFulfillment(delivery);

          const incomplete =
            !isCancelledSiteDelivery(delivery) && (
              (logistics && (!delivery.route_id || !route || !delivery.address_string)) ||
              (delivery.origin === 'ifood' && !delivery.order_id)
            );

          const haystack = normalizedQuery ? normalize(
            [
              customer?.name,
              delivery.customer_name,
              customer?.phone,
              delivery.phone,
              delivery.address_string,
              delivery.order_id,
              delivery.ifood_id,
              delivery.confirmation_code,
              route?.name,
              route?.motoboy_name,
              fulfillmentLabel(delivery),
            ].join(' '),
          ) : '';

          return { delivery, route, customer, incomplete, haystack, mode, logistics, sortAt: new Date(deliveryDate(delivery)).getTime() };
        })
        // Origem, modalidade e estado já foram resolvidos antes do map.
        // Aqui resta somente o critério que depende dos dados enriquecidos.
        .filter(({ incomplete, haystack }) =>
          (status !== 'incompletas' || incomplete) &&
          (!normalizedQuery || haystack.includes(normalizedQuery)),
        ),
    [customerById, dayDeliveries, normalizedQuery, paymentPending, routeById],
  );
  const rows = useMemo(() => selectRows({status,origin,fulfillment}).sort((a,b) => allDatesForCustomer ? b.sortAt - a.sortAt : a.sortAt - b.sortAt), [selectRows,status,origin,fulfillment,allDatesForCustomer]);
  const draftPreview=useMemo(()=>!filterDraft.open?null:filterDraft.dirty?selectRows(filterDraft.value).length:rows.length,[filterDraft.open,filterDraft.dirty,filterDraft.value,selectRows,rows.length]);

  const renderedRows = useMemo(() => rows.slice(0, progressiveCount(rows.length, visibleLimit)), [rows, visibleLimit]);

  const totals = useMemo(() => {
    // Uma passagem por entrega; não recalcular classificação quatro vezes a cada atualização.
    const result = {all: dayDeliveries.length, pending: 0, completed: 0, attention: 0, cancelled: 0};
    for (const delivery of dayDeliveries) {
      const cancelled = isCancelledSiteDelivery(delivery);
      if (cancelled) result.cancelled++;
      if (delivery.completed) result.completed++;
      if (!delivery.completed && !cancelled) result.pending++;
      if (cancelled) continue;
      const route = routeById.get(delivery.route_id || '');
      if ((isDeliveryFulfillment(delivery) && (!delivery.route_id || !route || !delivery.address_string)) ||
          (delivery.origin === 'ifood' && !delivery.order_id)) result.attention++;
    }
    return result;
  }, [dayDeliveries, routeById]);

  const calendarDays = useMemo(() => {
    const first = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
    const start = new Date(first.getFullYear(), first.getMonth(), 1 - first.getDay());

    return Array.from({ length: 42 }, (_, index) => {
      const day = new Date(start);
      day.setDate(start.getDate() + index);
      return day;
    });
  }, [calendarMonth]);

  const datesWithDeliveries = useMemo(
    () => new Set(deliveries.map(deliveryDate).filter(Boolean).map(dateKey)),
    [deliveries],
  );

  const selectDate = (key: string) => {
    setSelectedDate(key);
    setStatus('todas');
    setCalendarOpen(false);
  };

  return (
    <div className="dfl-page">
      {customerFilterId && <section className="mb-2 flex items-center justify-between gap-3 rounded-2xl border border-indigo-500/25 bg-indigo-500/[.06] px-3 py-2.5"><div className="min-w-0"><p className="text-[10px] font-black uppercase tracking-wider text-indigo-300">Histórico por cliente</p><p className="truncate text-sm font-bold text-zinc-100">{selectedCustomer?.name || 'Cliente não encontrado'} · {allDatesForCustomer ? 'Todo o período' : 'Data selecionada'}</p></div><button type="button" onClick={() => router.replace('/entregas')} className="min-h-10 shrink-0 rounded-xl border border-zinc-700 px-3 text-[10px] font-black text-zinc-300">Limpar filtro</button></section>}
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <button
            onClick={() => router.replace(operationalBackTarget('/entregas', searchParams.toString()) || '/loja')}
            aria-label="Voltar para Minha Loja"
            className="dfl-icon-button"
          >
            <ChevronLeft size={20} />
          </button>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-500">
              Operação diária
            </p>
            <h1 className="font-heading text-2xl font-bold text-zinc-50">Pedidos</h1>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5"><GlobalSearchTrigger/><CreateAction label="Novo pedido" href="/entregas/nova" tone="amber" kind="order"/></div>
      </header>

      {!allDatesForCustomer && (
      <div className="flex items-center gap-1.5 rounded-[18px] border border-zinc-800 bg-zinc-900/40 p-1.5">
        <button
          onClick={() => setSelectedDate((value) => shiftOperationalDateKey(value, -1))}
          className="flex h-11 w-11 items-center justify-center rounded-2xl text-zinc-500 active:bg-zinc-800"
        >
          <ChevronLeft size={21} />
        </button>

        <button
          onClick={() => {
            setCalendarMonth(operationalDateFromKey(selectedDate));
            setCalendarOpen(true);
          }}
          className="flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl bg-zinc-800/75 px-3"
        >
          <CalendarDays size={17} className="text-amber-400" />
          <span className="truncate text-sm font-black first-letter:uppercase text-zinc-100">
            {operationalDayLabel(selectedDate)}
          </span>
        </button>

        <button
          onClick={() => setSelectedDate((value) => shiftOperationalDateKey(value, 1))}
          className="flex h-11 w-11 items-center justify-center rounded-2xl text-zinc-500 active:bg-zinc-800"
        >
          <ChevronRight size={21} />
        </button>
      </div>
      )}

      <section className="rounded-[18px] border border-zinc-800 bg-zinc-900/35 px-3 py-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-4">
            <div>
              <p className="text-lg font-black text-zinc-100">{totals.all}</p>
              <p className="text-[8px] font-bold uppercase tracking-wide text-zinc-600">Pedidos</p>
            </div>
            <div>
              <p className="text-lg font-black text-amber-400">{totals.pending}</p>
              <p className="text-[8px] font-bold uppercase tracking-wide text-zinc-600">Pendentes</p>
            </div>
            <div>
              <p className="text-lg font-black text-emerald-400">{totals.completed}</p>
              <p className="text-[8px] font-bold uppercase tracking-wide text-zinc-600">Concluídos</p>
            </div>
          </div>

          {totals.attention > 0 && (
            <button
              type="button"
              onClick={() => setStatus('incompletas')}
              className="shrink-0 rounded-xl bg-amber-500/10 px-2.5 py-2 text-[9px] font-black text-amber-300"
            >
              {totals.attention} atenção
            </button>
          )}
        </div>

        <div className="mt-2 h-1 overflow-hidden rounded-full bg-zinc-800">
          <div
            className="h-full rounded-full bg-emerald-500"
            style={{
              width: `${totals.all ? Math.round((totals.completed / totals.all) * 100) : 0}%`,
            }}
          />
        </div>
      </section>

      <div className="relative">
        <Search
          size={17}
          className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500"
        />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={paymentPending ? "Somente pagamentos a conferir" : "Buscar neste dia"}
          className="dfl-search pl-11 pr-4 focus:border-amber-500/50"
        />
      </div>

      <section className="space-y-2">
        <div className="dfl-filter-row">
          {(
            [
              ['todas', 'Todos'],
              ['pendentes', 'Pendentes'],
              ['concluidas', 'Concluídos'],
              ['canceladas', `Cancelados (${totals.cancelled})`],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              onClick={() => setStatus(value)}
              className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold ${
                status === value
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'border border-zinc-800 bg-zinc-900/40 text-zinc-500'
              }`}
            >
              {label}
            </button>
          ))}

          <button
            type="button"
            onClick={() =>
              advancedFiltersOpen?filterDraft.cancel():filterDraft.begin()
            }
            className={`shrink-0 rounded-xl border px-3.5 py-2 text-xs font-bold ${
              advancedFiltersOpen ||
              fulfillment !== 'todas' ||
              origin !== 'todas' ||
              status === 'incompletas'
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                : 'border-zinc-800 bg-zinc-900/40 text-zinc-500'
            }`}
          >
            <Filter size={12} className="mr-1 inline" />
            Filtros
            {(fulfillment !== 'todas' ||
              origin !== 'todas' ||
              status === 'incompletas') &&
              ' •'}
          </button>
        </div>

        {advancedFiltersOpen && (
          <FilterSheet title="Filtrar pedidos" onClose={filterDraft.cancel} preview={draftPreview===null?null:draftPreview+' pedido(s)'}>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() =>
                  filterDraft.patch(current=>({status:current.status==='incompletas'?'todas':'incompletas'}))
                }
                className={`rounded-xl border px-2 py-2 text-[10px] font-bold ${
                  filterDraft.value.status === 'incompletas'
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                    : 'border-zinc-800 text-zinc-600'
                }`}
              >
                Com atenção
              </button>

              <button
                onClick={() => {
                  filterDraft.patch({status:'todas',fulfillment:'todas',origin:'todas'});
                }}
                className="rounded-xl border border-zinc-800 px-2 py-2 text-[10px] font-bold text-zinc-500"
              >
                Limpar
              </button>
            </div>

            <p className="mb-2 mt-3 text-[8px] font-black uppercase tracking-wider text-zinc-600">
              Modalidade
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['todas', 'Todos'],
                  ['delivery', 'Entrega DFL'],
                  ['external_delivery','Parceira'],
                  ['pickup', 'Retirada'],
                  ['counter', 'Balcão'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  onClick={() =>
                    filterDraft.patch({fulfillment:value})
                  }
                  className={`rounded-lg border px-1 py-2 text-[9px] font-bold ${
                    filterDraft.value.fulfillment === value
                      ? 'border-sky-500/40 bg-sky-500/10 text-sky-400'
                      : 'border-zinc-800 text-zinc-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <p className="mb-2 mt-3 text-[8px] font-black uppercase tracking-wider text-zinc-600">
              Origem
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(
                ['todas', 'ifood', 'food99', 'keeta', 'loja', 'site'] as OriginFilter[]
              ).map((value) => (
                <button
                  key={value}
                  onClick={() =>
                    filterDraft.patch({origin:value})
                  }
                  className={`rounded-lg border py-2 text-[9px] font-bold ${
                    filterDraft.value.origin === value
                      ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                      : 'border-zinc-800 text-zinc-600'
                  }`}
                >
                  {value === 'todas'
                    ? 'Todas'
                    : value === 'ifood'
                      ? 'iFood'
                      : value === 'food99'
                        ? '99Food'
                      : value === 'keeta'
                        ? 'Keeta'
                      : value==='site'?'SITE':'LOJA'}
                </button>
              ))}
            </div>
            <button type="button" onClick={()=>filterDraft.apply(next=>{setStatus(next.status);setFulfillment(next.fulfillment);setOrigin(next.origin);})} className="min-h-12 w-full rounded-xl bg-amber-400 text-xs font-black text-zinc-950">Aplicar filtros</button>
          </FilterSheet>
        )}
      </section>

      <div className="flex flex-col gap-3">
        {renderedRows.map(({ delivery, route, customer, incomplete, mode, logistics }) => {
          const meta = fulfillmentMeta(mode);
          const ModeIcon = meta.Icon;
          const operationalCharge = isCancelledSiteDelivery(delivery) ? 0 : deliveryCustomerCharge(delivery);
          const paymentState = deriveDeliveryPaymentState(delivery);

          return (
            <Link
              key={delivery.id}
              href={withOperationalReturnTo(`/entregas/details?id=${encodeURIComponent(delivery.id)}&date=${encodeURIComponent(selectedDate)}`, `/entregas?${searchParams.toString()}`)}
              className={`w-full rounded-[18px] border px-3 py-2.5 text-left transition-colors hover:border-zinc-700 active:bg-zinc-800/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400 ${
                isCancelledSiteDelivery(delivery)
                  ? 'border-zinc-700/50 bg-zinc-900/25 opacity-70'
                  : incomplete
                  ? 'border-amber-500/30 bg-amber-500/[.045]'
                  : delivery.completed
                    ? 'border-emerald-500/15 bg-emerald-500/[.025]'
                    : 'border-zinc-800 bg-zinc-900/45'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <DeliveryOriginBadge channel={deliveryChannel(delivery)} square/>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-bold text-zinc-100">
                      {customer?.name || delivery.customer_name || 'Cliente não informado'}
                    </p>
                    {delivery.order_id && (
                      <span className="shrink-0 rounded-md bg-zinc-800 px-1.5 py-0.5 font-mono text-[9px] font-black text-zinc-500">
                        #{delivery.order_id}
                      </span>
                    )}
                    {incomplete && (
                      <AlertTriangle size={14} className="shrink-0 text-amber-400" />
                    )}
                  </div>

                  {logistics ? (
                    <p className="mt-1 truncate text-xs text-zinc-500">
                      <MapPin size={11} className="mr-1 inline" />
                      {delivery.address_string || 'Endereço ausente'}
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-zinc-500">
                      {mode === 'pickup'
                        ? 'Cliente retira o pedido na loja'
                        : fulfillmentOperationalLabel(delivery)}
                    </p>
                  )}

                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold ${meta.badge}`}
                    >
                      <ModeIcon size={10} />
                      {meta.compact}
                    </span>

                    {logistics && (
                      <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[10px] font-bold text-zinc-400">
                        {route?.name || 'Sem rota'}
                      </span>
                    )}

                    {logistics && route?.motoboy_name && (
                      <span className="rounded-md bg-sky-500/10 px-2 py-0.5 text-[10px] text-sky-400">
                        <UserRound size={10} className="mr-1 inline" />
                        {route.motoboy_name}
                      </span>
                    )}

                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                        isCancelledSiteDelivery(delivery)
                          ? 'bg-zinc-800 text-zinc-400'
                          : delivery.completed
                            ? 'bg-emerald-500/10 text-emerald-400'
                            : 'bg-amber-500/10 text-amber-400'
                      }`}
                    >
                      {isCancelledSiteDelivery(delivery) ? 'Cancelado' : delivery.completed ? 'Concluído' : 'Pendente'}
                    </span>
                    {!isCancelledSiteDelivery(delivery) && (
                      <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                        paymentState === 'paid'
                          ? 'bg-emerald-500/10 text-emerald-400'
                          : 'bg-amber-500/10 text-amber-300'
                      }`}>
                        {deliveryPaymentStateLabel(delivery)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <p className={`text-sm font-black ${isCancelledSiteDelivery(delivery) ? 'text-zinc-600' : paymentState === 'paid' ? 'text-emerald-400' : 'text-amber-300'}`}>
                    {isCancelledSiteDelivery(delivery)
                      ? 'Cancelado'
                      : `R$ ${operationalCharge.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}
                  </p>
                  {!isCancelledSiteDelivery(delivery) && <p className={`mt-0.5 text-[9px] font-bold ${paymentState === 'paid' ? 'text-emerald-500/80' : 'text-amber-400/80'}`}>
                    {paymentState === 'paid' ? 'Recebido' : 'A receber'}
                  </p>}
                  <ChevronRight size={16} className="ml-auto mt-3 text-zinc-600" />
                </div>
              </div>
            </Link>
          );
        })}

        {rows.length > renderedRows.length && (
          <button type="button" onClick={() => setVisibleLimit(current => nextProgressiveCount(rows.length, current))} className="flex min-h-12 w-full items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-xs font-black text-zinc-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400">
            Mostrar mais {Math.min(OPERATION_BATCH, rows.length - renderedRows.length)} pedidos · {renderedRows.length} de {rows.length}
          </button>
        )}
        {rows.length === 0 && (
          <OperationEmptyState sourceCount={deliveries.length}><div className="dfl-empty">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-900 text-zinc-700">
              <Package size={22} />
            </div>
            <p className="mt-4 text-sm font-black text-zinc-300">
              Nenhum pedido encontrado
            </p>
            <p className="mx-auto mt-1 max-w-[260px] text-[11px] leading-relaxed text-zinc-600">
              {allDatesForCustomer ? 'Não há pedidos desse cliente que correspondam aos filtros.' : 'Não há pedidos que correspondam à data e aos filtros atuais.'}
            </p>
            <div className="mt-4 flex items-center justify-center gap-2">
              {(status !== 'todas' || fulfillment !== 'todas' || origin !== 'todas' || query.trim()) && (
                <button
                  onClick={() => {
                    setStatus('todas');
                    setFulfillment('todas');
                    setOrigin('todas');
                    setQuery('');
                  }}
                  className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-[10px] font-black text-zinc-400"
                >
                  Limpar filtros
                </button>
              )}
              {selectedDate !== today && (
                <button
                  onClick={() => selectDate(today)}
                  className="rounded-xl bg-amber-500/10 px-3 py-2 text-[10px] font-black text-amber-400"
                >
                  Ir para hoje
                </button>
              )}
            </div>
          </div></OperationEmptyState>
        )}
      </div>

      {calendarOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/75 p-3 backdrop-blur-sm sm:items-center sm:justify-center"
          onClick={() => setCalendarOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-[30px] border border-zinc-800 bg-zinc-950 p-5 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between">
              <CalendarButton
                onClick={() =>
                  setCalendarMonth(
                    (value) => new Date(value.getFullYear(), value.getMonth() - 1, 1),
                  )
                }
                icon={ChevronLeft}
              />
              <div className="text-center">
                <p className="font-heading text-base font-black first-letter:uppercase text-zinc-100">
                  {calendarMonth.toLocaleDateString('pt-BR', {
                    month: 'long',
                    year: 'numeric',
                  })}
                </p>
                <button
                  onClick={() => selectDate(today)}
                  className="text-[10px] font-bold uppercase tracking-wider text-amber-400"
                >
                  Ir para hoje
                </button>
              </div>
              <CalendarButton
                onClick={() =>
                  setCalendarMonth(
                    (value) => new Date(value.getFullYear(), value.getMonth() + 1, 1),
                  )
                }
                icon={ChevronRight}
              />
            </div>

            <div className="grid grid-cols-7 text-center text-[10px] font-bold text-zinc-600">
              {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((label, index) => (
                <span key={`${label}-${index}`} className="pb-2">
                  {label}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {calendarDays.map((day) => {
                const key = dateKey(day);
                const active = key === selectedDate;
                const current = day.getMonth() === calendarMonth.getMonth();

                return (
                  <button
                    key={key}
                    onClick={() => selectDate(key)}
                    className={`relative flex aspect-square items-center justify-center rounded-xl text-xs font-bold ${
                      active
                        ? 'bg-amber-500 text-zinc-950'
                        : key === today
                          ? 'bg-amber-500/10 text-amber-400'
                          : current
                            ? 'text-zinc-300'
                            : 'text-zinc-700'
                    }`}
                  >
                    {day.getDate()}
                    {datesWithDeliveries.has(key) && (
                      <span
                        className={`absolute bottom-1 h-1 w-1 rounded-full ${
                          active ? 'bg-zinc-950' : 'bg-amber-400'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <button
              onClick={() => setCalendarOpen(false)}
              className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 text-xs font-bold text-zinc-400"
            >
              <X size={15} />
              Fechar calendário
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
  color,
}: {
  icon: typeof Package;
  label: string;
  value: number;
  color: string;
}) {
  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/45 p-3">
      <Icon size={15} className={color} />
      <p className="mt-2 text-xl font-black">{value}</p>
      <p className="truncate text-[10px] text-zinc-500">{label}</p>
    </div>
  );
}

function CalendarButton({
  onClick,
  icon: Icon,
}: {
  onClick: () => void;
  icon: typeof ChevronLeft;
}) {
  return (
    <button
      onClick={onClick}
      className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-900 text-zinc-400"
    >
      <Icon size={19} />
    </button>
  );
}
