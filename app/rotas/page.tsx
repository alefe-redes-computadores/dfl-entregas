// app/rotas/page.tsx
'use client';
import {OperationEmptyState} from '@/components/operation/OperationEmptyState';
import {LigeiroNote} from '@/components/assistant/LigeiroNote';
import {routeBalanceFact} from '@/lib/operation/ligeiro-signals';
import {useFilterDraft} from '@/hooks/useFilterDraft';
import {FilterSheet,FilterTrigger} from '@/components/ui/FilterSheet';
import {CreateAction} from '@/components/layout/CreateAction';
import {PageHeader} from '@/components/layout/PageHeader';
import {SearchEverywhere} from '@/components/layout/SearchEverywhere';

import { StockPickupRoutes } from '@/components/stock-supplies/StockPickupRoutes';
import { pickupRouteProjection } from '@/lib/operation/stock-freight';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { datedOperationKey, datedOperationHref } from '@/lib/operation/dated-operation-navigation';
import { Bike, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Clock3, MapPin, Search, User, X } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { operationalBackTarget, withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import { useOperationalDialog } from '@/hooks/useOperationalDialog';
import { matchesOperationSearch } from '@/lib/operation/searchR99';
import { ContextualAssistantCard } from '@/components/assistant/ContextualAssistantCard';
import { departureChangeShortfalls } from '@/lib/operation/departure-change';
import { routeContextSignals } from '@/lib/operation/contextual-signals';
import { splitOpenRoutes } from '@/lib/operation/open-routes';
import { isAwaitingRedelivery } from '@/lib/operation/return-to-store';
import { firstValidTimestamp } from '@/lib/reports/time';
import { OPERATION_BATCH, OPERATION_FIRST_BATCH, nextProgressiveCount, progressiveCount } from '@/lib/operation/progressiveWindow';
import { groupDeliveriesByStop } from '@/lib/route-stops';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { isRouteDepartureReady } from '@/lib/operation/route-departure-readiness';
import { deliveryCustomerCharge, deliveryEconomicValue } from '@/lib/delivery-finance';
import { routeOutstandingPayment } from '@/lib/operation/routeCollection';
import {
  dateKey,
  operationalDateFromKey,
  operationalDayLabel,
  routeDate as canonicalRouteDate,
  routeOperationalDateKey,
  isSyntheticOperationalRoute,
  routeStartedAt as canonicalRouteStartedAt,
  shiftOperationalDateKey,
} from '@/lib/operational-time';

type Filter = 'todas' | 'abertas' | 'montando' | 'pronta-saida' | 'na-rua' | 'prontas' | 'finalizadas';
export default function RoutesPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialDate = searchParams.get('date');
  const globalSelectedDate = useAppStore((state) => state.selectedDate);
  const setGlobalSelectedDate = useAppStore((state) => state.setSelectedDate);
  const today = dateKey(new Date());
  const initialDateKey = datedOperationKey(initialDate, dateKey(globalSelectedDate));
  const routes = useAppStore(state => state.routes);
  const driverId=searchParams.get('motoboy')||'';
  const motoboys=useAppStore(state=>state.motoboys);
  const deliveries = useAppStore(state => state.deliveries);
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
    router.replace(datedOperationHref('/rotas', searchParams.toString(), next), { scroll: false });
  };
  const [calendarMonth, setCalendarMonth] = useState(() => operationalDateFromKey(initialDateKey));
  const [calendarOpen, setCalendarOpen] = useState(false);
  // Calendário é diálogo modal: Escape fecha, o foco fica dentro e volta ao botão de origem.
  const calendarPanel = useRef<HTMLDivElement>(null);
  useOperationalDialog(calendarPanel, () => setCalendarOpen(false), { enabled: calendarOpen, priority: 400 });
  const initialFilter=searchParams.get('filter');
  const filter:Filter=initialFilter==='abertas'||initialFilter==='montando'||initialFilter==='pronta-saida'||initialFilter==='na-rua'||initialFilter==='prontas'||initialFilter==='finalizadas'?initialFilter:'todas';
  const setFilter=(next:Filter)=>{const params=new URLSearchParams(searchParams.toString());if(next==='todas')params.delete('filter');else params.set('filter',next);router.replace('/rotas?'+params.toString(),{scroll:false});};
  const filterDraft=useFilterDraft({filter});
  const filterSheetOpen=filterDraft.open;
  const stockSupplies=useAppStore(state=>state.stockSupplies);
  const [query, setQuery] = useState(() => searchParams.get('q')?.slice(0, 110) || '');
  const [visibleLimit, setVisibleLimit] = useState(OPERATION_FIRST_BATCH);
  useEffect(() => { setVisibleLimit(OPERATION_FIRST_BATCH); }, [selectedDate, filter, query]);

  const pendingReturns = useMemo(() => deliveries.filter(isAwaitingRedelivery).length, [deliveries]);
  const deliveriesByRoute = useMemo(() => {
    const map = new Map<string, typeof deliveries>();

    for (const delivery of deliveries) {
      // Devolvido à loja saiu da rota: não conta como parada, entrega ou dinheiro dela.
      if (!delivery.route_id || isCancelledSiteDelivery(delivery) || isAwaitingRedelivery(delivery)) continue;

      const bucket = map.get(delivery.route_id) || [];
      bucket.push(delivery);
      map.set(delivery.route_id, bucket);
    }

    return map;
  }, [deliveries]);

  const dayRoutes = useMemo(() => routes.filter(route => {
    return !isSyntheticOperationalRoute(route.id)&&routeOperationalDateKey(route)===selectedDate&&(!driverId||route.motoboy_id===driverId);
  }), [routes, selectedDate,driverId]);

  const searchTerm = useMemo(() => query.trim().toLocaleLowerCase('pt-BR'), [query]);

  const selectPickups=useCallback((filter:Filter)=>stockSupplies.map(pickupRouteProjection).filter((row):row is NonNullable<typeof row>=>Boolean(row&&row.date===selectedDate&&!driverId&&(filter==='todas'||(filter==='montando'&&!row.received)||(filter==='finalizadas'&&row.received))&&(!searchTerm||matchesOperationSearch(`${row.label} ${row.supplier} ${row.motoboyName}`,searchTerm)))),[stockSupplies,selectedDate,searchTerm,driverId]);
  const pickupRows=useMemo(()=>selectPickups(filter),[selectPickups,filter]);

  const routeMatches = useCallback((route: typeof routes[number]) =>
    !searchTerm || `${route.name} ${route.motoboy_name || ''}`.toLocaleLowerCase('pt-BR').includes(searchTerm) ||
    matchesOperationSearch(`${route.name} ${route.motoboy_name || ''} ${route.id}`, searchTerm) ||
    (deliveriesByRoute.get(route.id) || []).some(d => matchesOperationSearch(
      `${d.order_id || ''} ${d.external_order_id || ''} ${d.customer_name || ''}`, searchTerm)),
    [searchTerm, deliveriesByRoute]);
  const searchedDayRoutes = useMemo(() => dayRoutes.filter(routeMatches), [dayRoutes, routeMatches]);
  const earlierOpenRoutes = useMemo(() => splitOpenRoutes(routes, selectedDate).earlier
    .filter(route => (!driverId || route.motoboy_id === driverId) && routeMatches(route)),
    [routes, selectedDate, driverId, routeMatches]);

  // R49: somente classificar/ordenar o universo completo aqui. A quantidade de
  // paradas e os valores financeiros são calculados APÓS a janela de 40 cards;
  // filtros, totais e a ordem continuam abrangendo todas as rotas.
  const classifiedRows = useMemo(() => searchedDayRoutes.map(route => {
    const linked = deliveriesByRoute.get(route.id) || [];
    let completed = 0;
    for (const delivery of linked) {
      if (delivery.completed) completed++;
    }
    const startedAt = canonicalRouteStartedAt(route);
    const ready =
      route.status === 'aberta' &&
      Boolean(startedAt) &&
      linked.length > 0 &&
      completed === linked.length;
    const state: Exclude<Filter, 'todas'|'abertas'> =
      route.status === 'fechada'
        ? 'finalizadas'
        : ready
          ? 'prontas'
          : startedAt
            ? 'na-rua'
            : isRouteDepartureReady(route, linked) ? 'pronta-saida' : 'montando';
    const sortedAt = new Date(canonicalRouteDate(route) || '').getTime();
    return { route, linked, completed, state, sortedAt };
  }), [searchedDayRoutes, deliveriesByRoute]);
  const selectRows=useCallback((filter:Filter)=>classifiedRows.filter(({state})=>filter==='todas'||(filter==='abertas'&&state!=='finalizadas')||state===filter),[classifiedRows]);
  const isPrivacyMode = useAppStore((state) => state.isPrivacyMode);
  const rows = useMemo(() => selectRows(filter).sort((a, b) => {
    if (!Number.isFinite(a.sortedAt)) return Number.isFinite(b.sortedAt) ? 1 : 0;
    if (!Number.isFinite(b.sortedAt)) return -1;
    return a.sortedAt - b.sortedAt;
  }), [selectRows, filter]);
  const draftPreview=useMemo(()=>!filterDraft.open?null:filterDraft.dirty?{routes:selectRows(filterDraft.value.filter).length,pickups:selectPickups(filterDraft.value.filter).length}:{routes:rows.length,pickups:pickupRows.length},[filterDraft.open,filterDraft.dirty,filterDraft.value.filter,selectRows,selectPickups,rows.length,pickupRows.length]);

  const renderedRows = useMemo(() => rows.slice(0, progressiveCount(rows.length, visibleLimit)).map(row => {
    const linked = row.linked;
    let amount = 0;
    let customerCharge = 0;
    let pendingCharge = 0;
    let pendingPayments = 0;
    for (const delivery of linked) {
      amount += deliveryEconomicValue(delivery);
      customerCharge += deliveryCustomerCharge(delivery);
      const outstanding = routeOutstandingPayment(delivery);
      if (outstanding.pending) { pendingCharge += outstanding.amount; pendingPayments++; }
    }
    const stops = groupDeliveriesByStop(linked).length;
    return { ...row, stops, amount, customerCharge, pendingCharge, pendingPayments };
  }), [rows, visibleLimit]);

  const changeShortfalls = useMemo(() => departureChangeShortfalls(dayRoutes, deliveries), [dayRoutes, deliveries]);
  const counts = useMemo(() => {
    // O contador percorre rotas uma vez; as paradas são consultadas no índice da R40.
    const result = {montando: 0, rua: 0, prontas: 0, finalizadas: 0, 'pronta-saida': 0};
    for (const route of dayRoutes) {
      if (route.status === 'fechada') { result.finalizadas++; continue; }
      if (route.status !== 'aberta') continue;
      if (!canonicalRouteStartedAt(route)) {
        const linked = deliveriesByRoute.get(route.id) || [];
        if (isRouteDepartureReady(route, linked)) result['pronta-saida']++;
        else result.montando++;
        continue;
      }
      const linked = deliveriesByRoute.get(route.id) || [];
      if (linked.length > 0 && linked.every(delivery => delivery.completed)) result.prontas++;
      else result.rua++;
    }
    return result;
  }, [dayRoutes, deliveriesByRoute]);

  const calendarDays = useMemo(() => {
    const first = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
    const start = new Date(first.getFullYear(), first.getMonth(), 1 - first.getDay());
    return Array.from({ length: 42 }, (_, index) => {
      const day = new Date(start);
      day.setDate(start.getDate() + index);
      return day;
    });
  }, [calendarMonth]);

  const datesWithRoutes = useMemo(
    () =>
      new Set(
        routes
          .filter(r=>!isSyntheticOperationalRoute(r.id))
          .map(routeOperationalDateKey)
          .filter(Boolean),
      ),
    [routes],
  );
  const selectDate = (key: string) => { setSelectedDate(key); setCalendarOpen(false); };

  return <div className="dfl-page dfl-v27-routes">
    {driverId&&<div className="flex items-center gap-2 rounded-xl border border-emerald-500/20 p-3"><Bike size={16}/><span className="flex-1 text-xs font-bold">{motoboys.find(m=>m.id===driverId)?.name||'Motoboy não localizado'}</span><button type="button" onClick={()=>{const params=new URLSearchParams(searchParams.toString());params.delete('motoboy');router.replace('/rotas?'+params.toString(),{scroll:false});}} className="min-h-10 text-xs text-zinc-400">Remover filtro</button></div>}
    <PageHeader globalSearch={false} title="Rotas" eyebrow="Operação diária" tone="sky" to="/loja" backLabel="Voltar para Minha Loja" action={<CreateAction tone="sky" label="Nova rota" href="/rotas/nova" kind="route"/>}/>

    <div className="flex items-center gap-2 rounded-[24px] border border-zinc-800 bg-zinc-900/45 p-2">
      <button type="button" aria-label="Dia anterior" onClick={() => setSelectedDate(value => shiftOperationalDateKey(value, -1))} className="flex h-11 w-11 items-center justify-center rounded-2xl text-zinc-500 active:bg-zinc-800"><ChevronLeft size={21}/></button>
      <button type="button" aria-label="Escolher data das rotas" onClick={() => { setCalendarMonth(operationalDateFromKey(selectedDate)); setCalendarOpen(true); }} className="flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl bg-zinc-800/75 px-3"><CalendarDays size={17} className="text-emerald-400"/><span className="truncate text-sm font-black first-letter:uppercase text-zinc-100">{operationalDayLabel(selectedDate)}</span></button>
      <button type="button" aria-label="Próximo dia" onClick={() => setSelectedDate(value => shiftOperationalDateKey(value, 1))} className="flex h-11 w-11 items-center justify-center rounded-2xl text-zinc-500 active:bg-zinc-800"><ChevronRight size={21}/></button>
      {selectedDate !== today && <button type="button" onClick={() => selectDate(today)} aria-label="Voltar para hoje" className="h-11 shrink-0 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 text-[11px] font-black text-emerald-300 active:bg-emerald-500/20">Hoje</button>}
    </div>

    <section className="rounded-2xl border border-zinc-800 bg-zinc-900/40 px-3.5 py-3">
      <div className="flex items-center justify-between gap-3 text-center">
        <CompactMetric value={counts.montando} label="Montando" />
        <CompactMetric value={counts.rua} label="Na rua" tone="sky" />
        <CompactMetric value={counts.prontas} label="Para finalizar" tone="green" />
        <CompactMetric value={counts.finalizadas} label="Finalizadas" tone="green" />
      </div>
    </section>

    {counts['pronta-saida'] > 0 && <p className="rounded-xl border border-amber-500/20 bg-amber-500/[.04] px-3 py-2 text-[11px] font-bold text-amber-100">{counts['pronta-saida']} {counts['pronta-saida']===1?'rota conferida':'rotas conferidas'} aguardando saída real.</p>}
    <ContextualAssistantCard scope="rotas" signals={routeContextSignals({ dateKey: selectedDate, montando: counts.montando, rua: counts.rua, prontas: counts.prontas, retornos: pendingReturns, troco: changeShortfalls })}
      onAction={target => { if(target === 'troco') { if(changeShortfalls.length === 1) router.push('/rotas/details?id=' + encodeURIComponent(changeShortfalls[0].id)); else { setQuery(''); setFilter('montando'); } return; } if(target === 'retornos') { router.push(withCurrentOperationalReturnTo('/entregas/retornos',true)); return; } if(target === 'prontas' || target === 'montando' || target === 'na-rua') { setQuery(''); setFilter(target); } }} />
    <div className="flex items-center gap-2"><div className="relative min-w-0 flex-1"><Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500"/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Rota ou entregador" aria-label="Buscar rota ou entregador" className={'dfl-search pl-11 ' + (query ? 'pr-16' : 'pr-3')}/>{query && <button type="button" onClick={() => setQuery('')} aria-label="Limpar busca de rotas" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-2 py-2 text-[11px] font-bold text-emerald-300">Limpar</button>}</div><FilterTrigger label="Filtros" count={Number(filter!=='todas')} onClick={filterDraft.begin}/></div>
    <SearchEverywhere query={query} />
    {earlierOpenRoutes.length > 0 && (filter === 'todas' || filter === 'abertas' || Boolean(searchTerm)) &&
      <details className="group rounded-2xl bg-zinc-900/40 px-3" open={searchTerm ? true : undefined}>
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold">
          <span>{earlierOpenRoutes.length} {earlierOpenRoutes.length === 1 ? 'rota aberta de dia anterior' : 'rotas abertas de dias anteriores'}</span>
          <ChevronRight size={16} className="shrink-0 group-open:rotate-90" />
        </summary>
        <p className="pb-2 text-[11px] text-zinc-400">Continuam na data original e não entram nos números deste dia.</p>
        <ul className="divide-y divide-zinc-800">{earlierOpenRoutes.map(route =>
          <li key={route.id}><button type="button" onClick={() => router.push(withCurrentOperationalReturnTo('/rotas/details?id=' + encodeURIComponent(route.id), true))}
            className="flex min-h-12 w-full items-center gap-2 py-2 text-left">
            <span className="min-w-0 flex-1 break-words text-xs font-semibold">{route.name}<span className="block text-[11px] font-normal text-zinc-400">{routeOperationalDateKey(route).split('-').reverse().join('/')} · {route.motoboy_name || 'Sem entregador'}</span></span>
            <ChevronRight size={16} className="shrink-0 text-zinc-500" />
          </button></li>)}</ul>
      </details>}

    {filterSheetOpen&&<FilterSheet title="Filtrar rotas" onClose={filterDraft.cancel} preview={draftPreview===null?null:draftPreview.routes+' '+(draftPreview.routes===1?'rota':'rotas')+' · '+draftPreview.pickups+' '+(draftPreview.pickups===1?'retirada':'retiradas')+' de compras'}><div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar rotas por situação">{([['todas','Todas'],['abertas','Abertas'],['montando','Montando'],['pronta-saida','Prontas p/ sair'],['na-rua','Na rua'],['prontas','Para finalizar'],['finalizadas','Finalizadas']] as const).map(([value,label]) => { const count = value === 'todas' ? dayRoutes.length : value==='abertas'?dayRoutes.filter(r=>r.status==='aberta').length : value === 'na-rua' ? counts.rua : counts[value]; return <button type="button" key={value} aria-pressed={filterDraft.value.filter === value} onClick={() => filterDraft.patch({filter:value})} className={`shrink-0 rounded-xl px-3.5 py-2.5 text-xs font-bold transition-colors ${filterDraft.value.filter === value ? 'bg-zinc-100 text-zinc-950' : 'border border-zinc-800 bg-zinc-900/50 text-zinc-400'}`}>{label} <span className="ml-1 text-[11px] tabular-nums opacity-70">{count}</span></button>; })}</div><div className="grid grid-cols-2 gap-2"><button type="button" onClick={()=>filterDraft.patch({filter:'todas'})} className="min-h-11 rounded-xl border border-zinc-700 text-xs font-bold">Limpar</button><button type="button" onClick={()=>filterDraft.apply(next=>setFilter(next.filter))} className="min-h-11 rounded-xl bg-amber-400 text-xs font-black text-zinc-950">Aplicar</button></div></FilterSheet>}

    <p aria-live="polite" className={rows.length !== renderedRows.length || query.trim() || filter !== 'todas' ? 'px-1 text-[11px] text-zinc-500' : 'sr-only'}>{rows.length} rota{rows.length === 1 ? '' : 's'} neste filtro · {renderedRows.length} exibida{renderedRows.length === 1 ? '' : 's'}</p>
    <div className="flex flex-col gap-3">
      {!isPrivacyMode&&(()=>{const fact=routeBalanceFact(routes,deliveries);return fact?<LigeiroNote domain="rotas" text={fact}/>:null;})()}

      {renderedRows.map(({ route, linked, completed, stops, amount, customerCharge, pendingCharge, pendingPayments, state }) => {
        const progress = linked.length ? Math.round((completed / linked.length) * 100) : 0;
        const pending = Math.max(0, linked.length - completed);
        const stateLabel =
          state === 'na-rua'
            ? 'Na rua'
            : state === 'pronta-saida'
              ? 'Pronta para sair'
              : state === 'prontas'
                ? 'Pronta'
              : state === 'finalizadas'
                ? 'Finalizada'
                : 'Montando';

        return (
          <button
            key={route.id}
            onClick={() => router.push(withCurrentOperationalReturnTo(`/rotas/details?id=${encodeURIComponent(route.id)}&date=${encodeURIComponent(selectedDate)}`,true))}
            className={`w-full rounded-[20px] border text-left transition-colors hover:border-zinc-600 active:bg-zinc-800/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400 ${state === 'finalizadas' ? 'p-3' : 'p-3.5'} ${
              state === 'na-rua'
                ? 'border-sky-500/20 bg-sky-500/[.035]'
                : state === 'prontas'
                  ? 'border-emerald-500/30 bg-emerald-500/[.055]'
                  : state === 'finalizadas'
                    ? 'border-emerald-500/20 bg-emerald-500/[.025]'
                    : 'border-zinc-800 bg-zinc-900/45'
            }`}
          >
            <div className="flex items-center gap-2">
              <Bike size={18} className={`shrink-0 ${state === 'na-rua' ? 'text-sky-400' : state === 'finalizadas' ? 'text-emerald-400' : 'text-zinc-400'}`}/>
              <p className="min-w-0 break-words font-heading text-base font-black leading-tight text-zinc-100">{route.name}</p>
              <span className={`shrink-0 text-[11px] font-bold ${state === 'na-rua' ? 'text-sky-400' : state === 'finalizadas' || state === 'prontas' ? 'text-emerald-400' : 'text-zinc-400'}`}>{stateLabel}</span>
              <ChevronRight size={16} className="ml-auto shrink-0 text-zinc-600"/>
            </div>
            <p className="mt-1 break-words text-[11px] leading-snug text-zinc-400">
              {route.motoboy_name || 'Sem motoboy'}
              {(() => {
                const createdAt = canonicalRouteDate(route);
                return createdAt ? <span className="text-zinc-500"> · criada {new Date(createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span> : null;
              })()}
            </p>

            {state === 'finalizadas' && <p className="mt-0.5 text-[11px] text-zinc-500">{linked.length===0?'Nenhum pedido ficou nesta rota':<>{completed}/{linked.length} {linked.length===1?'pedido concluído':'pedidos concluídos'} · {stops} {stops===1?'parada':'paradas'}</>}</p>}
            {state !== 'finalizadas' && <div className="mt-3">
              <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                <span className="text-zinc-400">{stops} parada{stops === 1 ? "" : "s"} · {completed}/{linked.length} {linked.length===1?'pedido':'pedidos'}</span>
                {!(pending && completed === 0) && <span className={pending ? 'text-amber-400' : 'text-emerald-400'}>
                  {pending
                    ? `${pending} pendente${pending === 1 ? '' : 's'}`
                    : linked.length > 0 ? 'Pronta para finalizar' : 'Sem pedidos'}
                </span>}
              </div>
              <div role="progressbar" aria-label={`Entregas concluídas da rota ${route.name}`} aria-valuemin={0} aria-valuemax={linked.length || 1} aria-valuenow={completed} className="mt-1.5 h-1 overflow-hidden rounded-full bg-zinc-800">
                <div
                  className={`h-full rounded-full ${pending ? 'bg-sky-500' : 'bg-emerald-500'}`}
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>}

            {/* Operação (acima) e dinheiro (abaixo) são leituras separadas: rota finalizada não significa pedido recebido. */}
            <div className="mt-2 flex items-end justify-between gap-3 border-t border-zinc-800/70 pt-2">
              <div className="shrink-0">
                <p className="text-[11px] font-bold text-zinc-500">Valor dos pedidos</p>
                <p className="whitespace-nowrap text-sm font-black tabular-nums text-emerald-400">
                  R$ {amount.toLocaleString('pt-BR',{minimumFractionDigits:2})}
                </p>
                {Math.abs(amount - customerCharge) > 0.009 && (
                  <p className="text-[11px] font-bold text-zinc-500">
                    Cliente: R$ {customerCharge.toLocaleString('pt-BR',{minimumFractionDigits:2})}
                  </p>
                )}
              </div>
              <p className={`min-w-0 text-right text-[11px] font-bold leading-snug ${pendingPayments ? 'text-amber-300' : 'text-emerald-500/80'}`}>
                {pendingPayments
                  ? <>{state === 'finalizadas' && <span className="block">Recebimento a conferir</span>}{`A receber: R$ ${pendingCharge.toLocaleString('pt-BR',{minimumFractionDigits:2})} · ${pendingPayments} pedido${pendingPayments === 1 ? '' : 's'}`}</>
                  : linked.length > 0 ? 'Pagamentos registrados' : 'Sem pedidos'}
              </p>
            </div>
          </button>
        );
      })}

      {rows.length > renderedRows.length && (
        <button type="button" onClick={() => setVisibleLimit(current => nextProgressiveCount(rows.length, current))} className="flex min-h-12 w-full items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-xs font-black text-zinc-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400">
          Mostrar mais {Math.min(OPERATION_BATCH, rows.length - renderedRows.length)} {(Math.min(OPERATION_BATCH, rows.length - renderedRows.length))===1?'rota':'rotas'} · {renderedRows.length} de {rows.length}
        </button>
      )}
      <StockPickupRoutes rows={pickupRows}/>
      {rows.length === 0 && pickupRows.length===0 && (
        <OperationEmptyState sourceCount={routes.length+stockSupplies.length}><div className="dfl-empty">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-900 text-zinc-700">
            <MapPin size={22}/>
          </div>
          <p className="mt-4 text-sm font-black text-zinc-300">Nenhuma rota encontrada</p>
          <p className="mx-auto mt-1 max-w-[250px] text-[11px] text-zinc-600">
            Não há rotas que correspondam à data e ao filtro selecionado.
          </p>
          <div className="mt-4 flex justify-center gap-2">
            {filter !== 'todas' && (
              <button onClick={() => setFilter('todas')} className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-[11px] font-black text-zinc-400">
                Limpar filtro
              </button>
            )}
            {selectedDate !== today && (
              <button onClick={() => selectDate(today)} className="rounded-xl bg-emerald-500/10 px-3 py-2 text-[11px] font-black text-emerald-400">
                Ir para hoje
              </button>
            )}
          </div>
        </div></OperationEmptyState>
      )}
    </div>

    {calendarOpen && <div className="fixed inset-0 z-50 flex items-end bg-black/75 p-3 backdrop-blur-sm sm:items-center sm:justify-center" onClick={() => setCalendarOpen(false)}><div ref={calendarPanel} role="dialog" aria-modal="true" aria-label="Escolher data das rotas" className="w-full max-w-sm rounded-[30px] border border-zinc-800 bg-zinc-950 p-5 shadow-2xl" onClick={event => event.stopPropagation()}>
      <div className="mb-5 flex items-center justify-between"><CalendarButton onClick={() => setCalendarMonth(value => new Date(value.getFullYear(), value.getMonth() - 1, 1))} icon={ChevronLeft}/><div className="text-center"><p className="font-heading text-base font-black first-letter:uppercase text-zinc-100">{calendarMonth.toLocaleDateString('pt-BR',{month:'long',year:'numeric'})}</p><button onClick={() => selectDate(today)} className="text-[11px] font-bold text-emerald-400">Ir para hoje</button></div><CalendarButton onClick={() => setCalendarMonth(value => new Date(value.getFullYear(), value.getMonth() + 1, 1))} icon={ChevronRight}/></div>
      <div className="grid grid-cols-7 text-center text-[11px] font-bold text-zinc-600">{['D','S','T','Q','Q','S','S'].map((label,index) => <span key={`${label}-${index}`} className="pb-2">{label}</span>)}</div>
      <div className="grid grid-cols-7 gap-1">{calendarDays.map(day => { const key=dateKey(day); const active=key===selectedDate; const current=day.getMonth()===calendarMonth.getMonth(); return <button key={key} onClick={() => selectDate(key)} className={`relative flex aspect-square items-center justify-center rounded-xl text-xs font-bold ${active?'bg-emerald-500 text-zinc-950':key===today?'bg-emerald-500/10 text-emerald-400':current?'text-zinc-300':'text-zinc-700'}`}>{day.getDate()}{datesWithRoutes.has(key)&&<span className={`absolute bottom-1 h-1 w-1 rounded-full ${active?'bg-zinc-950':'bg-emerald-400'}`}/>}</button>})}</div>
      <button onClick={() => setCalendarOpen(false)} className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 text-xs font-bold text-zinc-400"><X size={15}/>Fechar calendário</button>
    </div></div>}
  </div>;
}


function CompactMetric({
  value,
  label,
  tone = 'gray',
}: {
  value: number;
  label: string;
  tone?: 'gray' | 'sky' | 'green';
}) {
  const color =
    tone === 'sky'
      ? 'text-sky-400'
      : tone === 'green'
        ? 'text-emerald-400'
        : 'text-zinc-300';

  return (
    <div className="min-w-0 flex-1">
      <p className={`text-base font-black ${color}`}>
        {value}
      </p>
      <p className="truncate text-[11px] font-bold text-zinc-600">
        {label}
      </p>
    </div>
  );
}

function Metric({icon:Icon,value,label,tone='gray'}:{icon:typeof Bike;value:number;label:string;tone?:'gray'|'sky'|'green'}) { const style=tone==='sky'?'border-sky-500/20 bg-sky-500/5 text-sky-400':tone==='green'?'border-emerald-500/20 bg-emerald-500/5 text-emerald-400':'border-zinc-800 bg-zinc-900/50 text-zinc-400'; return <div className={`rounded-2xl border p-3 ${style}`}><Icon size={15}/><p className="mt-2 text-xl font-black text-zinc-100">{value}</p><p className="text-[11px] text-zinc-500">{label}</p></div>; }
function SmallStat({value,label}:{value:string;label:string}) { return <div><p className="truncate text-sm font-bold">{value}</p><p className="text-[11px] text-zinc-500">{label}</p></div>; }
function CalendarButton({onClick,icon:Icon}:{onClick:()=>void;icon:typeof ChevronLeft}) { return <button onClick={onClick} className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-900 text-zinc-400"><Icon size={19}/></button>; }
