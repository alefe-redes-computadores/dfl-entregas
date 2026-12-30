'use client';

import { PageHeader } from '@/components/layout/PageHeader';
import { sameAddressSignals } from '@/lib/operation/ligeiro-signals';
import { visitSuggestions } from '@/lib/operation/visit-group';
import { operationalRouteIndex, orderOperationalDate } from '@/lib/operation/contextual-orders';
import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { PremiumButton, PremiumEmptyState } from '@/components/ui/premium';
import Link from 'next/link';
import { isAwaitingRedelivery } from '@/lib/operation/return-to-store';
import { AttemptEntry } from '@/components/operation/AttemptEntry';
import { operationalBackTarget, withOperationalReturnTo, withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import {

  Bike,
  CheckCircle2,
  ClipboardCheck,
  ChevronRight,
  Clock3,
  Edit3,
  MapPin,
  Package,
  Play,
  RotateCcw,
  User,
  Wallet,
} from 'lucide-react';
import { toast } from '@/lib/operational-toast';
import { confirmOperationalAction, requestOperationalConfirmation } from '@/lib/operation/operational-confirmation';
import { useAppStore } from '@/store/useAppStore';
import { RouteCostLine } from '@/components/operation/RouteCostLine';
import { firstValidTimestamp, type TimestampLike } from '@/lib/reports/time';
import { RouteOperationalMemory } from '@/components/intelligence/EntityOperationalMemory';
import { ContextualAssistantCard } from '@/components/assistant/ContextualAssistantCard';
import { routeStageSignals } from '@/lib/operation/contextual-signals';
import { departureChangeShortfalls } from '@/lib/operation/departure-change';
import { routeOutstandingPayment } from '@/lib/operation/routeCollection';
import { groupDeliveriesByStop, type DeliveryStopGroup } from '@/lib/route-stops';
import { StopFinanceLine } from '@/components/home/StopFinanceLine';
import { deliveryCustomerDisplayName } from '@/lib/delivery-presentation';
import { redeliveryCardNote } from '@/lib/operation/redelivery-card';
import { routeOperationalDateKey } from '@/lib/operational-time';
import { isSuperadminUid } from '@/lib/access/roles';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { sumDeliveryFinance } from '@/lib/delivery-finance';
import { RouteDepartureChecklist } from '@/components/routes/RouteDepartureChecklist';
import { RouteOrganizeEntry } from '@/components/routes/RouteOrganizeEntry';
import { isRouteDepartureReady, routeDepartureNeedsReview } from '@/lib/operation/route-departure-readiness';
import { RouteMoneyPanel } from '@/components/routes/RouteMoneyPanel';

const fmt = (...values: TimestampLike[]) => {
  const date = firstValidTimestamp(...values);

  return date
    ? date.toLocaleString('pt-BR', {
        dateStyle: 'short',
        timeStyle: 'short',
        timeZone: 'America/Sao_Paulo',
      })
    : 'Não registrado';
};

export default function RouteDetailsPage() {
  const router = useRouter();
  const params = useSearchParams();
  const id = params.get('id');
  const date = params.get('date') || '';
  const routesReturn = operationalBackTarget('/rotas/details',params.toString()) || (date
    ? `/rotas?date=${encodeURIComponent(date)}`
    : '/rotas');
  const dateSuffix = date ? `&date=${encodeURIComponent(date)}` : '';

  const route = useAppStore((state) =>
    state.routes.find((item) => item.id === id),
  );
  const allDeliveries = useAppStore((state) => state.deliveries);
  const assemblyMember=useAppStore(s=>s.teamMembers.find(m=>m.id===route?.assembly_member_id));
  const allRoutes = useAppStore((state) => state.routes);
  const ownerUid = useAppStore((state) => state.user?.uid);
  const courier=useAppStore(s=>s.motoboys.find(m=>m.id===route?.motoboy_id));
  const moveRouteStop = useAppStore((state) => state.moveRouteStop);

  const deliveries = useMemo(
    () =>
      allDeliveries
        .filter((item) => item.route_id === id && !isCancelledSiteDelivery(item) && !isAwaitingRedelivery(item)),
    [allDeliveries, id],
  );
  const returnedCount = useMemo(() => allDeliveries.filter((item) => item.route_id === id && isAwaitingRedelivery(item)).length, [allDeliveries, id]);
  const physicalStops = useMemo(() => groupDeliveriesByStop(deliveries), [deliveries]);
  const transferDestinations = useMemo(() => allRoutes.filter(item => item.status === 'aberta' && item.id !== id && route && routeOperationalDateKey(item) === routeOperationalDateKey(route)), [allRoutes, id, route]);
  const startRoute = useAppStore((state) => state.startRoute);
  const setRouteDepartureReady = useAppStore((state) => state.setRouteDepartureReady);
  const saveRouteDepartureTaskDraft=useAppStore(state=>state.saveRouteDepartureTaskDraft);
  const closeRoute = useAppStore((state) => state.closeRoute);
  const reopenRoute = useAppStore((state) => state.reopenRoute);
  const getCustomerById = useAppStore((state) => state.getCustomerById);
  const updateDelivery = useAppStore((state) => state.updateDelivery);
  const isPrivacyMode = useAppStore((state) => state.isPrivacyMode);

  const [busy, setBusy] = useState(false);
  const [transferStopKey, setTransferStopKey] = useState<string | null>(null);
  const [transferTargetId, setTransferTargetId] = useState('');
  const [transferBusy, setTransferBusy] = useState(false);
  const [departureChecklistOpen, setDepartureChecklistOpen] = useState(false);
  const [visibleStops, setVisibleStops] = useState(8);

  useLayoutEffect(() => setVisibleStops(route?.status === 'fechada' ? 0 : 8), [id, route?.status]);

  if (!route) {
    return (
      <div className="flex min-h-[55vh] flex-col items-center justify-center text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-zinc-900 text-zinc-600">
          <Bike size={24} />
        </div>
        <h1 className="mt-4 font-heading text-xl font-black text-zinc-200">
          Rota não encontrada
        </h1>
        <p className="mt-1 max-w-[260px] text-sm text-zinc-600">
          Ela pode ter sido removida ou ainda não sincronizou.
        </p>
        <button
          onClick={() => router.replace(routesReturn,{scroll:false})}
          className="mt-5 rounded-xl bg-zinc-800 px-4 py-3 text-sm font-black text-zinc-200"
        >
          Voltar às rotas
        </button>
      </div>
    );
  }

  const pending = deliveries.filter((item) => !item.completed).length;
  const completed = deliveries.length - pending;
  const totalStops = physicalStops.length;
  const visibleStopGroups = physicalStops.slice(0, visibleStops);
  const routeFinance = sumDeliveryFinance(deliveries);
  const total = routeFinance.economicValue;
  const customerCharge = routeFinance.customerCharge;
  const progress = deliveries.length
    ? Math.round((completed / deliveries.length) * 100)
    : 0;
  const routeStartedAt = firstValidTimestamp(
    route.started_at,
    route.departure_time,
  );
  const departureReady = isRouteDepartureReady(route, deliveries);
  const departureNeedsReview = routeDepartureNeedsReview(route, deliveries);
  const changeDepartureReady = async (ready: boolean,signature?:string) => {
    if (busy) return false;
    if(ready&&!signature){setDepartureChecklistOpen(true);return false;}
    setBusy(true);
    try {
      if (!ready && !await confirmOperationalAction({title:'Voltar à montagem',description:'A saída real da rota não será alterada.',confirmLabel:'Voltar à montagem',danger:true})) return false;
      await setRouteDepartureReady(route.id, ready,signature);
      if(ready)setDepartureChecklistOpen(false);
      toast.success(ready ? 'Rota conferida e pronta para sair.' : 'Rota voltou para montagem.');
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível confirmar a rota.');
      return false;
    } finally { setBusy(false); }
  };
  const submitStopTransfer = async (stop: DeliveryStopGroup, targetRouteId: string) => {
    if (transferBusy || !stop.pending.length || stop.completed.length) return;
    const target = transferDestinations.find(r=>r.id===targetRouteId);
    if (targetRouteId && !target) { toast.error('A rota de destino mudou. Sincronize.'); return; }
    const destination = target?.name || 'Fila sem rota';
    const notice = `${stop.pending.length} ${stop.pending.length===1?'pedido':'pedidos'} da parada ${route.name} → ${destination}.` +
      (routeStartedAt || (target && (target.started_at || target.departure_time))
        ? '\nUma rota já saiu. A posição de entrega poderá mudar. Confirma a reatribuição?' : '\nConfirma a reatribuição?');
    setTransferBusy(true);
    try {
      if (!await confirmOperationalAction({title:'Reatribuir parada',description:notice+'\nSerão atualizados: paradas e mapa das duas rotas. Rota já copiada para o motoboy passa a avisar a mudança. Pagamento e tentativas não mudam.',confirmLabel:'Confirmar reatribuição',danger:true})) return;
      const total = await moveRouteStop(stop.representative.id, targetRouteId, stop.deliveries.map(d=>d.id));
      setTransferStopKey(null);
      setTransferTargetId('');
      toast.success(`${total} ${total===1?'pedido reatribuído':'pedidos reatribuídos'} em uma única transação.`, {
        description: 'A rota comercial e o pagamento não foram concluídos por esta ação.',
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível mover a parada. Nenhuma mudança foi confirmada.');
    } finally { setTransferBusy(false); }
  };

  const isReview = route.status === 'aberta' && Boolean(route.end_time && route.reopened_at);
  const state =
    route.status === 'fechada'
      ? 'finalizada'
      : routeStartedAt && deliveries.length > 0 && pending === 0
        ? 'pronta'
        : routeStartedAt
          ? 'rua'
          : departureReady ? 'pronta-saida' : 'montando';

  const openPayments = deliveries.map(routeOutstandingPayment).filter(item => item.pending);
  const nextStopIndex = physicalStops.findIndex(stop => stop.pending.length > 0);
  const nextStop = nextStopIndex < 0 ? null : { number: nextStopIndex + 1, label: physicalStops[nextStopIndex].deliveries[0]?.address_string || 'Endereço não informado' };
  const change = departureChangeShortfalls([route], deliveries)[0] ?? null;
  const stageSignals = routeStageSignals({
    routeId: route.id,
    routeName: route.name,
    stage: state,
    stops: totalStops,
    groupedStops: physicalStops.filter(stop => stop.deliveries.length > 1).length,
    nextStop,
    pendingStops: physicalStops.filter(stop => stop.pending.length > 0).length,
    openOrders: openPayments.length,
    openTotal: openPayments.reduce((sum, item) => sum + Math.round(item.amount * 100), 0) / 100,
    change,
  });
  const sameAddress = sameAddressSignals({ route, routes: allRoutes, deliveries: allDeliveries, dayKey: order => orderOperationalDate(order, operationalRouteIndex(allRoutes)) || null });

  const suggestedVisits = route.status === 'aberta' ? visitSuggestions(physicalStops) : [];
  const setVisit = async (ids: string[], visit: string) => {
    if (busy) return;
    setBusy(true);
    try {
      for (const orderId of ids) {
        const order = deliveries.find(item => item.id === orderId);
        if (order) await updateDelivery(orderId, { visit_group_id: visit }, undefined, order.updated_at ?? null);
      }
      toast.success(visit ? 'Mesma visita. Pedidos e pagamentos continuam separados.' : 'Visita desfeita.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível alterar a visita.');
    } finally { setBusy(false); }
  };

  const action = async (kind: 'start' | 'close' | 'reopen') => {
    if (busy) return;

    if (kind === 'start') {
      setDepartureChecklistOpen(true);
      return;
    }

    setBusy(true);
    try {
      if (kind === 'close') await closeRoute(route.id);
      else await reopenRoute(route.id);

      toast.success(
        kind === 'close' ? (isReview?'Conferência concluída.':'Rota finalizada.') : 'Rota reaberta para conferência.',
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Não foi possível atualizar a rota.',
      );
    } finally {
      setBusy(false);
    }
  };

  const confirmStartRoute = async (signature:string) => {
    if (busy) return false;

    setBusy(true);

    try {
      await startRoute(route.id,signature);
      setDepartureChecklistOpen(false);

      toast.success('Rota iniciada.', {
        description:
          'Checklist conferido e horário real de saída registrado.',
      });
      return true;
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Não foi possível iniciar a rota.',
      );
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-5 animate-in fade-in duration-300">
      <PageHeader title={route.name} eyebrow="Rota operacional" tone="sky" to="/rotas" backLabel="Voltar às rotas" onBack={() => router.replace(routesReturn,{scroll:false})} globalSearch={false}
        action={<button type="button" onClick={() => router.push(withCurrentOperationalReturnTo(`/rotas/editar?id=${encodeURIComponent(route.id)}${dateSuffix}`,true))} className="flex h-10 w-10 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900 text-zinc-400 active:scale-95" aria-label="Editar rota"><Edit3 size={17} /></button>}/>

      <section
        className={`rounded-[24px] p-4 ${
          state === 'rua'
            ? 'bg-sky-500/[.07]'
            : state === 'finalizada'
              ? 'bg-emerald-500/[.06]'
              : 'bg-zinc-900/70'
        }`}
      >
        <div className="flex items-start gap-3">
          <div
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
              state === 'rua'
                ? 'bg-sky-500/15 text-sky-400'
                : state === 'finalizada'
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-zinc-800 text-zinc-400'
            }`}
          >
            <Bike size={22} />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="font-black text-zinc-100">
                {isReview ? 'Em conferência' : state === 'finalizada'
                  ? 'Finalizada'
                  : state === 'pronta'
                    ? 'Pronta para finalizar'
                    : state === 'rua'
                      ? 'Na rua'
                      : state === 'pronta-saida'
                        ? 'Pronta para sair'
                        : 'Montando'}
              </p>
              <span
                className={`h-2 w-2 rounded-full ${
                  state === 'rua'
                    ? 'bg-sky-400'
                    : state === 'finalizada'
                      ? 'bg-emerald-400'
                      : 'bg-zinc-600'
                }`}
              />
            </div>
            {courier&&route.motoboy_id===courier.id?<button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/motoboys/details?id='+encodeURIComponent(courier.id),true))} className="mt-1 flex min-h-11 items-center gap-1 text-sm font-semibold text-sky-300"><User size={13}/>{route.motoboy_name}<ChevronRight size={13}/></button>:<p className="mt-1 flex items-center gap-1 text-sm text-zinc-500"><User size={13}/>{route.motoboy_name}</p>}
          </div>
        </div>

        <div className="mt-3 border-t border-zinc-800 pt-3 text-xs text-zinc-400">Montagem: {assemblyMember?<button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo(`/equipe?id=${encodeURIComponent(assemblyMember.id)}`,true))} className="min-h-10 font-bold text-sky-300">{assemblyMember.name} <ChevronRight size={12} className="inline"/></button>:<span>{route.assembly_member_name||'Não informada'}</span>}</div>
        <div className="mt-5 grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-3">
          <div className="py-1">
            <Package size={15} className="text-sky-400" />
            <p className="mt-2 text-xl font-black text-zinc-100">
              {completed}/{deliveries.length}
            </p>
            <p className="text-[11px] text-zinc-600">Entregas concluídas</p>
          </div>

          <div className="py-1">
            <Wallet size={15} className="text-emerald-400" />
            <p className="mt-2 whitespace-nowrap text-lg font-black tabular-nums text-emerald-400">
              {isPrivacyMode ? 'R$ •••' : `R$ ${total.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}
            </p>
            {Math.abs(total - customerCharge) > 0.009 && (
              <p className="mt-1 text-[11px] font-bold text-zinc-600">
                Cobrado: {isPrivacyMode ? 'R$ •••' : `R$ ${customerCharge.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}
              </p>
            )}
            <p className="text-[11px] text-zinc-600">Valor dos pedidos</p>
          </div>
        </div>

        <RouteCostLine deliveries={deliveries} driver={courier} hidden={isPrivacyMode} />

        <div className="mt-4">
          <div className="flex items-center justify-between text-[11px] font-bold">
            <span className="text-zinc-500">Progresso da rota</span>
            <span className={pending ? 'text-amber-400' : 'text-emerald-400'}>
              {pending
                ? `${pending} pendente${pending === 1 ? '' : 's'}`
                : state === 'finalizada'
                  ? 'Finalizada'
                  : deliveries.length > 0
                    ? 'Pronta para finalizar'
                    : 'Sem entregas'}
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-zinc-800">
            <div
              className={`h-full rounded-full ${
                state === 'finalizada' ? 'bg-emerald-500' : 'bg-sky-500'
              }`}
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </section>

      <ContextualAssistantCard scope="rota" signals={[...stageSignals, ...sameAddress.signals]} onAction={target => {
        if (target === 'mesmo-endereco') { router.push(withCurrentOperationalReturnTo(`/entregas/details?id=${encodeURIComponent(sameAddress.deliveryId || '')}`, true)); return; }
        if (target === 'saida') { setDepartureChecklistOpen(true); return; }
        document.getElementById('paradas-da-rota')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }} />

      <RouteMoneyPanel deliveries={deliveries} hidden={isPrivacyMode} />

      <RouteOperationalMemory routeId={route.id} />

      <section className="border-b border-zinc-800 px-1 py-3">
        <div className="flex items-center gap-2">
          <Clock3 size={15} className="text-zinc-500" />
          <h2 className="font-black text-zinc-200">Linha do tempo</h2>
        </div>

        <div className="mt-4 divide-y divide-zinc-800/80">
          <TimelineRow
            label="Criada"
            value={fmt(route.created_at)}
          />
          {route.departure_ready_at && <TimelineRow
            label="Rota conferida para saída"
            value={fmt(route.departure_ready_at)}
          />}
          {route.departure_ready_revoked_at && <TimelineRow
            label="Conferência desfeita"
            value={fmt(route.departure_ready_revoked_at)}
          />}
          <TimelineRow
            label="Saída real"
            value={fmt(route.started_at, route.departure_time)}
          />
          <TimelineRow label="Encerrada" value={fmt(route.end_time)} />
          {route.reopened_at && (
            <TimelineRow label="Reaberta para correções" value={fmt(route.reopened_at)} />
          )}
        </div>
      </section>

      <section id="paradas-da-rota">
        <div className="mb-3 flex items-end justify-between">
          <div>
            <p className="text-[11px] font-black text-zinc-600">
              Sequência
            </p>
            <h2 className="mt-1 font-heading text-base font-black text-zinc-100">
              Paradas da rota
            </h2>
          </div>
          <span className="text-[11px] font-black text-zinc-600">
            {deliveries.length} pedido{deliveries.length === 1 ? '' : 's'} · {totalStops} parada{totalStops === 1 ? '' : 's'}{state === 'finalizada' && visibleStops === 0 ? ' · recolhida' : ''}
          </span>
        </div>

        {returnedCount > 0 && <button type="button" onClick={() => router.push(withCurrentOperationalReturnTo('/entregas/retornos', true))} className="mb-2 flex min-h-11 w-full items-center justify-between rounded-xl border border-amber-500/25 bg-amber-500/[.07] px-3 text-xs font-bold text-amber-200">
          <span>{returnedCount} {returnedCount === 1 ? 'pedido voltou à loja' : 'pedidos voltaram à loja'}</span><span>Replanejar ›</span>
        </button>}

        <RouteOrganizeEntry route={route} deliveries={deliveries} />

        <div className="space-y-2">
          {visibleStopGroups.map((stop, index) => {
            const allDone = stop.pending.length === 0;
            const main = stop.representative;
            return (
              <section
                key={stop.key}
                className={`overflow-hidden rounded-2xl border ${
                  allDone
                    ? 'border-emerald-500/20 bg-emerald-500/[.025]'
                    : 'border-zinc-800 bg-zinc-900/45'
                }`}
              >
                <div
                  role={stop.deliveries.length === 1 ? 'link' : undefined}
                  tabIndex={stop.deliveries.length === 1 ? 0 : undefined}
                  aria-label={stop.deliveries.length === 1 ? 'Abrir ficha do pedido desta parada' : undefined}
                  onClick={() => { if (stop.deliveries.length === 1) router.push(withCurrentOperationalReturnTo(`/entregas/details?id=${encodeURIComponent(main.id)}${dateSuffix}`,true)); }}
                  onKeyDown={(event) => { if (stop.deliveries.length === 1 && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); router.push(withCurrentOperationalReturnTo(`/entregas/details?id=${encodeURIComponent(main.id)}${dateSuffix}`,true)); } }}
                  className={`flex items-center gap-3 px-3 py-3 ${stop.deliveries.length === 1 ? 'cursor-pointer active:bg-zinc-800/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400' : ''}`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-black ${
                      allDone ? 'bg-emerald-500/10 text-emerald-400' : 'bg-zinc-800 text-zinc-200'
                    }`}
                  >
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-black text-zinc-200">
                      {stop.deliveries.every(item => item.customer_id === main.customer_id) ? deliveryCustomerDisplayName(main, getCustomerById(main.customer_id)?.name) : `Parada ${index + 1}`}
                      {stop.deliveries.length > 1 && (
                        <span className="ml-2 text-[11px] font-semibold text-zinc-500">
                          {stop.deliveries.length} {stop.deliveries.length===1?'pedido':'pedidos'}
                        </span>
                      )}
                    </p>
                    <p className="mt-1 line-clamp-2 break-words text-[11px] leading-snug text-zinc-500">
                      <MapPin size={10} className="mr-1 inline" />
                      {main.address_string || 'Endereço não informado'}
                    </p>
                    {!allDone && <div className="mt-1"><StopFinanceLine deliveries={stop.deliveries} privacy={isPrivacyMode} /></div>}
                    {stop.pending.map(item => redeliveryCardNote(item, Boolean(routeStartedAt))).filter(Boolean).slice(0, 1).map(note => <p key="retry" data-redelivery-note className="mt-1 text-[11px] font-semibold text-amber-300">{note!.title}{note!.location ? ' · localização atualizada' : ''}</p>)}
                  </div>
                  {allDone ? (
                    <CheckCircle2 size={18} className="shrink-0 text-emerald-400" aria-label="Parada concluída" />
                  ) : (
                    <span className="text-[11px] font-bold text-amber-400">
                      {stop.pending.length} pendente{stop.pending.length === 1 ? '' : 's'}
                    </span>
                  )}
                </div>

                {(() => {
                  const suggestion = suggestedVisits.find(item => stop.pending.some(d => d.id === item.ids[0]));
                  const visit = stop.deliveries.find(d => d.visit_group_id)?.visit_group_id;
                  const members = visit ? deliveries.filter(d => d.visit_group_id === visit) : [];
                  if (!suggestion && members.length < 2) return null;
                  return <div data-dfl-visit className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/70 px-3 py-2 text-xs">
                    <span className="min-w-0 text-sky-300">{suggestion ? `Mesmo prédio em ${suggestion.stops} ${suggestion.stops === 1 ? 'parada' : 'paradas'}` : `Mesma visita · ${members.length} ${members.length === 1 ? 'pedido' : 'pedidos'}`}</span>
                    <button type="button" disabled={busy} onClick={() => void (suggestion ? setVisit(suggestion.ids, suggestion.groupId) : setVisit(members.map(d => d.id), ''))}
                      className="min-h-11 rounded-xl px-3 font-bold text-sky-300 underline-offset-4 active:underline disabled:opacity-50">{suggestion ? 'Juntar na mesma visita' : 'Desfazer'}</button>
                  </div>;
                })()}
                <div className="border-t border-zinc-800/70 px-2 pb-2">
                  {stop.deliveries.length > 1 && <p className="px-2 pt-2 text-[11px] font-semibold text-sky-300">Vários pedidos na parada: escolha abaixo qual ficha abrir.</p>}
                  {stop.deliveries.map((delivery) => (
                    <Link
                      key={delivery.id}
                      href={withOperationalReturnTo(`/entregas/details?id=${encodeURIComponent(delivery.id)}${dateSuffix}`,`/rotas/details?${params.toString()}`)}
                      onClick={()=>{withCurrentOperationalReturnTo(`/entregas/details?id=${encodeURIComponent(delivery.id)}${dateSuffix}`,true);}}
                      className="flex min-h-11 w-full items-center gap-3 rounded-xl px-2 py-2 text-left active:bg-zinc-800/60"
                      aria-label={`Abrir detalhes de ${delivery.customer_name || `pedido ${delivery.order_id || delivery.ifood_id || delivery.external_order_id || delivery.id}`}`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="break-words text-xs font-semibold leading-snug text-zinc-200">
                          {delivery.customer_name || `Pedido ${delivery.order_id || delivery.ifood_id || delivery.external_order_id?.slice(-8).toUpperCase() || 'sem referência'}`}
                        </p>
                        {(delivery.order_id || delivery.ifood_id || delivery.external_order_id) && (
                           <p className="mt-0.5 break-words text-[11px] text-zinc-500">
                             {delivery.source_system === 'dfl_site' ? `Site #${delivery.external_order_id?.slice(-8).toUpperCase() || delivery.order_id}` : delivery.order_id ? `Pedido #${delivery.order_id}${delivery.ifood_id ? ` · ID iFood ${delivery.ifood_id}` : ''}` : delivery.ifood_id ? `ID iFood ${delivery.ifood_id}` : `Ref. #${delivery.external_order_id?.slice(-8).toUpperCase()}`}
                           </p>
                         )}
                      </div>
                      {delivery.completed ? (
                        <CheckCircle2 size={15} className="shrink-0 text-emerald-400" />
                      ) : (
                        <ChevronRight size={15} className="shrink-0 text-zinc-500" />
                      )}
                    </Link>
                  ))}
                </div>
                {stop.pending.length > 0 && <div className="px-3 pb-2 empty:hidden"><AttemptEntry route={route} deliveries={stop.deliveries} /></div>}
                {route.status === 'aberta' && stop.pending.length > 0 && isSuperadminUid(ownerUid) && (
                  <div className="border-t border-zinc-800/70 px-3 py-2">
                    {stop.completed.length ? (
                      <p className="text-[11px] text-amber-300">Parada parcialmente concluída: preserve os pedidos entregues e revise individualmente antes de transferir.</p>
                    ) : (
                      <>
                        <button type="button" aria-expanded={transferStopKey === stop.key} onClick={() => { setTransferStopKey(v=>v===stop.key?null:stop.key); setTransferTargetId(''); }} className="min-h-10 w-full rounded-xl border border-sky-500/20 bg-sky-500/[.05] px-3 text-left text-xs font-bold text-sky-200">
                          Reatribuir parada · {stop.pending.length} pedido{stop.pending.length===1?'':'s'}
                        </button>
                        {transferStopKey === stop.key && (
                          <div className="mt-2 space-y-2 rounded-xl bg-zinc-950/60 p-2">
                            <p className="text-[11px] leading-relaxed text-zinc-400">Ação do proprietário, auditada no servidor. Não encerra pedidos, não confirma pagamento nem envia aviso de saída.</p>
                            {transferDestinations.map(destination => (
                              <button key={destination.id} type="button" disabled={transferBusy} aria-pressed={transferTargetId === destination.id} onClick={()=>setTransferTargetId(destination.id)} className={`min-h-11 w-full rounded-lg border px-3 text-left text-xs ${transferTargetId===destination.id?'border-sky-400/50 bg-sky-500/10 text-sky-200':'border-zinc-800 text-zinc-300'}`}>
                                {destination.name} · {destination.motoboy_name || 'Sem responsável'}{destination.started_at || destination.departure_time ? ' · na rua' : ' · em montagem'}
                              </button>
                            ))}
                            <button type="button" disabled={transferBusy} aria-pressed={transferTargetId === '__unassign__'} onClick={()=>setTransferTargetId('__unassign__')} className={`min-h-11 w-full rounded-lg border px-3 text-left text-xs ${transferTargetId==='__unassign__'?'border-amber-400/50 bg-amber-500/10 text-amber-200':'border-zinc-800 text-zinc-400'}`}>Retirar da rota · manter pedidos pendentes</button>
                            <button type="button" disabled={transferBusy || !transferTargetId} onClick={()=>void submitStopTransfer(stop,transferTargetId==='__unassign__'?'':transferTargetId)} className="min-h-11 w-full rounded-xl bg-sky-600 px-3 text-xs font-black text-white disabled:opacity-40">
                              {transferBusy?'Confirmando no servidor...':'Confirmar reatribuição'}
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </section>
            );
          })}

          {totalStops > visibleStopGroups.length && (
            <button
              type="button"
              onClick={() => setVisibleStops((count) => Math.min(totalStops, count + 8))}
              className="min-h-11 w-full rounded-2xl border border-zinc-800 bg-zinc-900/60 px-4 py-3 text-xs font-bold text-zinc-200 active:bg-zinc-800"
            >
              {visibleStops === 0 ? `Ver sequência · ${totalStops} parada${totalStops === 1 ? '' : 's'}` : `Mostrar mais ${Math.min(8, totalStops - visibleStopGroups.length)} ${(Math.min(8, totalStops - visibleStopGroups.length))===1?'parada':'paradas'}`}
            </button>
          )}
          {visibleStops > 8 && (
            <button
              type="button"
              onClick={() => setVisibleStops(8)}
              className="min-h-10 w-full rounded-xl px-3 py-2 text-xs font-bold text-zinc-500 active:text-zinc-200"
            >
              Recolher sequência
            </button>
          )}

          {deliveries.length === 0 && returnedCount === 0 && (
            <PremiumEmptyState compact icon={<Package size={22}/>} title="Nenhuma entrega vinculada"/>
          )}
        </div>
      </section>

      {route.status === 'aberta' && !routeStartedAt && (departureReady || departureNeedsReview) && <section aria-label="Estado da conferência" className="space-y-2 rounded-2xl border border-amber-500/25 bg-amber-500/[.045] p-3">
        <div className="flex items-center gap-2 text-sm font-black text-amber-100"><ClipboardCheck size={18}/> {departureReady ? 'Rota conferida' : 'Conferência precisa ser refeita'}</div>
        <p className="text-xs text-zinc-400">{departureReady ? 'Pronta para sair. O horário real será registrado ao iniciar a rota.' : 'Os pedidos ou a sequência mudaram. Confira os itens atuais antes de sair.'}</p>
        {departureReady && <button type="button" disabled={busy}
          onClick={() => void changeDepartureReady(false)}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-amber-500/25 text-xs font-bold text-amber-100 disabled:opacity-35">
          Voltar para montagem
        </button>}
      </section>}
      {route.status === 'fechada' ? (
        <button
          disabled={busy}
          onClick={() => action('reopen')}
          className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-amber-500 font-bold text-zinc-950 shadow-lg shadow-amber-500/20 transition-all active:scale-[0.98] hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500 disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
        >
          <RotateCcw size={18} />
          Reabrir rota
        </button>
      ) : !routeStartedAt ? (
        <PremiumButton
          disabled={busy || deliveries.length === 0}
          onClick={() => action('start')}
          size="lg"
          fullWidth
          icon={<Play size={18} />}
        >
          {deliveries.length === 0 ? 'Adicione entregas para iniciar' : 'Conferir e iniciar rota'}
        </PremiumButton>
      ) : (
        <button
          disabled={busy || pending > 0}
          onClick={() => action('close')}
          className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-emerald-500 font-black text-zinc-950 disabled:opacity-40"
        >
          <CheckCircle2 size={18} />
          {pending > 0
            ? `${pending} entrega${pending === 1 ? '' : 's'} pendente${pending === 1 ? '' : 's'}`
            : isReview ? 'Concluir conferência' : deliveries.length === 0
              ? 'Finalizar rota sem entregas'
              : 'Finalizar rota'}
        </button>
      )}
      {departureChecklistOpen && (
        <RouteDepartureChecklist
          route={route}
          deliveries={deliveries}
          getCustomerById={getCustomerById}
          isPrivacyMode={isPrivacyMode}
          ifoodConfirmationMode={courier?.ifood_confirmation_mode||'store'}
          busy={busy}
          onClose={() => setDepartureChecklistOpen(false)}
          onConfirm={confirmStartRoute}
          onPrepare={signature=>changeDepartureReady(true,signature)}
          onSavePartial={async(expected,receipts)=>{
            if(busy)return false;
            setBusy(true);
            try{
              await saveRouteDepartureTaskDraft(route.id,expected,receipts);
              setDepartureChecklistOpen(false);
              toast.success('Conferência parcial salva. A rota continua em montagem.');
              return true;
            }catch(error){toast.error(error instanceof Error?error.message:'Não foi possível salvar a conferência.');return false;}
            finally{setBusy(false);}
          }}
        />
      )}

    </div>
  );
}

function TimelineRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
      <span className="text-xs font-bold text-zinc-600">{label}</span>
      <span className="text-right text-xs font-bold text-zinc-300">{value}</span>
    </div>
  );
}
