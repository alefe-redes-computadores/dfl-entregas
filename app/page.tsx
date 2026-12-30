'use client';
import { isOpenOrder } from '@/lib/operation/active-orders';
import { LigeiroInsight } from '@/components/assistant/LigeiroNote';
import { OrderSummaryRow } from '@/components/deliveries/OrderSummaryRow';
import { routeContext } from '@/lib/operation/intelligent-route-choice';
import { isRouteDepartureReady } from '@/lib/operation/route-departure-readiness';
import { routeStartedAt } from '@/lib/operational-time';
import { readRememberedRouteId, rememberActiveOperationalRouteId } from '@/lib/route-ui-storage';
import { DeliveryOriginBadge } from '@/components/deliveries/DeliveryOriginBadge';
import { StockPickupRoutes } from '@/components/stock-supplies/StockPickupRoutes';
import { pickupRouteProjection } from '@/lib/operation/stock-freight';
import { ProfileAvatar } from '@/components/customers/ProfileAvatar';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { isAwaitingRedelivery } from '@/lib/operation/return-to-store';

import { useEffect, useMemo, useState } from 'react';
import { withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import { readAccordionFlag, writeAccordionFlag, readVisualLimit, writeVisualLimit, readVisualChoice, writeVisualChoice } from '@/lib/operation/visual-session';
import { OperationalFilterBar } from '@/components/ui/OperationalFilterBar';
import { completedOrderProjection, completedOriginChoices, type CompletedOrigin } from '@/lib/operation/completed-order-projection';
import { temporalTouch } from '@/components/ui/TemporalSelectionSheet';
import { PremiumChoicePicker } from '@/components/ui/PremiumChoicePicker';
import { isFutureScheduledDelivery } from "@/lib/scheduled-delivery";
import { isSyntheticOperationalRoute, routeOperationalDateKey, operationalDateFromKey } from '@/lib/operational-time';
import { dayIndicatorNote, dayOrderIndicators } from '@/lib/operation/day-indicators';
import { operationalRouteIndex, orderOperationalDate, ordersForContext, CONTEXT_ORIGINS, CONTEXT_ORIGIN_LABEL, countContextOrigins } from '@/lib/operation/contextual-orders';
import { selectedShiftContext, currentOpenShift } from '@/lib/operation/shift-context';
import { getMotoboyDayData, routeBelongsToMotoboy } from '@/lib/motoboy-analytics';
import {pendingAdjustmentsForSettlement,settlementAdjustmentSnapshot} from '@/lib/motoboy-settlement-authority';
import { driverSettlementContext } from '@/lib/operation/recorded-settlement';
import { Package, PackageCheck, Eye, EyeOff, Filter, Users, Bike, ShoppingBag, Store, Clock3, CheckCircle2, Search, ChevronDown, UserRound, Wallet, ArrowUpRight, Banknote, QrCode, CreditCard } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { isSuperadminUid } from '@/lib/access/roles';
import { RouteAccordion } from '@/components/home/RouteAccordion';
import { ClosedRoutesSection } from '@/components/home/ClosedRoutesSection';
import type { Route } from '@/types';
import { deliveryChannel, deliveryCustomerDisplayName, externalPlatformDeliveryLabel } from '@/lib/delivery-presentation';
import { getFulfillmentMode, isDeliveryFulfillment } from '@/lib/delivery-mode';
import { firstValidTimestamp, saoPauloDateKey } from '@/lib/reports/time';
import { groupCommercialOriginRows } from '@/lib/reports/commercial-origin-chart';
import { OperationalDemandCard } from '@/components/home/OperationalDemandCard';
import { WeatherCard } from '@/components/home/WeatherCard';
import { OperationalCommandCenter } from '@/components/home/OperationalCommandCenter';
import { BeforeOpening } from '@/components/home/BeforeOpening';
import { dayProgram } from '@/lib/operation/opening';
import { HomeDayState, type HomeDayKind } from '@/components/home/HomeDayState';
import { NativeApkUpdateBanner } from '@/components/updates/NativeApkUpdateBanner';
import { OperationalDatePicker } from '@/components/home/OperationalDatePicker';
import { isPlatformManagedPayment, deliveryEconomicValue, deriveDeliveryPaymentState, platformPaymentLabel } from '@/lib/delivery-finance';
import { isSiteOrderAwaitingHomeReview } from '@/lib/integration/site-order';
import { Segmented } from '@/components/ui/premium/Segmented';
import { EarlierOpenRoutesNotice } from '@/components/routes/EarlierOpenRoutesNotice';

function formatDateLabel(date: Date): string {
  const todayKey = saoPauloDateKey(new Date());
  const dateKey = saoPauloDateKey(date);

  if (dateKey === todayKey) return 'Hoje';

  return date.toLocaleDateString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });
}

function operationalKey(...values: Parameters<typeof firstValidTimestamp>): string | null {
  const timestamp = firstValidTimestamp(...values);
  return timestamp ? saoPauloDateKey(timestamp) : null;
}

const completedReviewChoices=['all','check'] as const;
type CompletedReview=typeof completedReviewChoices[number];

export default function HomePage() {
  const router = useRouter();
  const routes = useAppStore((state) => state.routes);
  const deliveries = useAppStore((state) => state.deliveries);
  const motoboys = useAppStore((state) => state.motoboys);
  const customers = useAppStore((state) => state.customers);
  const isOwner = useAppStore((state) => isSuperadminUid(state.user?.uid));
  const selectedDate = useAppStore((state) => state.selectedDate);
  const goToPreviousDay = useAppStore((state) => state.goToPreviousDay);
  const goToNextDay = useAppStore((state) => state.goToNextDay);
  const setSelectedDate = useAppStore((state) => state.setSelectedDate);

  const isPrivacyMode = useAppStore((state) => state.isPrivacyMode);
  const togglePrivacyMode = useAppStore((state) => state.togglePrivacyMode);

  const [globalMotoboy, setGlobalMotoboy] = useState<string | null>(null);
  const [homeFilterReady,setHomeFilterReady]=useState(false);
  useEffect(()=>{try{const saved=window.sessionStorage.getItem('dfl:r85:home:motoboy-id');if(saved)setGlobalMotoboy(saved);}catch{}setHomeFilterReady(true);},[]);
  useEffect(()=>{if(!homeFilterReady)return;try{if(globalMotoboy)window.sessionStorage.setItem('dfl:r85:home:motoboy-id',globalMotoboy);else window.sessionStorage.removeItem('dfl:r85:home:motoboy-id');}catch{}},[homeFilterReady,globalMotoboy]);
  const [directOriginsOpen,setDirectOriginsOpen]=useState(false);
  // R154_R2_ROUTE_FOCUS: compactacao voluntaria, nenhuma rota fica oculta sem acao explicita.
  const [compactOpenRoutes, setCompactOpenRoutes] = useState(false);
  // R90: balcão/retirada/99Food não montam dezenas de cards numa só pintura.
  // Os totais e a contabilidade continuam usando TODOS os pedidos do período.
  const [storeOrdersVisibleLimit, setStoreOrdersVisibleLimit] = useState(8);
  const [storeOrdersOpen, setStoreOrdersOpen] = useState(true);
  // Concluídos não disputam a área operacional e não montam cards até abrir.
  const [completedStoreOrdersOpen, setCompletedStoreOrdersOpen] = useState(false);
  const [completedStoreOrdersVisibleLimit, setCompletedStoreOrdersVisibleLimit] = useState(5);
  const [completedOrigin,setCompletedOrigin]=useState<CompletedOrigin>('all');
  const [completedReview,setCompletedReview]=useState<CompletedReview>('all');
  const completedFilterOwner=useAppStore(s=>s.user?.uid);

  const selectedDateKey = saoPauloDateKey(selectedDate);
  const stockSupplies=useAppStore(state=>state.stockSupplies);
  const todayKey=saoPauloDateKey(new Date());
  const todaySelected=selectedDateKey===todayKey;
  const settings=useAppStore(state=>state.storeSettings);
  const shiftContext=selectedShiftContext(settings,selectedDateKey,todayKey);
  const activeShift=currentOpenShift(settings,new Date());
  const otherShift=Boolean(activeShift&&activeShift.date!==selectedDateKey);
  const liveContext=shiftContext.state==='open'||(todaySelected&&!otherShift&&shiftContext.state!=='closed');
  const canActCurrent=(todaySelected&&!otherShift)||shiftContext.state==='open';
  const [distribution,setDistribution]=useState<'modality'|'origin'>('modality');
  const [distributionOpen,setDistributionOpen]=useState(false);
  const orderHref=(extra:Record<string,string>={})=>withCurrentOperationalReturnTo('/entregas?'+new URLSearchParams({date:selectedDateKey,status:'validas',...(globalMotoboy?{motoboy:globalMotoboy}:{}),...extra}).toString(),true);
  const pickupRows=useMemo(()=>stockSupplies.map(pickupRouteProjection).filter((row):row is NonNullable<typeof row>=>Boolean(row&&row.date===selectedDateKey&&(!globalMotoboy||row.motoboyId===globalMotoboy))),[stockSupplies,selectedDateKey,globalMotoboy]);
  const homeVisualScope = `home:${selectedDateKey}:${globalMotoboy || 'all'}`;
  const completedFilterKey=completedFilterOwner?`${homeVisualScope}:${completedFilterOwner}:closed-filter`:'';
  const completedOriginKey=completedFilterKey?completedFilterKey+':origin':'';
  const completedReviewKey=completedFilterKey?completedFilterKey+':review':'';
  useEffect(()=>{setCompletedOrigin(readVisualChoice(completedOriginKey,completedOriginChoices,'all'));setCompletedReview(readVisualChoice(completedReviewKey,completedReviewChoices,'all'));},[completedOriginKey,completedReviewKey]);
  const changeCompletedOrigin=(next:CompletedOrigin)=>{setCompletedOrigin(next);writeVisualChoice(completedOriginKey,completedOriginChoices,next);};
  const changeCompletedReview=(next:CompletedReview)=>{setCompletedReview(next);writeVisualChoice(completedReviewKey,completedReviewChoices,next);};
  const selectedMotoboy = motoboys.find(item=>item.id===globalMotoboy);
  const operationalExpenses=useAppStore(state=>state.operationalExpenses);
  const motoboyAdjustments=useAppStore(state=>state.motoboyAdjustments);
  const driverSettlement=useMemo(()=>isOwner&&selectedMotoboy?driverSettlementContext(operationalExpenses,motoboyAdjustments,selectedMotoboy.id,selectedDateKey,selectedMotoboy):null,[isOwner,selectedMotoboy,selectedDateKey,operationalExpenses,motoboyAdjustments]);

  /*
   * Tomografia operacional da Home.
   * Antes cada render percorria routes/deliveries muitas vezes,
   * inclusive ao apenas tocar no filtro ou no modo privacidade.
   */
  const homeOperation = useMemo(() => {
    const datesWithOperation = new Set<string>();
    const routeIndex=operationalRouteIndex(routes);
    const baseRoutesDoDia: Route[] = [];
    // Guarda timestamps por objeto: IDs legados duplicados não colidem.
    const routeTimes = new Map<Route, number>();

    for (const route of routes) {
      // Rotas virtuais de recuperação não são uma operação real na Home.
      // Pedidos órfãos permanecem no store e na Caixa para correção de vínculo.
      if (isSyntheticOperationalRoute(route.id)) continue;

      const routeTimestamp = firstValidTimestamp(
        route.created_at,
        route.started_at,
        route.departure_time,
      );
      const key = routeOperationalDateKey(route);

      if (key) {
        datesWithOperation.add(key);

        if (key === selectedDateKey) {
          baseRoutesDoDia.push(route);
          routeTimes.set(route, routeTimestamp?.getTime()??Number.MAX_SAFE_INTEGER);
        }
      }
    }

    for(const delivery of deliveries){const key=orderOperationalDate(delivery,routeIndex);if(key)datesWithOperation.add(key);}
    const ordersDoDia=ordersForContext(deliveries,routeIndex,selectedDateKey,globalMotoboy);
    // Rota antiga identificada só pelo nome também é do entregador: mesma regra do acerto, para não zerar o resumo.
    const filteredDriver=motoboys.find(item=>item.id===globalMotoboy);
    let routesDoDia = globalMotoboy ? baseRoutesDoDia.filter(route=>filteredDriver?routeBelongsToMotoboy(route,filteredDriver):route.motoboy_id===globalMotoboy) : [...baseRoutesDoDia];

    // Já calculamos as datas durante o recorte do dia; não repetir
    // parseTimestamp em cada comparação da ordenação.
    routesDoDia.sort((a, b) =>
      (routeTimes.get(a) ?? Number.MAX_SAFE_INTEGER) -
      (routeTimes.get(b) ?? Number.MAX_SAFE_INTEGER)
    );

    const deliveriesDoDia=ordersDoDia.filter(delivery=>!isCancelledSiteDelivery(delivery)&&isDeliveryFulfillment(delivery));

    const operationalDeliveriesDoDia = deliveriesDoDia.filter(
      (delivery) =>
        !isCancelledSiteDelivery(delivery) &&
        !delivery.operational_dismissed_at &&
        (!isFutureScheduledDelivery(delivery) ||
          (!delivery.route_id && isSiteOrderAwaitingHomeReview(delivery))),
    );
    // R66: pedidos sem rota sao pendencias da Caixa, NAO rotas virtuais.
    // Ligacoes quebradas tambem sao diagnosticadas separadamente na Home.

    const deliveriesByRoute = new Map<string, typeof deliveriesDoDia>();

    for (const delivery of deliveriesDoDia) {
      if (!delivery.route_id) continue;

      const bucket =
        deliveriesByRoute.get(delivery.route_id) || [];

      bucket.push(delivery);
      deliveriesByRoute.set(
        delivery.route_id,
        bucket,
      );
    }

    const totalEntregas = deliveriesDoDia.length;
    const pendingDeliveries =
      deliveriesDoDia.filter(isOpenOrder).length;

    const completedDeliveries = deliveriesDoDia.filter(delivery => delivery.completed === true).length;

    const storeOrdersDoDia = (globalMotoboy ? [] : ordersDoDia)
      .filter(
        (order) =>
          !isCancelledSiteDelivery(order) &&
          !isDeliveryFulfillment(order),
      )
      .sort((a, b) => {
        const aDate = firstValidTimestamp(
          a.created_at,
          a.createdAt,
        );

        const bDate = firstValidTimestamp(
          b.created_at,
          b.createdAt,
        );

        return (
          (aDate?.getTime() ?? 0) -
          (bDate?.getTime() ?? 0)
        );
      });

    const pickupCount =
      storeOrdersDoDia.filter(
        (order) =>
          getFulfillmentMode(order) === 'pickup',
      ).length;

    const counterCount =
      storeOrdersDoDia.filter(
        (order) =>
          getFulfillmentMode(order) === 'counter',
      ).length;
    const platformCount = storeOrdersDoDia.filter(
      (order) => getFulfillmentMode(order) === 'external_delivery',
    ).length;

    const faturamentoTotal = ordersDoDia.reduce(
      (acc, order) => acc + (isCancelledSiteDelivery(order) ? 0 : deliveryEconomicValue(order)),
      0,
    );

    const prepared=new Set<string>();
    const openRoutes = routeContext(routesDoDia,r=>{
      if(!isRouteDepartureReady(r,deliveriesByRoute.get(r.id)||[]))return false;
      prepared.add(r.id);return true;
    },readRememberedRouteId());
    // Ignore list order, timestamps and listener refreshes. Only operational transitions reset overrides.
    const routeContextKey=JSON.stringify([selectedDateKey,globalMotoboy,openRoutes.map(r=>JSON.stringify([r.id,routeStartedAt(r)?2:prepared.has(r.id)?1:0])).sort()]);

    const closedRoutes = routesDoDia.filter(
      (route) => route.status === 'fechada',
    );

    const readyRoutes = openRoutes.filter((route) => {
      if (
        route.id === 'rota-resgate-recuperada' ||
        route.id === 'rota-aguardando-vinculo' ||
        route.id === 'rota-site-aguardando-confirmacao'
      ) {
        return false;
      }

      const linked =
        deliveriesByRoute.get(route.id) || [];

      return (
        linked.length > 0 &&
        linked.every(
          (delivery) =>
            delivery.completed === true || isAwaitingRedelivery(delivery),
        )
      );
    });

    const activeMotoboyIds = new Set(baseRoutesDoDia.map(route=>route.motoboy_id).filter(Boolean));
    for(const supply of stockSupplies){const row=pickupRouteProjection(supply);if(!row)continue;datesWithOperation.add(row.date);if(row.date===selectedDateKey)activeMotoboyIds.add(row.motoboyId);}
    const activeMotoboysToday=motoboys.filter(person=>activeMotoboyIds.has(person.id));

    return {
      datesWithOperation,
      routesDoDia,
      ordersDoDia,
      deliveriesDoDia,
      totalEntregas,
      pendingDeliveries,
      completedDeliveries,
      storeOrdersDoDia,
      pickupCount,
      counterCount,
      platformCount,
      faturamentoTotal,
      openRoutes,routeContextKey,
      closedRoutes,
      readyRoutes,
      activeMotoboysToday,
    };
  }, [
    deliveries,
    globalMotoboy,
    motoboys,
    routes,
    selectedDate,
    selectedDateKey,
    stockSupplies,
  ]);

  const {
    datesWithOperation,
    routesDoDia,
    ordersDoDia,
    deliveriesDoDia,
    totalEntregas,
    pendingDeliveries,
    completedDeliveries,
    storeOrdersDoDia,
    pickupCount,
    counterCount,
    platformCount,
    faturamentoTotal,
    openRoutes,routeContextKey,
    closedRoutes,
    readyRoutes,
    activeMotoboysToday,
  } = homeOperation;

  const preferredId=openRoutes[0]?.id;
  useEffect(()=>{
    if(liveContext&&todaySelected&&preferredId)rememberActiveOperationalRouteId(preferredId);
  },[liveContext,todaySelected,preferredId,routeContextKey]);
  const driverDay=useMemo(()=>selectedMotoboy?getMotoboyDayData(selectedMotoboy,selectedDateKey,routesDoDia.filter(r=>routeBelongsToMotoboy(r,selectedMotoboy)),deliveries,settlementAdjustmentSnapshot(pendingAdjustmentsForSettlement(motoboyAdjustments,selectedMotoboy.id,selectedDateKey))):null,[selectedMotoboy,selectedDateKey,routesDoDia,deliveries,motoboyAdjustments]);

  // A classificação é exclusivamente visual: o fechamento físico não comprova pagamento.
  const pendingStoreOrders = useMemo(
    () => storeOrdersDoDia.filter((order) => !order.completed),
    [storeOrdersDoDia],
  );
  const completedStoreOrders = useMemo(
    () => storeOrdersDoDia.filter((order) => order.completed),
    [storeOrdersDoDia],
  );
  const completedProjection=useMemo(()=>completedOrderProjection(completedStoreOrders,completedOrigin,completedReview==='check'),[completedStoreOrders,completedOrigin,completedReview]);
  // Mais recentes primeiro; a projeção continua sendo a autoridade do universo.
  const visibleCompletedOrders=useMemo(()=>{const at=(order:{completed_at?:string;created_at?:string|number})=>Date.parse(String(order.completed_at||order.created_at||''))||0;return [...completedProjection.visible].sort((a,b)=>at(b)-at(a));},[completedProjection]);
  // Plataforma recebe por fora; aqui só o que a loja precisa conferir na entrega.
  const storePaymentsToCheck = pendingStoreOrders.filter((order) => !order.completed && !isPlatformManagedPayment(order) && deriveDeliveryPaymentState(order) !== 'paid');
  const pendingPickupCount = pendingStoreOrders.filter((order) => getFulfillmentMode(order) === 'pickup').length;
  const pendingCounterCount = pendingStoreOrders.filter((order) => getFulfillmentMode(order) === 'counter').length;
  const platformCounts = (['ifood','food99','keeta','site','store','unknown'] as const).map(channel=>({
    channel, count:pendingStoreOrders.filter(order=>getFulfillmentMode(order)==='external_delivery'&&deliveryChannel(order)===channel).length
  })).filter(item=>item.count>0);
  const platformNames={ifood:'iFood',food99:'99Food',keeta:'Keeta',site:'Site',store:'Loja',whatsapp:'WhatsApp',unknown:'Origem não informada'};
  const channelTone={ifood:'border-red-500/25 bg-red-500/10 text-red-300',food99:'border-amber-400/25 bg-amber-400/10 text-amber-300',keeta:'border-keeta/25 bg-keeta/10 text-keeta-soft',site:'border-sky-500/25 bg-sky-500/10 text-sky-300',store:'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',whatsapp:'border-green-500/25 bg-green-500/10 text-green-300',unknown:'border-zinc-700 bg-zinc-800 text-zinc-300'};
  const platformDeliveryLabel=externalPlatformDeliveryLabel;

  // Ao mudar o dia, não manter filtro invisível de motoboy sem operação.
  useEffect(() => {
    if (globalMotoboy && !activeMotoboysToday.some((motoboy) => motoboy.id === globalMotoboy)) {
      setGlobalMotoboy(null);
    }
  }, [activeMotoboysToday, globalMotoboy]);

  useEffect(() => {
    setStoreOrdersVisibleLimit(readVisualLimit(`${homeVisualScope}:store-limit`,8));
    setCompletedStoreOrdersVisibleLimit(readVisualLimit(`${homeVisualScope}:completed-limit`,5));
    setDistributionOpen(readAccordionFlag(homeVisualScope+':distribution')??false);setDirectOriginsOpen(readAccordionFlag(`${homeVisualScope}:direct-origins`) ?? false);
    setStoreOrdersOpen(readAccordionFlag(`home:store:${selectedDateKey}`) ?? true);
    setCompletedStoreOrdersOpen(readAccordionFlag(`home:completed:${selectedDateKey}`) ?? false);
    setCompactOpenRoutes(readAccordionFlag(`${homeVisualScope}:compact`) ?? false);
  }, [selectedDateKey, homeVisualScope]);

  // A logística continua por data da rota; a visão de pedidos acrescenta as
  // modalidades da loja da mesma data, sem duplicar uma entrega por canal.
  const totalPedidos = totalEntregas + pickupCount + counterCount + platformCount;
  // Mesmo universo do Ligeiro: retirado da operação não é pendente, e o que fica fora dos Relatórios é dito.
  const dayCounts = useMemo(()=>dayOrderIndicators(ordersDoDia,customers),[ordersDoDia,customers]);
  const pendingOrders = dayCounts.pending;
  const completedOrders = completedDeliveries + completedStoreOrders.length;
  const dayNote = dayIndicatorNote(dayCounts);
  const distributionOrders=useMemo(()=>ordersDoDia.filter(o=>!isCancelledSiteDelivery(o)&&(liveContext||o.completed===true)),[ordersDoDia,liveContext]);
  const originCounts=useMemo(()=>countContextOrigins(distributionOrders),[distributionOrders]);
  const groupedOrigins=useMemo(()=>groupCommercialOriginRows(CONTEXT_ORIGINS.map(origin=>({origin,count:originCounts[origin],total:0}))),[originCounts]);
  const modeCounts=useMemo(()=>{const counts={delivery:0,pickup:0,counter:0,external_delivery:0};for(const order of distributionOrders)counts[getFulfillmentMode(order)]++;return counts;},[distributionOrders]);
  const distributionShare=(count:number)=>distributionOrders.length?Math.min(100,count/distributionOrders.length*100):0;
  const originBarTone:Record<string,string>={ifood:'bg-rose-500',food99:'bg-amber-400',keeta:'bg-keeta',site:'bg-sky-400',loja:'bg-emerald-400',whatsapp:'bg-green-400',unknown:'bg-zinc-500',dfl:'bg-emerald-400'};
  const summaryValue=liveContext?faturamentoTotal:distributionOrders.reduce((sum,o)=>sum+deliveryEconomicValue(o),0);
  const summaryStatus=liveContext?'validas':'concluidas';
  const hasOperationSummary =
    totalPedidos > 0 ||
    openRoutes.length > 0 ||
    faturamentoTotal > 0;

  // Só afirma "em dia" com tudo concluído, nada aberto (nem de outros dias) e dados confirmados.
  const syncError=useAppStore(state=>state.syncError);
  const isSyncing=useAppStore(state=>state.isSyncing);
  const anyOpenRoute=useAppStore(state=>state.routes.some(route=>route.status==='aberta'&&!isSyntheticOperationalRoute(route.id)));
  const quietDay=todaySelected&&liveContext&&!globalMotoboy&&pendingOrders===0&&!anyOpenRoute&&pickupRows.length===0;
  const dayKind:HomeDayKind|null=!quietDay?null:syncError?'unconfirmed':completedOrders>0?'done':isSyncing?'syncing':shiftContext.state==='open'?'waiting':'empty';
  const lastCompletedAt=dayKind==='done'?Math.max(0,...ordersDoDia.map(order=>order.completed?Date.parse(order.completed_at||'')||0:0)):0;
  // Desenho 01: sem pedido hoje e loja fora do expediente, o dono vê a Home de preparação. O que ficou aberto de outros dias aparece dentro dela.
  const futureSelected=selectedDateKey>todayKey;
  const ownerIdle=isOwner&&(todaySelected||futureSelected)&&!globalMotoboy&&pendingOrders===0&&completedOrders===0&&pickupRows.length===0&&shiftContext.state!=='open'&&!syncError&&!isSyncing&&!routesDoDia.some(route=>route.status==='aberta'&&!isSyntheticOperationalRoute(route.id));
  const dayState=ownerIdle?<BeforeOpening date={selectedDateKey}/>:dayKind?<HomeDayState kind={dayKind} note={lastCompletedAt?`Último pedido concluído às ${new Date(lastCompletedAt).toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'})}.`:undefined}/>:null;
  const teamFilter=activeMotoboysToday.length>0&&(
        <div className={`flex min-h-12 items-center gap-2 px-2 ${globalMotoboy ? 'border-b border-emerald-500/50' : ''}`}>
          <Users size={15} className={globalMotoboy ? 'shrink-0 text-emerald-300' : 'shrink-0 text-zinc-400'}/>
          <span className="shrink-0 text-[11px] font-bold text-zinc-400">Equipe</span>
          <PremiumChoicePicker compact label="Filtrar por motoboy" sheetTitle="Selecionar equipe" sheetIcon={Users} value={globalMotoboy || ''} onChange={value => setGlobalMotoboy(value || null)} options={[{ value: '', label: 'Toda a equipe', description: 'Visão geral da operação', icon: Users, iconClass: 'text-emerald-300' }, ...activeMotoboysToday.map(m => ({ value: m.id, label: m.name, description: 'Atividade individual', icon: m.internal_owner_verified ? UserRound : Bike, iconClass: m.internal_owner_verified ? 'text-amber-300' : 'text-sky-300' }))]}/>
        </div>
      );

  const formatOrderTime = (
    order: (typeof ordersDoDia)[number],
  ) => {
    const timestamp = firstValidTimestamp(
      order.created_at,
      order.createdAt,
    );

    return timestamp
      ? timestamp.toLocaleTimeString('pt-BR', {
          timeZone: 'America/Sao_Paulo',
          hour: '2-digit',
          minute: '2-digit',
        })
      : '--:--';
  };

  const operationSummary = hasOperationSummary ? (
      <section className="space-y-3 border-t border-zinc-800/70 px-1 pt-4">
        <div className="flex items-end justify-between gap-3 px-1">
          <div>
            <h2 className="font-heading text-base font-black text-zinc-100">Desempenho</h2>
          </div>
          <Link href="/relatorios" className="inline-flex min-h-11 items-center text-[11px] font-bold text-emerald-300">Ver relatórios</Link>
        </div>
        {/* DE11: resumo proporcional; o detalhe fica sob demanda e nos Relatórios. */}
        <div role="group" aria-label="Período da visão" className="flex gap-1 px-1">
          <span aria-current="true" className="grid min-h-11 min-w-16 place-items-center rounded-full bg-white/10 px-3 text-xs font-bold text-zinc-50">Hoje</span>
          {([['7d','7 dias'],['30d','30 dias']] as const).map(([key,label])=><Link key={key} href={'/relatorios?periodo='+key} className="grid min-h-11 min-w-16 place-items-center rounded-full px-3 text-xs font-bold text-zinc-400 active:bg-white/5">{label}</Link>)}
        </div>
        <div className="flex items-end justify-between gap-3 px-1">
          <div className="min-w-0">
            <p className="flex items-center gap-1 text-[11px] font-semibold text-zinc-400">{globalMotoboy?'Valor transportado':liveContext?'Valor dos pedidos':'Valor dos concluídos'}
              <button type="button" onClick={togglePrivacyMode} aria-label={isPrivacyMode ? 'Mostrar valor dos pedidos' : 'Ocultar valor dos pedidos'} className="grid h-11 w-11 place-items-center text-zinc-500 active:scale-90">{isPrivacyMode ? <EyeOff size={14} /> : <Eye size={14} />}</button>
            </p>
            <p className="whitespace-nowrap font-heading text-2xl font-black leading-none tabular-nums text-emerald-300">{isPrivacyMode ? 'R$ •••' : `R$ ${summaryValue.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</p>
          </div>
          <Link href={orderHref({status:summaryStatus})} className="min-h-11 shrink-0 text-right">
            <p className="font-heading text-2xl font-black leading-none tabular-nums text-zinc-50">{liveContext?totalPedidos:completedOrders}</p>
            <p className="mt-1 text-[11px] font-semibold text-zinc-400">{liveContext?'Pedidos do dia':'Concluídos no dia'}</p>
          </Link>
        </div>
        {completedOrders+pendingOrders>0&&<div className="space-y-1 px-1">
          <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800"><div className="h-full rounded-full bg-emerald-400" style={{width:`${(completedOrders/(completedOrders+pendingOrders))*100}%`}}/></div>
          <p className="flex justify-between gap-2 text-[11px] font-semibold"><span className="text-emerald-300">{completedOrders} {completedOrders===1?'concluído':'concluídos'}</span><span className={pendingOrders>0?'text-amber-300':'text-zinc-400'}>{pendingOrders > 0 ? `${pendingOrders} ${pendingOrders===1?'pendente':'pendentes'}` : 'Pedidos em dia'}</span></p>
          {dayNote&&<p data-day-scope className="text-[11px] text-zinc-400">{dayNote}</p>}
        </div>}
        <Link href={withCurrentOperationalReturnTo('/rotas?'+new URLSearchParams({date:selectedDateKey,filter:liveContext&&openRoutes.length?'abertas':'finalizadas',...(globalMotoboy?{motoboy:globalMotoboy}:{})}).toString(),true)} className="flex min-h-11 items-center justify-between gap-2 border-t border-zinc-800/70 px-1 text-xs font-semibold text-zinc-300">
          <span><b className="tabular-nums text-zinc-50">{liveContext&&openRoutes.length?openRoutes.length:closedRoutes.length}</b> {liveContext&&openRoutes.length?(openRoutes.length===1?'Rota aberta':'Rotas abertas'):closedRoutes.length===1?'Rota finalizada':'Rotas finalizadas'} neste dia</span><span aria-hidden="true">›</span>
        </Link>
        <div className="border-t border-zinc-800/70 px-1" aria-label="Distribuição dos pedidos">
          <button type="button" aria-expanded={distributionOpen} onClick={()=>{const next=!distributionOpen;setDistributionOpen(next);writeAccordionFlag(homeVisualScope+':distribution',next);}} className="flex min-h-11 w-full items-center justify-between gap-2 text-left text-xs font-black text-zinc-200">{distribution==='modality'?'Pedidos por modalidade':'Pedidos por origem'}<ChevronDown size={15} className={distributionOpen?'rotate-180':''}/></button>
          {distributionOpen&&<><Segmented className="mt-1" label="Distribuir pedidos" value={distribution} onChange={setDistribution} items={[{value:'modality',label:'Por modalidade'},{value:'origin',label:'Por origem'}]}/>
          {distributionOrders.length===0?<p className="px-1 py-3 text-xs text-zinc-400">Nenhum pedido neste recorte.</p>:<div className="mt-2 divide-y divide-zinc-800/70">
            {distribution==='origin'?<>
              {groupedOrigins.others.filter(row=>row.origin!=='unknown'||row.count>0).map(row=>{const origin=row.origin as 'ifood'|'food99'|'keeta'|'unknown';return <Link key={origin} href={orderHref({origin,status:summaryStatus})} className="flex min-h-12 items-center gap-2.5 py-1.5"><DeliveryOriginBadge channel={origin} size="compact"/><span className="min-w-0 flex-1"><span className="block text-xs font-semibold text-zinc-200">{CONTEXT_ORIGIN_LABEL[origin]}</span><span className="mt-1.5 block h-1.5 rounded-full bg-zinc-800"><span className={'block h-full rounded-full '+originBarTone[origin]} style={{width:distributionShare(row.count)+'%'}}/></span></span><b className="w-6 text-right text-sm tabular-nums">{row.count}</b></Link>})}
              <div className="py-1"><button type="button" aria-expanded={directOriginsOpen} onClick={()=>{const next=!directOriginsOpen;setDirectOriginsOpen(next);writeAccordionFlag(homeVisualScope+':direct-origins',next);}} className="flex min-h-12 w-full items-center gap-2.5 text-left"><DeliveryOriginBadge channel="dfl" size="compact"/><span className="min-w-0 flex-1"><span className="block text-xs font-semibold text-zinc-200">DFL</span><span className="mt-1.5 block h-1.5 rounded-full bg-zinc-800"><span className="block h-full rounded-full bg-emerald-400" style={{width:distributionShare(groupedOrigins.directCount)+'%'}}/></span></span><b className="w-6 text-right text-sm tabular-nums">{groupedOrigins.directCount}</b><ChevronDown size={14} className={directOriginsOpen?'rotate-180':''}/></button>
              {directOriginsOpen&&<div className="ml-3 border-l border-zinc-800 pl-2">{groupedOrigins.direct.map(row=>{const origin=row.origin as 'loja'|'whatsapp'|'site';return <Link key={origin} href={orderHref({origin,status:summaryStatus})} className="flex min-h-10 items-center gap-2 px-1"><DeliveryOriginBadge channel={origin==='loja'?'store':origin} size="compact"/><span className="flex-1 text-xs text-zinc-300">{CONTEXT_ORIGIN_LABEL[origin]}</span><b className="text-xs tabular-nums">{row.count}</b></Link>})}</div>}</div>
            </>:([{mode:'delivery',label:'Entrega própria',Icon:Bike,tone:'text-emerald-300',bar:'bg-emerald-400'},{mode:'pickup',label:'Retirada',Icon:ShoppingBag,tone:'text-violet-300',bar:'bg-violet-400'},{mode:'counter',label:'Balcão',Icon:Store,tone:'text-amber-300',bar:'bg-amber-400'},{mode:'external_delivery',label:'Pela plataforma',Icon:Package,tone:'text-sky-300',bar:'bg-sky-400'}] as const).filter(row=>(!globalMotoboy||row.mode==='delivery')&&modeCounts[row.mode]>0).map(({mode,label,Icon,tone,bar})=><Link href={orderHref({fulfillment:mode,status:summaryStatus})} key={label} className="flex min-h-12 items-center gap-2.5 py-1.5"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-zinc-800/70"><Icon size={18} className={tone}/></span><span className="min-w-0 flex-1"><span className="block text-xs font-semibold text-zinc-200">{label}</span><span className="mt-1.5 block h-1.5 rounded-full bg-zinc-800"><span className={'block h-full rounded-full '+bar} style={{width:distributionShare(modeCounts[mode])+'%'}}/></span></span><b className="w-6 text-right text-sm tabular-nums">{modeCounts[mode]}</b></Link>)}
          </div>}
          </>}
          {globalMotoboy&&<p className="mt-2 text-[11px] text-zinc-400">Recorte do motoboy selecionado. Retiradas e plataformas não integram esse filtro.</p>}
        </div>
      </section>
      ) : pickupRows.length===0&&!(dayState&&isOwner) ? (
        <section className="rounded-[20px] border border-zinc-800/80 bg-zinc-900/30 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-zinc-900 text-zinc-600">
              <Package size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-black text-zinc-300">Sem movimento neste período</p>
              <p className="mt-0.5 text-[11px] text-zinc-600">
                Entregas, rotas e valores aparecem aqui quando houver operação.
              </p>
            </div>
          </div>
        </section>
      ) : null;

  return (
    <div className="dfl-page dfl-r196-home">
      <NativeApkUpdateBanner />

      <OperationalDatePicker
        selectedDate={selectedDate}
        selectedDateKey={selectedDateKey}
        datesWithOperation={datesWithOperation}
        onPrevious={goToPreviousDay}
        onNext={goToNextDay}
        onSelect={setSelectedDate}
      />

      {otherShift&&activeShift&&<button type="button" onClick={()=>setSelectedDate(operationalDateFromKey(activeShift.date))} className="flex min-h-12 items-center gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/[.07] px-3 text-left text-xs font-bold text-emerald-200"><Clock3 size={18}/><span className="flex-1">Expediente em andamento <small className="block font-normal text-zinc-400">Iniciado em {activeShift.date.split('-').reverse().join('/')}</small></span><span>Consultar</span></button>}
      {!liveContext&&!(ownerIdle&&futureSelected)&&<section className="flex items-center gap-2 rounded-2xl border border-zinc-700 bg-zinc-900/60 p-3"><Clock3 size={17} className="shrink-0 text-amber-300"/><div className="min-w-0 flex-1"><p className="text-xs font-bold text-zinc-100">{todaySelected?'Resumo do expediente':futureSelected?'Data futura':'Consulta histórica'}</p><p className="text-[11px] text-zinc-400">{futureSelected?`Programação: ${dayProgram(settings,selectedDateKey).text}`:shiftContext.state==='closed'?'Expediente encerrado':'Sem recibo de encerramento deste período'}</p></div>{!todaySelected&&<button type="button" onClick={()=>setSelectedDate(new Date())} className="min-h-10 rounded-xl bg-zinc-800 px-3 text-xs font-bold">Hoje</button>}</section>}
      {dayState&&teamFilter}
      {canActCurrent&&!globalMotoboy&&<OperationalCommandCenter routes={routesDoDia} deliveries={deliveriesDoDia} summaryOnly={isOwner} quietState={dayState}/>}
      {!canActCurrent&&ownerIdle&&dayState}
      {canActCurrent&&!globalMotoboy&&!isOwner&&deliveriesDoDia.some(isAwaitingRedelivery) && <button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/entregas/retornos',true))} className="mx-1 flex min-h-14 w-[calc(100%-8px)] items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/[.07] px-4 text-left text-xs font-black text-amber-200"><span>⚠ Retornos aguardando nova tentativa · {deliveriesDoDia.filter(isAwaitingRedelivery).length}</span><span className="underline">Abrir fila</span></button>}

      {/* Seletor compacto: nomes longos não cortam nem rolam para fora da tela. */}
      {!dayState&&teamFilter}

      {globalMotoboy && isOwner && (() => {
        const selected = motoboys.find((motoboy) => motoboy.id === globalMotoboy);
        if (!selected) return null;
        const money=(amount:number|null|undefined)=>amount==null?'Não registrado':isPrivacyMode?'R$ •••':amount.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
        const receipt=driverSettlement?.receipt;
        const status=driverSettlement?.state==='conflict'?'Registros divergentes':driverSettlement?.state==='carried'?'Saldo transportado':driverSettlement?.state==='declared_settled'?'Quitação declarada':driverSettlement?.state==='zero'?'Diferença zero registrada':receipt?'Acerto registrado':selected.settlement_required===false?'Sem acerto exigido':'Sem recibo carregado';
        const estimate=Boolean(!receipt&&driverSettlement?.state!=='conflict'&&liveContext&&(driverDay?.routes.length||driverDay?.includedCollectionIds.length)&&selected.settlement_required!==false&&selected.payment_rule);
        // Regra gravada sem nenhum valor (cadastros antigos) não é uma estimativa de R$ 0,00.
        const ruleWithoutValue=Boolean(selected.payment_rule&&!(selected.payment_rule.fixed_amount||selected.payment_rule.delivery_fee||selected.payment_rule.extra_fee));
        return <nav aria-label="Ações do motoboy filtrado" className="space-y-3 px-2">
          <div className="flex items-center gap-2.5"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-500/10 text-emerald-300"><Bike size={22}/></span><div className="min-w-0 flex-1"><p className="break-words text-sm font-black text-zinc-100">{selected.name}</p><p className="text-[11px] text-zinc-500">Atividade no período selecionado</p></div></div>
          {driverDay&&<div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)] divide-x divide-zinc-800 text-center">
            <div className="min-w-0 px-1"><b className="text-lg font-black text-zinc-100">{driverDay.physicalDeliveryCount}</b><p className="text-[11px] leading-tight text-zinc-400">{driverDay.physicalDeliveryCount===1?'Parada confirmada':'Paradas confirmadas'}</p></div>
            <div className="min-w-0 px-1"><b className="break-words text-sm font-black text-emerald-300">{receipt?money(driverSettlement?.net):estimate?(ruleWithoutValue?'Sem valor':money(driverDay.fee.amount)):'Consultar'}</b><p className="mt-0.5 text-[11px] leading-tight text-zinc-400">{receipt?'Líquido registrado':estimate?(ruleWithoutValue?'Ajustar regra':'Bruto estimado'):'Remuneração no acerto'}</p></div>
            <div className="min-w-0 px-1"><b className="text-lg font-black text-zinc-100">{driverDay.completedRoutes}</b><p className="text-[11px] leading-tight text-zinc-400">{driverDay.completedRoutes===1?'Rota realizada':'Rotas realizadas'}</p></div>
          </div>}
          {driverDay&&driverDay.includedCollectionIds.length>0&&!receipt&&<p className="text-center text-[11px] text-sky-200">{driverDay.physicalDeliveryCount} {driverDay.physicalDeliveryCount===1?'visita':'visitas'} + {driverDay.includedCollectionIds.length} {driverDay.includedCollectionIds.length===1?'coleta':'coletas'} = {driverDay.remunerableCount} {driverDay.remunerableCount===1?'serviço':'serviços'} na regra de pagamento</p>}
          <div aria-label="Estado do acerto" className="space-y-2 border-t border-zinc-800 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-1"><span className="text-[11px] font-bold text-zinc-400">Acerto do período</span><span className="text-[11px] font-bold text-amber-200">{status}</span></div>
            {driverSettlement?.state!=='conflict'&&driverSettlement&&(receipt||driverSettlement.advances!==0||driverSettlement.deductions!==0||driverSettlement.additions!==0)&&<div className="grid grid-cols-2 gap-2 text-[11px] text-zinc-400">
              <div>Adiantamentos {receipt?'registrados':'nos ajustes pendentes'}<b className="block break-words text-xs text-zinc-200">{money(driverSettlement.advances)}</b></div>
              <div>Abatimentos (incl. adiant.)<b className="block break-words text-xs text-zinc-200">{money(driverSettlement.deductions)}</b></div>
              <div>Acréscimos<b className="block break-words text-xs text-zinc-200">{money(driverSettlement.additions)}</b></div>
              {driverSettlement.state==='carried'&&<div>{driverSettlement.carryDirection==='store_credit'?'Saldo original da loja':driverSettlement.carryDirection==='motoboy_credit'?'Saldo original do motoboy':'Saldo original'}<b className="block break-words text-xs text-amber-300">{money(driverSettlement.carryAmount)}</b></div>}
            </div>}
            <p className="text-[11px] leading-relaxed text-zinc-500">{driverSettlement?.state==='conflict'?'Consulte o acerto para verificar a divergência.':receipt?'Valores do recibo original; não comprovam pagamento bancário ou conciliação posterior.':estimate?'Estimativa pela regra atual; não comprova pagamento, saldo ou acerto.':'Sem confirmação financeira neste recorte; consulte o acerto.'}</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => router.push(withCurrentOperationalReturnTo(`/motoboys/details?id=${encodeURIComponent(selected.id)}`,true))} className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-2 text-[11px] font-black text-zinc-200"><UserRound size={15}/> Perfil <ArrowUpRight size={13}/></button>
            <button type="button" onClick={() => router.push(withCurrentOperationalReturnTo(`/motoboys/acerto?id=${encodeURIComponent(selected.id)}&date=${encodeURIComponent(selectedDateKey)}`,true))} className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl border border-amber-500/25 bg-amber-500/[.08] px-2 text-[11px] font-black text-amber-200"><Wallet size={15}/> Conferir acerto</button>
          </div>
        </nav>;
      })()}


      {!liveContext&&!globalMotoboy&&operationSummary}
      {pendingStoreOrders.length > 0 && !globalMotoboy && (
        <section className="flex flex-col gap-1 border-t border-zinc-800/70 px-1 pt-3">
          <div className="flex items-center justify-between gap-2 px-1">
            <h2 className="font-heading text-base font-black text-zinc-100">Pedidos na loja</h2>
            <button type="button" aria-expanded={storeOrdersOpen} aria-controls="dfl-home-store-orders" aria-label={storeOrdersOpen?'Recolher pedidos na loja':'Ver pedidos na loja'} onClick={() => {const next=!storeOrdersOpen;setStoreOrdersOpen(next);writeAccordionFlag(`home:store:${selectedDateKey}`,next);}} className="inline-flex min-h-11 min-w-11 items-center justify-end gap-1 text-[11px] font-black tabular-nums text-zinc-300">{pendingStoreOrders.length}<ChevronDown size={17} className={storeOrdersOpen ? 'rotate-180' : ''}/></button>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[11px] font-bold">
            {pendingPickupCount > 0 && <span className="text-zinc-400">{pendingPickupCount} retirada{pendingPickupCount === 1 ? '' : 's'}</span>}
            {pendingCounterCount > 0 && <span className="text-zinc-400">{pendingCounterCount} balcão</span>}
            {platformCounts.map(({channel,count})=><span key={channel} className={channelTone[channel].split(' ').pop()}>{count} {platformNames[channel]}</span>)}
          </div>
          {storePaymentsToCheck.length > 0 && <div className="py-1"><LigeiroInsight domain="financeiro" context="Recebimento" attention
            title="Confira antes de entregar"
            detail={storePaymentsToCheck.length === 1 ? `${deliveryCustomerDisplayName(storePaymentsToCheck[0])} está com o pagamento pendente.` : `${storePaymentsToCheck.length} pedidos estão com o pagamento pendente.`}
            action={storePaymentsToCheck.length === 1 ? 'Conferir pedido' : 'Ver pedidos'}
            onAction={() => { if (storePaymentsToCheck.length === 1) router.push(withCurrentOperationalReturnTo(`/entregas/details?id=${encodeURIComponent(storePaymentsToCheck[0].id)}&date=${encodeURIComponent(selectedDateKey)}`,true)); else { setStoreOrdersOpen(true); writeAccordionFlag(`home:store:${selectedDateKey}`,true); } }}/></div>}

          <div id="dfl-home-store-orders" className="divide-y divide-zinc-800/80">
            {storeOrdersOpen && pendingStoreOrders.slice(0, storeOrdersVisibleLimit).map((order) => {
              const mode = getFulfillmentMode(order);
              const isPickup = mode === 'pickup';
              const isPlatform = mode === 'external_delivery';
              const channel=deliveryChannel(order);
              const paidConfirmed = deriveDeliveryPaymentState(order) === 'paid';
              const cardPayment = ['cartao', 'cartao_credito', 'cartao_debito'].includes(order.payment_method||'');
              // Conclusao fisica nao comprova o recebimento financeiro. O Site pode
              // entregar apenas o metodo de pagamento, sem a confirmacao do terminal.
              // Status operacional primeiro; pago e concluído não são sinônimos.
              // Nunca apresentar confirmação financeira só porque ocorreu a entrega.
              const financialCaption = isPlatformManagedPayment(order)?platformPaymentLabel(order):order.completed
                ? paidConfirmed ? 'Concluído' : cardPayment ? 'Concluído · cartão a conferir' : 'Concluído · recebimento a conferir'
                : paidConfirmed ? isPickup ? 'Pago · aguardando retirada' : 'Pago'
                : cardPayment ? 'Cartão a conferir' : 'Pagamento pendente';
              return <OrderSummaryRow key={order.id} order={order}
                value={isPrivacyMode ? 'R$ •••••' : `R$ ${(order.value || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                modality={isPlatform ? platformDeliveryLabel(order) : isPickup ? 'Retirada' : 'Balcão'} time={formatOrderTime(order)}
                status={financialCaption}
                statusTone={isPlatform ? 'text-sky-300' : paidConfirmed ? 'text-emerald-300' : 'text-amber-300'}
                statusIcon={order.completed ? <CheckCircle2 size={12} aria-hidden="true"/> : <Clock3 size={12} aria-hidden="true"/>}
                onOpen={() => router.push(withCurrentOperationalReturnTo(`/entregas/details?id=${encodeURIComponent(order.id)}&date=${encodeURIComponent(selectedDateKey)}`,true))}/>;
            })}
          </div>
          {storeOrdersOpen && pendingStoreOrders.length > storeOrdersVisibleLimit && (
            <button
              type="button"
              onClick={() => {const next=storeOrdersVisibleLimit+12;setStoreOrdersVisibleLimit(next);writeVisualLimit(`${homeVisualScope}:store-limit`,next);}}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-zinc-700/70 bg-zinc-900/45 px-4 text-xs font-bold text-zinc-300 transition-colors active:bg-zinc-800"
              aria-label={`Mostrar mais pedidos da loja; ${pendingStoreOrders.length - storeOrdersVisibleLimit} restantes`}
            >
              Ver mais {Math.min(12, pendingStoreOrders.length - storeOrdersVisibleLimit)} pedidos
              <span className="text-[11px] font-medium text-zinc-500">{Math.min(storeOrdersVisibleLimit, storeOrdersDoDia.length)} de {pendingStoreOrders.length}</span>
            </button>
          )}
        </section>
      )}


      <StockPickupRoutes rows={pickupRows} scope={homeVisualScope} section="active"/>
      {liveContext&&!ownerIdle&&<EarlierOpenRoutesNotice/>}
      {openRoutes.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex items-end justify-between gap-3 px-1">
            <div><h2 className="font-heading text-base font-black text-zinc-100">Rotas em andamento {selectedMotoboy && `· ${selectedMotoboy.name}`}</h2></div>
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
              {openRoutes.length > 3 && (
                <button type="button" onClick={() => {const next=!compactOpenRoutes;setCompactOpenRoutes(next);writeAccordionFlag(`${homeVisualScope}:compact`,next);}} aria-pressed={compactOpenRoutes} aria-label={compactOpenRoutes ? 'Mostrar todas as rotas abertas' : 'Mostrar apenas tres rotas abertas'} className="min-h-9 rounded-xl border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-bold text-zinc-200 transition active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400">
                  {compactOpenRoutes ? 'Mostrar todas' : 'Focar em 3'}
                </button>
              )}
              <span className="shrink-0 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-black text-emerald-400">{openRoutes.length} {openRoutes.length === 1 ? 'aberta' : 'abertas'}</span>
            </div>
          </div>
          {openRoutes.map((route, index) => (
            !compactOpenRoutes || index < 3 ? (
              <RouteAccordion key={route.id} route={route} defaultOpen={index===0} contextual={JSON.stringify([completedFilterOwner,routeContextKey])} hideMotoboyActions={Boolean(globalMotoboy && isOwner)} />
            ) : null
          ))}
          {compactOpenRoutes && openRoutes.length > 3 && (
            <button type="button" onClick={() => setCompactOpenRoutes(false)} className="min-h-11 rounded-2xl border border-zinc-700 bg-zinc-900/70 px-4 text-xs font-bold text-zinc-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400" aria-label={`Exibir todas as ${openRoutes.length} ${openRoutes.length===1?'rota aberta':'rotas abertas'}`}>
              Exibir mais {openRoutes.length - 3} {(openRoutes.length - 3)===1?'rota aberta':'rotas abertas'}
            </button>
          )}
        </section>
      )}

      {globalMotoboy && closedRoutes.length > 0 && (
        <ClosedRoutesSection
          key={`${selectedDateKey}:${globalMotoboy || 'all'}`}
          visualScope={homeVisualScope}
          privacy={isPrivacyMode}
          routes={closedRoutes}
          motoboys={motoboys}
          deliveries={deliveriesDoDia}
          motoboyFilter={selectedMotoboy?.name || null}
          hideMotoboyActions={Boolean(globalMotoboy && isOwner)}
        />
      )}

      {(liveContext||globalMotoboy)&&operationSummary}

      {todaySelected&&!globalMotoboy&&<OperationalDemandCard actionableOnly />}
      {todaySelected&&!globalMotoboy&&!ownerIdle&&<WeatherCard />}

      {completedStoreOrders.length > 0 && !globalMotoboy && (
        <section aria-label="Pedidos da loja concluídos" className="space-y-2 border-y border-zinc-800/70 px-1 py-2">
          <button type="button" aria-expanded={completedStoreOrdersOpen} aria-controls="dfl-home-store-completed"
            onClick={() => {const next=!completedStoreOrdersOpen;setCompletedStoreOrdersOpen(next);writeAccordionFlag(`home:completed:${selectedDateKey}`,next);}}
            className="flex min-h-12 w-full items-center gap-3 rounded-xl px-1 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-300"><PackageCheck size={19} aria-hidden="true"/></span>
            <span className="min-w-0 flex-1"><span className="block font-heading text-base font-black text-zinc-100">Pedidos concluídos</span><span className="block text-[11px] text-zinc-500">Retiradas e entregas externas · {completedStoreOrders.length}</span></span>
            <ChevronDown size={17} className={`shrink-0 text-zinc-400 transition-transform ${completedStoreOrdersOpen ? 'rotate-180' : ''}`}/>
          </button>
          {completedStoreOrdersOpen && (
            <div id="dfl-home-store-completed" className="space-y-2">
              <div data-completed-summary="true" className="rounded-2xl bg-zinc-900/70 px-3 py-2.5">
                <p className="text-[11px] font-semibold text-zinc-400">Valor dos pedidos selecionados</p>
                <p className="flex items-baseline justify-between gap-3"><strong className="text-xl font-black tabular-nums text-emerald-300">{isPrivacyMode?'R$ •••••':visibleCompletedOrders.reduce((sum,order)=>sum+deliveryEconomicValue(order),0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}</strong><span className="shrink-0 text-[11px] font-semibold tabular-nums text-zinc-400">{visibleCompletedOrders.length} {visibleCompletedOrders.length===1?'pedido':'pedidos'}</span></p>
                <p className="text-[11px] text-zinc-500">Valor comercial · não é saldo recebido</p>
              </div>
              {completedProjection.showOrigins&&<OperationalFilterBar<CompletedOrigin> label="Filtrar concluídos por origem" value={completedProjection.origin} onChange={changeCompletedOrigin} options={completedProjection.options}/>}
              {(completedProjection.globalReviewCount>0||completedReview==='check')&&<div className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-zinc-800/70 bg-zinc-950/25 px-2 py-1"><span className="min-w-0 text-[11px] font-semibold text-zinc-400">Recebimentos{completedProjection.origin!=='all'?' nesta origem':''}</span><button type="button" aria-label="Filtrar recebimentos a conferir" aria-pressed={completedReview==='check'} disabled={completedProjection.reviewCount===0&&completedReview!=='check'} onClick={()=>{temporalTouch();changeCompletedReview(completedReview==='check'?'all':'check');}} className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border px-2 text-[11px] font-bold disabled:opacity-50 ${completedReview==='check'?'border-amber-400/50 bg-amber-500/20 text-amber-100':'border-amber-500/20 bg-amber-500/[.06] text-amber-300'}`}><CreditCard size={14} aria-hidden="true"/><span>A conferir</span><b className="tabular-nums">{completedProjection.reviewCount}</b></button></div>}
              {visibleCompletedOrders.length===0&&<div className="space-y-1 py-2 text-center"><p role="status" className="text-xs text-zinc-400">Nenhum pedido neste filtro.</p>{completedReview==='check'&&<button type="button" onClick={()=>changeCompletedReview('all')} className="min-h-11 px-3 text-xs font-bold text-emerald-300">Ver todos desta origem</button>}</div>}
              {visibleCompletedOrders.length>1&&<p className="flex items-center justify-between gap-2 px-1 text-[11px] font-semibold text-zinc-500"><span>Histórico {todaySelected?'de hoje':'do dia'}</span><span>Mais recentes primeiro</span></p>}
              {visibleCompletedOrders.slice(0, completedStoreOrdersVisibleLimit).map((order) => {
                const mode = getFulfillmentMode(order);
                const paymentConfirmed = deriveDeliveryPaymentState(order) === 'paid';
                const isCard=order.payment_method==='cartao'||order.payment_method==='cartao_credito'||order.payment_method==='cartao_debito';
                const paymentLabel=order.payment_method==='pix'?'Pix':order.payment_method==='dinheiro'?'Dinheiro':isCard?'Cartão':'Forma não informada';
                const PaymentIcon=isPlatformManagedPayment(order)?ShoppingBag:order.payment_method==='pix'?QrCode:order.payment_method==='dinheiro'?Banknote:isCard?CreditCard:Wallet;
                return <OrderSummaryRow key={order.id} order={order}
                  value={isPrivacyMode ? 'R$ •••' : `R$ ${(order.value || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                  modality={mode === 'pickup' ? 'Retirada' : mode === 'counter' ? 'Balcão' : mode === 'external_delivery' ? 'Entrega externa' : 'Entrega'} time={formatOrderTime(order)}
                  status={isPlatformManagedPayment(order)?platformPaymentLabel(order):paymentLabel+' · '+(paymentConfirmed?'Pago':'Recebimento a conferir')}
                  statusTone={isPlatformManagedPayment(order)?'text-sky-300':paymentConfirmed?'text-emerald-300':'text-amber-300'}
                  statusIcon={<PaymentIcon size={12} aria-hidden="true"/>}
                  extra={order.drinks?.trim()?<span className="mt-1 block break-words text-[11px] text-zinc-400">{order.drinks}</span>:null}
                  onOpen={() => router.push(withCurrentOperationalReturnTo(`/entregas/details?id=${encodeURIComponent(order.id)}&date=${encodeURIComponent(selectedDateKey)}`,true))}/>;
              })}
              {visibleCompletedOrders.length > completedStoreOrdersVisibleLimit && (
                <button type="button" onClick={() => {const next=completedStoreOrdersVisibleLimit+12;setCompletedStoreOrdersVisibleLimit(next);writeVisualLimit(`${homeVisualScope}:completed-limit`,next);}}
                  className="dfl-experience-more">
                  Mostrar mais {Math.min(12, visibleCompletedOrders.length - completedStoreOrdersVisibleLimit)} concluídos <ChevronDown size={14}/>
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {!globalMotoboy && closedRoutes.length > 0 && (
        <ClosedRoutesSection
          key={`${selectedDateKey}:${globalMotoboy || 'all'}`}
          visualScope={homeVisualScope}
          routes={closedRoutes}
          motoboys={motoboys}
          deliveries={deliveriesDoDia}
          motoboyFilter={selectedMotoboy?.name || null}
          hideMotoboyActions={Boolean(globalMotoboy && isOwner)}
        />
      )}

      <StockPickupRoutes rows={pickupRows} scope={homeVisualScope} section="history"/>
      {globalMotoboy && routesDoDia.length === 0 && storeOrdersDoDia.length === 0 && pickupRows.length===0 && (
        <div className="flex flex-col items-center gap-2 py-8 text-center">
          <p className="text-sm font-black text-zinc-300">
            Nenhuma rota {globalMotoboy ? 'para este motoboy neste dia' : 'neste dia'}.
          </p>
          <p className="mt-1 text-[11px] text-zinc-600">
            {globalMotoboy
              ? 'Troque o filtro da equipe para revisar o restante da operação.'
              : 'Você pode consultar os pedidos do dia ou criar uma nova rota pela tela de Rotas.'}
          </p>
          {globalMotoboy && <button type="button" onClick={()=>setGlobalMotoboy(null)} className="min-h-11 rounded-xl border border-zinc-700 px-4 text-xs font-black text-zinc-200">Ver toda a equipe</button>}
        </div>
      )}
    </div>
  );
}
