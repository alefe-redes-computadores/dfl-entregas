// app/entregas/page.tsx
'use client';
import { isOpenOrder } from '@/lib/operation/active-orders';
import { unroutedMinutes, waitingLabel } from '@/lib/operation/ligeiro-signals';
import {OperationEmptyState} from '@/components/operation/OperationEmptyState';
import {useFilterDraft} from '@/hooks/useFilterDraft';
import {FilterSheet,FilterTrigger} from '@/components/ui/FilterSheet';
import {CreateAction} from '@/components/layout/CreateAction';
import {PageHeader} from '@/components/layout/PageHeader';
import {SearchEverywhere} from '@/components/layout/SearchEverywhere';
import {DeliveryOriginBadge} from '@/components/deliveries/DeliveryOriginBadge';
import {deliveryChannel,deliveryCommercialNumber,siteStatusLabel} from '@/lib/delivery-presentation';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { datedOperationKey, datedOperationHref, validDatedOperationKey } from '@/lib/operation/dated-operation-navigation';
import {
  AlertTriangle,
  Bike,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  MapPin,
  Package,
  Search,
  ShoppingBag,
  Smartphone,
  Store,
  X,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { BatchRouteBar } from '@/components/deliveries/BatchRouteBar';
import { batchRoutable } from '@/lib/operation/batch-route';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { deliveryCustomerCharge, deliveryPaymentStateLabel, deriveDeliveryPaymentState, deliveryIfoodSubsidy, hasDirectPaymentPending } from '@/lib/delivery-finance';
import { fulfillmentLabel, fulfillmentOperationalLabel, getFulfillmentMode, isDeliveryFulfillment } from '@/lib/delivery-mode';
import {
  dateKey,
  deliveryDate,
  operationalDateFromKey,
  operationalDayLabel,
  shiftOperationalDateKey,
} from '@/lib/operational-time';
import type { FulfillmentMode } from '@/types';
import { operationalRouteIndex, orderOperationalDate, orderMatchesDriver, contextualCommercialOrigin, CONTEXT_ORIGINS, CONTEXT_ORIGIN_LABEL, type ContextOrigin } from '@/lib/operation/contextual-orders';
import { PremiumDateField } from '@/components/ui/PremiumTemporalFields';
import { deliveryBelongsToCustomer, getCustomerStats } from '@/lib/customer-analytics';
import { operationalBackTarget, withOperationalReturnTo, rememberOperationalDeparture, consumeOperationalSearch } from '@/lib/native/navigation';
import { OPERATION_BATCH, OPERATION_FIRST_BATCH, nextProgressiveCount, progressiveCount } from '@/lib/operation/progressiveWindow';

type StatusFilter = 'todas' | 'validas' | 'pendentes' | 'concluidas' | 'incompletas' | 'canceladas';
type OriginFilter = 'todas' | ContextOrigin;
type FulfillmentFilter = 'todas' | FulfillmentMode;
const STATUS_FILTERS:StatusFilter[]=['todas','validas','pendentes','concluidas','incompletas','canceladas'];
const ORIGIN_FILTERS:OriginFilter[]=['todas',...CONTEXT_ORIGINS];
const MODE_FILTERS:FulfillmentFilter[]=['todas','delivery','external_delivery','pickup','counter'];
function filterValue<T extends string>(values:readonly T[],value:string|null):T{return values.find(v=>v===value)??values[0];}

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
  const privacyMode = useAppStore((state) => state.isPrivacyMode);
  const customers = useAppStore((state) => state.customers);
  const motoboys=useAppStore(state=>state.motoboys);
  const driverId=searchParams.get('motoboy')||'';
  const driverName=motoboys.find(m=>m.id===driverId)?.name;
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
  const contextOwner=useAppStore(s=>s.user?.uid);
  useEffect(()=>{if(!contextOwner)return;const restored=consumeOperationalSearch(window.location.pathname+window.location.search,contextOwner);if(restored!==null)setQuery(restored);},[contextOwner]);
  const status=filterValue(STATUS_FILTERS,searchParams.get('status'));
  const paymentPending=searchParams.get('payment')==='pending';
  const origin=filterValue(ORIGIN_FILTERS,searchParams.get('origin'));
  const fulfillment=filterValue(MODE_FILTERS,searchParams.get('fulfillment'));
  const commitFilters=(next:{status:StatusFilter;origin:OriginFilter;fulfillment:FulfillmentFilter;date:string})=>{
    if(!validDatedOperationKey(next.date))return;
    const params=new URLSearchParams(searchParams.toString());
    for(const [k,v] of Object.entries(next)){if(v==='todas')params.delete(k);else params.set(k,v);}
    if(query.trim())params.set('q',query.trim());else params.delete('q');
    setGlobalSelectedDate(operationalDateFromKey(next.date));
    router.replace('/entregas?'+params.toString(),{scroll:false});
  };
  const setStatus=(next:StatusFilter)=>commitFilters({status:next,origin,fulfillment,date:selectedDate});
  const filterDraft=useFilterDraft({status,origin,fulfillment,date:selectedDate});
  const advancedFiltersOpen=filterDraft.open;
  const [visibleLimit, setVisibleLimit] = useState(OPERATION_FIRST_BATCH);
  useEffect(() => { setVisibleLimit(OPERATION_FIRST_BATCH); }, [selectedDate, status, origin, fulfillment, query]);

  const metricScope = searchParams.get('customerMetrics') === '1';
  const metricIds = useMemo(() => metricScope && selectedCustomer ? new Set(getCustomerStats(selectedCustomer, deliveries,customers).deliveries.map(item => item.id)) : null, [metricScope, selectedCustomer, deliveries,customers]);
  const routeById=useMemo(()=>operationalRouteIndex(routes),[routes]);
  const scopedDeliveries=useMemo(()=>{
    const seen=new Set<string>();
    return deliveries.filter(delivery=>{
      if(!delivery.id||seen.has(delivery.id))return false;
      if(customerFilterId&&(!selectedCustomer||!deliveryBelongsToCustomer(delivery,selectedCustomer,customers)))return false;
      if(metricIds&&!metricIds.has(delivery.id))return false;
      if(!orderMatchesDriver(delivery,routeById,driverId))return false;
      seen.add(delivery.id);return true;
    });
  },[deliveries,customerFilterId,selectedCustomer,metricIds,routeById,driverId,customers]);
  const dayDeliveries=useMemo(()=>scopedDeliveries.filter(d=>allDatesForCustomer||orderOperationalDate(d,routeById)===selectedDate),[scopedDeliveries,allDatesForCustomer,routeById,selectedDate]);

  const customerById = useMemo(() => new Map(customers.map((customer) => [customer.id, customer])), [customers]);
  const normalizedQuery = useMemo(() => normalize(query.trim()), [query]);

  const selectRows = useCallback(
    ({status,origin,fulfillment,date}:{status:StatusFilter;origin:OriginFilter;fulfillment:FulfillmentFilter;date:string}) =>
      (date===selectedDate?dayDeliveries:scopedDeliveries.filter(d=>allDatesForCustomer||orderOperationalDate(d,routeById)===date))
        // Filtrar critérios baratos antes de criar texto de busca, resolver cliente e rota.
        // Os casos "incompletas" ainda usam a validação completa abaixo.
        .filter((delivery) => {
          if (paymentPending && (isCancelledSiteDelivery(delivery) || !hasDirectPaymentPending(delivery))) return false;
          if (origin !== 'todas' && contextualCommercialOrigin(delivery) !== origin) return false;
          if (fulfillment !== 'todas' && getFulfillmentMode(delivery) !== fulfillment) return false;
          if (status === 'validas') return !isCancelledSiteDelivery(delivery);
          if (status === 'concluidas') return delivery.completed === true && !isCancelledSiteDelivery(delivery);
          if (status === 'pendentes') return isOpenOrder(delivery);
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
    [customerById, dayDeliveries, normalizedQuery, paymentPending, routeById, scopedDeliveries, allDatesForCustomer, selectedDate],
  );
  const rows = useMemo(() => selectRows({status,origin,fulfillment,date:selectedDate}).sort((a,b) => allDatesForCustomer ? b.sortAt - a.sortAt : a.sortAt - b.sortAt), [selectRows,status,origin,fulfillment,allDatesForCustomer,selectedDate]);
  const draftPreview=useMemo(()=>!filterDraft.open?null:filterDraft.dirty?selectRows(filterDraft.value).length:rows.length,[filterDraft.open,filterDraft.dirty,filterDraft.value,selectRows,rows.length]);

  // O lote segue a lista filtrada que o operador está vendo.
  const batchRows = useMemo(() => allDatesForCustomer ? [] : rows.map(row => row.delivery).filter(d => batchRoutable(d, selectedDate, routeById)), [rows, selectedDate, routeById, allDatesForCustomer]);

  const renderedRows = useMemo(() => rows.slice(0, progressiveCount(rows.length, visibleLimit)), [rows, visibleLimit]);

  const filteredTotals=useMemo(()=>({all:rows.length,pending:rows.filter(({delivery:d})=>isOpenOrder(d)).length,completed:rows.filter(({delivery:d})=>d.completed&&!isCancelledSiteDelivery(d)).length}),[rows]);
  const totals = useMemo(() => {
    // Uma passagem por entrega; não recalcular classificação quatro vezes a cada atualização.
    const result = {all: dayDeliveries.length, pending: 0, completed: 0, attention: 0, cancelled: 0};
    for (const delivery of dayDeliveries) {
      const cancelled = isCancelledSiteDelivery(delivery);
      if (cancelled) result.cancelled++;
      if (delivery.completed && !cancelled) result.completed++;
      if (isOpenOrder(delivery)) result.pending++;
      if (cancelled || delivery.operational_dismissed_at) continue;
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
    () => new Set(scopedDeliveries.map(d=>orderOperationalDate(d,routeById)).filter(Boolean)),
    [scopedDeliveries,routeById],
  );

  const selectDate = (key: string) => {
    setSelectedDate(key);
    setCalendarOpen(false);
  };

  return (
    <div className="dfl-page">
      {customerFilterId && <section className="mb-2 flex items-center justify-between gap-3 rounded-2xl border border-indigo-500/25 bg-indigo-500/[.06] px-3 py-2.5"><div className="min-w-0"><p className="text-[11px] font-black text-indigo-300">Histórico por cliente</p><p className="truncate text-sm font-bold text-zinc-100">{selectedCustomer?.name || 'Cliente não encontrado'} · {allDatesForCustomer ? 'Todo o período' : 'Data selecionada'}</p></div><button type="button" onClick={() => router.replace('/entregas')} className="min-h-10 shrink-0 rounded-xl border border-zinc-700 px-3 text-[11px] font-black text-zinc-300">Limpar filtro</button></section>}
      <PageHeader globalSearch={false} title="Pedidos" eyebrow="Operação diária" tone="amber" to="/loja" backLabel="Voltar para Minha Loja" action={<CreateAction label="Novo pedido" href="/entregas/nova" tone="amber" kind="order"/>}/>

      {driverId&&<section className="flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3"><Bike size={16}/><span className="flex-1 text-xs font-bold">{driverName||'Motoboy não localizado'}</span><button type="button" onClick={()=>{const params=new URLSearchParams(searchParams.toString());params.delete('motoboy');router.replace('/entregas?'+params.toString(),{scroll:false});}} className="min-h-10 text-xs text-zinc-400">Remover filtro</button></section>}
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

      {/* Mesma estrutura de busca + filtros de Rotas e Motoboys. */}
      <div className="flex items-center gap-2">
      <div className="relative min-w-0 flex-1">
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
        <FilterTrigger label="Filtros" count={Number(fulfillment !== 'todas') + Number(origin !== 'todas') + Number(status === 'incompletas')} onClick={filterDraft.begin} />
      </div>
      <SearchEverywhere query={query} />

      <section className="space-y-2">
        {(query.trim() || origin !== 'todas' || fulfillment !== 'todas') && (
          <p aria-live="polite" className="px-1 text-[11px] font-bold text-zinc-400">{filteredTotals.all} {filteredTotals.all === 1 ? 'pedido' : 'pedidos'} neste recorte · {filteredTotals.pending} {filteredTotals.pending === 1 ? 'pendente' : 'pendentes'} · {filteredTotals.completed} {filteredTotals.completed === 1 ? 'concluído' : 'concluídos'}</p>
        )}
        <div className="dfl-filter-row">
          {/* A contagem mora no próprio filtro; "Válidos"/"Cancelados" só aparecem quando há cancelamento. */}
          {(
            [
              ['todas', `Todos (${totals.all})`, true],
              ['validas', `Válidos (${totals.all - totals.cancelled})`, totals.cancelled > 0],
              ['pendentes', `Pendentes (${totals.pending})`, true],
              ['concluidas', `Concluídos (${totals.completed})`, true],
              ['canceladas', `Cancelados (${totals.cancelled})`, totals.cancelled > 0],
            ] as const
          ).filter(([value,,relevant]) => relevant || status === value).map(([value, label]) => (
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

          {totals.attention > 0 && (
            <button type="button" aria-pressed={status === 'incompletas'} onClick={() => setStatus('incompletas')} className="shrink-0 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3.5 py-2 text-xs font-bold text-amber-300">
              Atenção ({totals.attention})
            </button>
          )}
        </div>

        {advancedFiltersOpen && (
          <FilterSheet title="Filtrar pedidos" onClose={filterDraft.cancel} preview={draftPreview===null?null:draftPreview+' '+(draftPreview===1?'pedido':'pedidos')}>
            {!allDatesForCustomer&&<PremiumDateField label="Data operacional" value={filterDraft.value.date} onChange={date=>{if(validDatedOperationKey(date))filterDraft.patch({date});}}/>}
            <p className="text-[11px] font-bold text-zinc-400">Situação</p><div className="grid grid-cols-3 gap-2">{STATUS_FILTERS.map(value=><button type="button" key={value} onClick={()=>filterDraft.patch({status:value})} aria-pressed={filterDraft.value.status===value} className={'min-h-11 rounded-xl border text-xs font-bold '+(filterDraft.value.status===value?'border-amber-500/40 bg-amber-500/10 text-amber-300':'border-zinc-800 text-zinc-400')}>{{todas:'Todos',validas:'Válidos',pendentes:'Pendentes',concluidas:'Concluídos',incompletas:'Atenção',canceladas:'Cancelados'}[value]}</button>)}</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() =>
                  filterDraft.patch(current=>({status:current.status==='incompletas'?'todas':'incompletas'}))
                }
                className={`rounded-xl border px-2 py-2 text-[11px] font-bold ${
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
                className="rounded-xl border border-zinc-800 px-2 py-2 text-[11px] font-bold text-zinc-500"
              >
                Limpar
              </button>
            </div>

            <p className="mb-2 mt-3 text-[11px] font-black text-zinc-600">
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
                  className={`rounded-lg border px-1 py-2 text-[11px] font-bold ${
                    filterDraft.value.fulfillment === value
                      ? 'border-sky-500/40 bg-sky-500/10 text-sky-400'
                      : 'border-zinc-800 text-zinc-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <p className="mb-2 mt-3 text-[11px] font-black text-zinc-600">
              Origem
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(
                ORIGIN_FILTERS
              ).map((value) => (
                <button
                  key={value}
                  onClick={() =>
                    filterDraft.patch({origin:value})
                  }
                  className={`rounded-lg border py-2 text-[11px] font-bold ${
                    filterDraft.value.origin === value
                      ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                      : 'border-zinc-800 text-zinc-600'
                  }`}
                >
                  {value==='todas'?'Todas':CONTEXT_ORIGIN_LABEL[value]}
                </button>
              ))}
            </div>
            <button type="button" onClick={()=>filterDraft.apply(commitFilters)} className="min-h-12 w-full rounded-xl bg-amber-400 text-xs font-black text-zinc-950">Aplicar filtros</button>
          </FilterSheet>
        )}
      </section>

      <div className="flex flex-col gap-3">
        <BatchRouteBar eligible={batchRows} routes={routes} day={selectedDate} privacy={privacyMode} />
        {renderedRows.map(({ delivery, route, customer, incomplete, mode, logistics }) => {
          const meta = fulfillmentMeta(mode);
          const operationalCharge = isCancelledSiteDelivery(delivery) ? 0 : deliveryCustomerCharge(delivery);
          const paymentState = deriveDeliveryPaymentState(delivery);

          return (
            <Link
              key={delivery.id}
              href={withOperationalReturnTo(`/entregas/details?id=${encodeURIComponent(delivery.id)}&date=${encodeURIComponent(selectedDate)}`, `/entregas?${searchParams.toString()}`)}
              onClick={()=>rememberOperationalDeparture(`/entregas/details?id=${encodeURIComponent(delivery.id)}&date=${encodeURIComponent(selectedDate)}`,query,contextOwner)}
              className={`w-full border-b border-zinc-800 px-1 py-3 text-left transition-colors active:bg-zinc-800/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400 ${isCancelledSiteDelivery(delivery) ? 'opacity-70' : ''}`}
            >
              {/* Sem etiquetas: texto, ícone e cor. Ordem: cliente/identificação, valor/situação financeira, endereço, rota, situação operacional. */}
              <div className="flex items-start gap-2.5">
                {contextualCommercialOrigin(delivery)==='unknown'?<span aria-label="Origem não informada" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-zinc-800 text-zinc-400"><Package size={18}/></span>:<DeliveryOriginBadge channel={deliveryChannel(delivery)} square/>}

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 break-words font-bold leading-tight text-zinc-100">
                      {customer?.name || delivery.customer_name || 'Cliente não informado'}
                    </p>
                    <p className={`shrink-0 whitespace-nowrap text-sm font-black leading-tight tabular-nums ${isCancelledSiteDelivery(delivery) ? 'text-zinc-600' : paymentState === 'paid' ? 'text-emerald-400' : 'text-amber-300'}`}>
                      {isCancelledSiteDelivery(delivery)
                        ? 'Cancelado'
                        : `R$ ${operationalCharge.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}
                    </p>
                  </div>
                  {deliveryCommercialNumber(delivery) && <p className="mt-0.5 break-all text-[11px] font-semibold tabular-nums text-zinc-400">Pedido #{deliveryCommercialNumber(delivery)}</p>}
                  <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] font-bold">
                    <p className="flex min-w-0 items-center gap-1 text-zinc-500">
                      {incomplete && <AlertTriangle size={12} aria-label="Cadastro incompleto" className="shrink-0 text-amber-400" />}
                      <span className="min-w-0 break-words">{meta.compact}</span>
                    </p>
                    {!isCancelledSiteDelivery(delivery) && <p className={`shrink-0 ${paymentState === 'paid' ? 'text-emerald-500/80' : 'text-amber-400/80'}`}>
                      {paymentState==='platform_managed'?(delivery.receipt_authority==='platform'?'Pago pela plataforma':'Pela plataforma'):paymentState === 'paid' ? 'Pagamento recebido' : 'Pagamento a receber'}
                    </p>}
                  </div>

                  {delivery.site_order_status && <p className="mt-1 text-xs text-zinc-300">Pedido: {siteStatusLabel(delivery.site_order_status)}</p>}
                  <p className="mt-1.5 line-clamp-2 break-words text-xs leading-snug text-zinc-400">
                    <MapPin size={11} className="mr-1 inline text-zinc-500" />
                    {logistics ? delivery.address_string || 'Endereço ausente' : mode === 'pickup' ? 'Cliente retira o pedido na loja' : fulfillmentOperationalLabel(delivery)}
                  </p>

                  {logistics && (
                    <p className="mt-1 break-words text-[11px] font-semibold leading-snug text-sky-300/90">
                      <Bike size={11} className="mr-1 inline" />
                      {route?.name || 'Sem rota'}{route?.motoboy_name ? ` · ${route.motoboy_name}` : ''}
                      {(()=>{const waiting=unroutedMinutes(delivery,Date.now());return waiting===null?null:<span data-ligeiro-waiting className="text-amber-300"> · {waitingLabel(waiting)}</span>;})()}
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-2 pl-[50px] text-[11px] font-semibold">
                <p className="min-w-0 break-words">
                  <span className={isCancelledSiteDelivery(delivery) ? 'text-zinc-400' : delivery.completed ? 'text-emerald-400' : 'text-amber-400'}>
                    <span aria-hidden="true">● </span>{isCancelledSiteDelivery(delivery) ? 'Cancelado' : delivery.completed ? 'Concluído' : 'Pendente'}
                  </span>
                  {!isCancelledSiteDelivery(delivery) && (
                    <span className={paymentState === 'paid' ? 'text-emerald-400/90' : 'text-amber-300/90'}> · {deliveryPaymentStateLabel(delivery)}</span>
                  )}
                </p>
                <ChevronRight size={15} className="shrink-0 text-zinc-600" />
              </div>
            </Link>
          );
        })}

        {rows.length > renderedRows.length && (
          <button type="button" onClick={() => setVisibleLimit(current => nextProgressiveCount(rows.length, current))} className="flex min-h-12 w-full items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-xs font-black text-zinc-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400">
            Mostrar mais {Math.min(OPERATION_BATCH, rows.length - renderedRows.length)} {(Math.min(OPERATION_BATCH, rows.length - renderedRows.length))===1?'pedido':'pedidos'} · {renderedRows.length} de {rows.length}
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
              {allDatesForCustomer ? 'Não há pedidos desse cliente que correspondam aos filtros.' : dayDeliveries.length>0 ? (dayDeliveries.length===1?'Há 1 pedido nesta data fora dos filtros atuais.':`Há ${dayDeliveries.length} pedidos nesta data fora dos filtros atuais.`) : 'Nenhum pedido lançado nesta data.'}
            </p>
            <div className="mt-4 flex items-center justify-center gap-2">
              {(status !== 'todas' || fulfillment !== 'todas' || origin !== 'todas' || query.trim()) && (
                <button
                  onClick={() => {
                    const params=new URLSearchParams(searchParams.toString());
                    for(const key of ['status','origin','fulfillment','q'])params.delete(key);
                    setQuery('');
                    router.replace('/entregas?'+params.toString(),{scroll:false});
                  }}
                  className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-[11px] font-black text-zinc-400"
                >
                  Limpar filtros
                </button>
              )}
              {selectedDate !== today && (
                <button
                  onClick={() => selectDate(today)}
                  className="rounded-xl bg-amber-500/10 px-3 py-2 text-[11px] font-black text-amber-400"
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
                  className="text-[11px] font-bold text-amber-400"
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

            <div className="grid grid-cols-7 text-center text-[11px] font-bold text-zinc-600">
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
      <p className="truncate text-[11px] text-zinc-500">{label}</p>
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
