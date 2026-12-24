'use client';
import { deliveryCustomerDisplayName } from '@/lib/delivery-presentation';
import { LigeiroNote } from '@/components/assistant/LigeiroNote';
import { amountBR } from '@/lib/format-money';
import { resolveProfileAvatar } from '@/components/customers/ProfileAvatar';
import { PremiumButton } from '@/components/ui/premium';

import { RouteStopBriefing } from '@/components/home/RouteStopBriefing';
import { routeStopBriefing } from '@/lib/operation/route-stop-briefing';
import { PreRouteIntelligence } from '@/components/home/PreRouteIntelligence';
import { RouteSequenceAdvisor } from '@/components/home/RouteSequenceAdvisor';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { flushSync } from 'react-dom';
import { useRouter } from 'next/navigation';
import { withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import { AlertTriangle, ArrowRight, Bike, CheckCircle2, ClipboardCheck, ChevronDown, Copy, Crosshair, MapPinned, MessageCircle, Navigation, RotateCcw, Send, Sparkles, Timer, Trash2, Undo2, User, Plus, Wallet, Wrench, X } from 'lucide-react';
import { toast, operationalErrorExplanation, feedbackWithDetails } from '@/lib/operational-toast';
import { confirmOperationalAction, requestOperationalConfirmation } from '@/lib/operation/operational-confirmation';
import clsx from 'clsx';

import type { Route } from '@/types';
import type { Delivery } from '@/types';
import { useAppStore } from '@/store/useAppStore';
import { recordActionLatency } from '@/lib/operation/action-latency';
import { DeliveryCard } from '@/components/home/DeliveryCard';
import { RouteDepartureChecklist } from '@/components/routes/RouteDepartureChecklist';
import { orderConfirmationCode } from '@/lib/operation/ifoodOrderCode';
import { departureChangeShortfalls } from '@/lib/operation/departure-change';
import { useOptimizedDeliveries } from '@/hooks/useOptimizedDeliveries';

import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import {
  Haptics,
  ImpactStyle,
  NotificationType,
} from '@capacitor/haptics';

import {
  generateClientDispatchUrl,
  generateRouteMessages,
  driverCollectionInstruction,
  routeOrganizationLabel,
} from '@/lib/whatsapp';
import { routeShareSnapshot, routeUpdates, routeUpdatesMessage, routeUpdatesSummary } from '@/lib/operation/route-updates';
import {
  buildGoogleMapsRouteUrl,
  distanceMeters,
  extractLatLngFromMapsUrl,
  formatDistance,
  resolveStopLocation,
  type LatLngPoint,
} from '@/lib/maps';
import { dateKey, routeDate, routeStartedAt } from '@/lib/operational-time';
import { isRouteDepartureReady, routeDepartureNeedsReview } from '@/lib/operation/route-departure-readiness';
import { firstValidTimestamp } from '@/lib/reports/time';
import { buildReturnAwareRoutePreview, geometricCircuitMeters, deliveryPoint, fetchRoadMatrix, buildRoadRoutePreview, roadCircuitMeters, type RoadMatrix } from '@/lib/route-intelligence';
import { requestDeviceLocation, LocationFailure, type LocationFailureCode } from '@/lib/device-location';
import { LocationPermissionGuide } from '@/components/location/LocationPermissionGuide';
import { storedOriginPoint, hasSpecificStoreAddress } from '@/lib/store-origin';
import { geocodeAddress, geocodeStoreAddress } from '@/lib/store-geocoding';
import { bestOperationalAddress } from '@/lib/operational-address';
import { deliveryStopKey, groupDeliveriesByStop } from '@/lib/route-stops';
import { routeDeliveryRevision as indexedRouteDeliveryRevision } from '@/lib/route-card-revision';
import { routeCardMetrics } from '@/lib/operation/route-card-metrics';
import { buildRouteShareCard } from '@/lib/route-share-card';
import { ImagePreviewSheet } from '@/components/ui/ImagePreviewSheet';
import { calculateMotoboyFee } from '@/lib/motoboy-analytics';
import { deliveryEconomicValue, deriveDeliveryPaymentState } from '@/lib/delivery-finance';
import { hasPhysicalCashForRoute } from '@/lib/route-cash-flow';
import { routeCashScopeMessage } from '@/lib/route-change-plan';
import { rememberOpenRouteId } from '@/lib/route-ui-storage';
import { readAccordionFlag, writeAccordionFlag, readVisualChoice, writeVisualChoice } from '@/lib/operation/visual-session';
import { OperationalFilterBar } from '@/components/ui/OperationalFilterBar';
import { isSuperadminUid } from '@/lib/access/roles';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { isAwaitingRedelivery } from '@/lib/operation/return-to-store';
import { OneShareSheet, OneShareOption } from '@/components/ui/premium/OneShare';

const stopFilterChoices=['all','pending','completed'] as const;
type StopFilter=typeof stopFilterChoices[number];

interface RouteAccordionProps {
  route: Route;
  defaultOpen?: boolean; contextual?:string;
  hideMotoboyActions?: boolean;
  onCollapse?: () => void;
}

export function RouteAccordion({ route, defaultOpen = false, contextual="", hideMotoboyActions = false, onCollapse }: RouteAccordionProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [stopFilter,setStopFilter]=useState<StopFilter>('all');
  const [sequenceExpanded, setSequenceExpanded] = useState(false);
  const [sequenceShowAll, setSequenceShowAll] = useState(false);
  const [showRouteTools, setShowRouteTools] = useState(false);
  const routeToolsOwner=useAppStore(s=>s.user?.uid);
  const routeToolsKey=routeToolsOwner?`route-tools:${routeToolsOwner}:${route.id}`:'';
  const stopFilterKey=routeToolsOwner?`route-stops:${routeToolsOwner}:${route.id}`:'';
  useEffect(()=>{setStopFilter(readVisualChoice(stopFilterKey,stopFilterChoices,'all'));},[stopFilterKey]);
  const changeStopFilter=(next:StopFilter)=>{setStopFilter(next);writeVisualChoice(stopFilterKey,stopFilterChoices,next);};
  const setRouteToolsOpen=(open:boolean)=>{setShowRouteTools(open);if(routeToolsKey)writeAccordionFlag(routeToolsKey,open);};
  useEffect(()=>{setShowRouteTools(routeToolsKey?readAccordionFlag(routeToolsKey)===true:false);},[routeToolsKey]);
  const [fuzzyModalOpen, setFuzzyModalOpen] = useState(false);
  const [isReopenModalOpen, setIsReopenModalOpen] = useState(false);
  const [isCopyMenuOpen, setIsCopyMenuOpen] = useState(false);
  const [checklistOptionsOpen, setChecklistOptionsOpen] = useState(false);
  const [isDispatchModalOpen, setIsDispatchModalOpen] = useState(false);
  const [currentFuzzyList, setCurrentFuzzyList] = useState<any[]>([]);
  const [pendingActionType, setPendingActionType] = useState<'copy1' | 'copy2' | 'copy3' | 'maps' | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [departureChecklistOpen, setDepartureChecklistOpen] = useState(false);
  const [optimizerOpen, setOptimizerOpen] = useState(false);
  const [optimizerBusy, setOptimizerBusy] = useState(false);
  const [optimizerOrigin, setOptimizerOrigin] = useState<LatLngPoint | null>(null);
  const [optimizerOriginLabel, setOptimizerOriginLabel] = useState('Localização atual');
  const [optimizerLocationError, setOptimizerLocationError] = useState('');
  const [optimizerLocationFailure, setOptimizerLocationFailure] = useState<LocationFailureCode | null>(null);
  const [optimizerOrder, setOptimizerOrder] = useState<string[]>([]);
  const [optimizerEdited, setOptimizerEdited] = useState(false);
  const [optimizerPreviousOrder, setOptimizerPreviousOrder] = useState<string[]>([]);
  const [optimizerRoadMatrix,setOptimizerRoadMatrix]=useState<RoadMatrix|null>(null);
  const [optimizerSignature,setOptimizerSignature]=useState('');
  const [acceptWorseCircuit,setAcceptWorseCircuit]=useState(false);
  const optimizerLock=useRef(false);
  const [optimizerApproximateIds, setOptimizerApproximateIds] = useState<string[]>([]);
  const [optimizerResolvedPoints, setOptimizerResolvedPoints] = useState<Record<string, LatLngPoint>>({});
  const [lastAppliedOrder, setLastAppliedOrder] = useState<string[] | null>(null);
  const [routeCardBusy, setRouteCardBusy] = useState(false);
  const [routeCardPreview, setRouteCardPreview] = useState<{ dataUrl: string; message: string; mode: 'full' | 'checklist'; usedRealMap: boolean; filename: string } | null>(null);
  const [routeCopyBusy, setRouteCopyBusy] = useState(false);
  const routeCopyLock = useRef(false);
  const routeActionLock = useRef(false);
  const routeCardLock = useRef(false);
  // Falha de vibração nunca pode impedir persistência ou ocultar o resultado real.
  const safeRouteHaptic = async (success = false) => {
    if (!Capacitor.isNativePlatform()) return;
    try {
      if (success) void Haptics.notification({ type: NotificationType.Success }).catch(() => undefined);
      else void Haptics.impact({ style: ImpactStyle.Light }).catch(() => undefined);
    } catch { /* feedback tátil é opcional */ }
  };

  const getDeliveriesByRoute = useAppStore((state) => state.getDeliveriesByRoute);
  // Reage a mutações operacionais reais sem acordar a rota inteira
  // quando apenas o estado transitório is_expanded muda.
  const routeDeliveryRevision = useAppStore((state) =>
    indexedRouteDeliveryRevision(state.deliveries, route.id),
  );
  const previousStopPositions = useRef<Map<string, { index: string; top: number }>>(new Map());
  useLayoutEffect(() => {
    if (!isOpen || typeof document === 'undefined') {
      previousStopPositions.current.clear();
      return;
    }
    const current = new Map<string, { index: string; top: number }>();
    const elements = Array.from(document.querySelectorAll<HTMLElement>('[data-dfl-op-card="true"]'))
      .filter((element) => element.dataset.dflRouteId === route.id);
    const motionAllowed = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const element of elements) {
      const id = element.dataset.dflStopId || '';
      const index = element.dataset.dflStopIndex || '';
      if (!id || !index) continue;
      const top = element.getBoundingClientRect().top;
      const before = previousStopPositions.current.get(id);
      current.set(id, { index, top });
      if (motionAllowed && before && before.index !== index && typeof element.animate === 'function') {
        const delta = before.top - top;
        if (Math.abs(delta) > 2 && Math.abs(delta) < 1600) {
          element.animate([
            { transform: `translateY(${delta}px)`, opacity: 0.92 },
            { transform: 'translateY(0)', opacity: 1 },
          ], { duration: 230, easing: 'cubic-bezier(.2,.8,.25,1)' });
        }
      }
    }
    previousStopPositions.current = current;
  }, [route.id, isOpen, routeDeliveryRevision]);
  const selectedDate = useAppStore((state) => state.selectedDate);
  const getCustomerById = useAppStore((state) => state.getCustomerById);
  const updateRoute = useAppStore((state) => state.updateRoute);
  const closeRoute = useAppStore((state) => state.closeRoute);
  const closingRoute = useAppStore((state) => state.closingRouteIds.includes(route.id));
  const reopenRoute = useAppStore((state) => state.reopenRoute);
  const startRoute = useAppStore((state) => state.startRoute);
  const setRouteDepartureReady = useAppStore((state) => state.setRouteDepartureReady);
  const saveRouteDepartureTaskDraft=useAppStore(state=>state.saveRouteDepartureTaskDraft);
  const deleteRoute = useAppStore((state) => state.deleteRoute);
  const isPrivacyMode = useAppStore((state) => state.isPrivacyMode);
  const allRoutes = useAppStore((state) => state.routes);
  const setDeliveryOrder = useAppStore((state) => state.setDeliveryOrder);
  const updateStoreSettings = useAppStore((state) => state.updateStoreSettings);

  const storeSettings = useAppStore((state) => state.storeSettings);
  const motoboys = useAppStore((state) => state.motoboys);
  const ownerCanOpenSettlement = useAppStore((state) => isSuperadminUid(state.user?.uid));
  const customers = useAppStore((state) => state.customers);

  const isRecoveryRoute = route.id === 'rota-resgate-recuperada';
  const isAwaitingRoute = route.id === 'rota-aguardando-vinculo';
  const isSiteAwaitingConfirmation =
    route.id === 'rota-site-aguardando-confirmacao';
  const isVirtualRoute =
    isRecoveryRoute || isAwaitingRoute || isSiteAwaitingConfirmation;
  const routeRows = useMemo(
    () => getDeliveriesByRoute(route.id),
    [
      getDeliveriesByRoute,
      route.id,
      routeDeliveryRevision,
      selectedDate,
      allRoutes,
    ],
  );
  // Um único índice para os cards, preview e organizador. Quando um cliente
  // altera endereço/bairro, o snapshot invalida a geografia da rota.
  const deliveries = useMemo(() => routeRows.filter((delivery) => !isCancelledSiteDelivery(delivery) && !isAwaitingRedelivery(delivery)), [routeRows]);
  const routeChecks = useMemo(() => [
    departureChangeShortfalls([route], deliveries).length ? 'troco' : '',
    deliveries.some((d) => d.origin === 'ifood' && !d.completed && !orderConfirmationCode(d.confirmation_code)) ? 'código iFood' : '',
  ].filter(Boolean), [route, deliveries]);
  const changeShortfall = useMemo(() => departureChangeShortfalls([route], deliveries)[0]?.shortfall || 0, [route, deliveries]);
  const returnedCount = useMemo(() => routeRows.filter(isAwaitingRedelivery).length, [routeRows]);
  const { sortedDeliveries, pendingDeliveries, neighborMeta, stopMeta, allStopGroups, pendingStopGroups } = useOptimizedDeliveries(deliveries, getCustomerById, customers);
  // Derived operational figures share one snapshot instead of regrouping per JSX render.
  const { totalDeliveries, pendingDeliveriesCount, totalStops, pendingStopsCount, progressPercent } = useMemo(() => {
    const totalStops = allStopGroups.length;
    const pendingStopsCount = pendingStopGroups.length;
    const metrics = routeCardMetrics(deliveries, totalStops, pendingStopsCount);
    return metrics;
  }, [deliveries, allStopGroups, pendingStopGroups]);
  const visibleStopGroups=useMemo(()=>allStopGroups.filter(group=>stopFilter==='all'||(stopFilter==='pending'?group.pending.length>0:group.pending.length===0)),[allStopGroups,stopFilter]);
  const attentionCount=useMemo(()=>routeStopBriefing(sortedDeliveries).filter(stop=>stop.pending>0&&(stop.needsAddress||stop.missingIfoodCode>0)).length,[sortedDeliveries]);
  const nextStop = pendingStopGroups[0]?.pending[0] || pendingStopGroups[0]?.representative;
  const nextStopName = nextStop ? deliveryCustomerDisplayName(nextStop, getCustomerById(nextStop.customer_id)?.name) : '';
  const operationalRouteDate = routeDate(route);
  const operationalRouteDateKey = operationalRouteDate ? dateKey(operationalRouteDate) : '';
  const routeDetailsHref = operationalRouteDateKey
    ? `/rotas/details?id=${route.id}&date=${encodeURIComponent(operationalRouteDateKey)}`
    : `/rotas/details?id=${route.id}`;

  const startedAt = routeStartedAt(route);
  const isNotStarted = route.status === 'aberta' && !startedAt;
  const emptyAssembly = isNotStarted && !isVirtualRoute && routeRows.length===0;
  const departureReady = isRouteDepartureReady(route, deliveries);
  const departureNeedsReview = routeDepartureNeedsReview(route, deliveries);
  const isInProgress = route.status === 'aberta' && !!startedAt;
  const isReview = route.status === 'aberta' && Boolean(route.end_time && route.reopened_at);
  const isCompleted = route.status === 'fechada';
  const hasSiteDelivery = deliveries.some(
    (delivery) => delivery.source_system === 'dfl_site',
  );

  useEffect(() => {
    if (isVirtualRoute || typeof window === 'undefined') return;
    const saved = readAccordionFlag(`route:${route.id}`);
    let sameContext=false;
    if(contextual){
      try {
        const key='dfl:route-manual:'+route.id;
        sameContext=sessionStorage.getItem(key)===contextual;
        if(!sameContext)sessionStorage.removeItem(key);
      } catch { /* storage is optional */ }
    }
    setIsOpen(sameContext?(saved??defaultOpen):defaultOpen);
    // Este é o estado inicial. Atualizações da lista durante a operação não
    // devem reabrir um card que o operador recolheu manualmente.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultOpen, contextual, isVirtualRoute, route.id]);

  const previousRouteStatus = useRef(route.status);
  useEffect(() => {
    if (previousRouteStatus.current !== 'fechada' && route.status === 'fechada') {
      setIsOpen(false);
      writeAccordionFlag(`route:${route.id}`, false);
      setSequenceExpanded(false);
      setSequenceShowAll(false);
      setRouteToolsOpen(false);
    }
    previousRouteStatus.current = route.status;
  }, [route.status]);

  const toggleRouteOpen = () => {
    if(contextual&&!isVirtualRoute){
      try { sessionStorage.setItem('dfl:route-manual:'+route.id,contextual); } catch { /* current component still works */ }
    }
    if (isOpen && onCollapse) {
      if (!isVirtualRoute) writeAccordionFlag(`route:${route.id}`, false);
      onCollapse();
      return;
    }
    setIsOpen((previous) => {
      const next = !previous;
      if (!next) {
        setRouteToolsOpen(false);
        setSequenceExpanded(false);
        setSequenceShowAll(false);
        }
      if (next && !isVirtualRoute) rememberOpenRouteId(route.id);
      if (!isVirtualRoute) writeAccordionFlag(`route:${route.id}`, next);
      return next;
    });
  };

  // ID e a autoridade; nome so e fallback para rotas legadas. Sem consultas remotas.
  const legacyMotoboys=route.motoboy_id?[]:motoboys.filter(m=>m.name===route.motoboy_name);
  const motoboyObj = route.motoboy_id?motoboys.find(m=>m.id===route.motoboy_id):legacyMotoboys.length===1?legacyMotoboys[0]:undefined;
  const ifoodConfirmationMode = motoboyObj?.ifood_confirmation_mode || 'store';
  const [shareMode, setShareMode] = useState<'compact' | 'guided' | null>(null);
  const [previewKind, setPreviewKind] = useState<'route' | 'checklist' | 'cash'>('route');
  const preferredMode = motoboyObj?.message_detail_mode === 'guided' ? 'guided' : 'compact';
  const messageDetailMode = isCopyMenuOpen && shareMode ? shareMode : preferredMode;
  // Faturamento comercial, distinto de dinheiro a receber e do custo do motoboy.
  const routeRevenue = useMemo(() => deliveries.reduce((total, delivery) =>
    total + (isCancelledSiteDelivery(delivery) ? 0 : deliveryEconomicValue(delivery)), 0), [deliveries]);
  const routePaymentRule = motoboyObj?.payment_rule;
  // Diária fixa e base híbrida pertencem ao ACERTO DIÁRIO, não a cada rota.
  const routeEarnings = routePaymentRule?.type === 'per_delivery'
    ? calculateMotoboyFee(routePaymentRule, totalStops).amount
    : null;

  const { Icon: MotoIcon } = resolveProfileAvatar(motoboyObj?.avatar,'bike','sky');

  const routePreviewStops = useMemo(() => pendingStopGroups.map((group, index) => {
    const delivery = group.representative;
    const customer = getCustomerById(delivery.customer_id);
    const address = bestOperationalAddress(delivery.address_string, customer?.address) || 'Endereço pendente';
    const parts = address.split(',').map((part) => part.trim()).filter(Boolean);
    return { number:stopMeta.get(delivery.id)?.stopNumber ?? index + 1, customer:customer?.name || delivery.customer_name || `Parada ${index + 1}`, place:parts.at(-1) || parts[0] || 'Endereço pendente', grouped:group.deliveries.length };
  }), [getCustomerById, pendingStopGroups, stopMeta]);

  const previewSignature=(groups:typeof pendingStopGroups)=>JSON.stringify(groups.map(g=>[g.key,g.representative.id,g.locked,g.urgent,g.deliveries.map(d=>[d.id,d.address_string,d.maps_link,d.order_locked,d.is_urgent,d.completed])]));
  const currentOptimizerSignature=previewSignature(pendingStopGroups);
  const optimizerStale=optimizerSignature!==currentOptimizerSignature;
  const optimizerRows = useMemo(() => {
    const representatives = pendingStopGroups.map((group) => group.representative);

    const orderIds = optimizerOrder.length > 0
      ? optimizerOrder
      : representatives.map((delivery) => delivery.id);
    // Lookup O(1) por ID: mover a rota não deve varrer todas as paradas N vezes.
    const byId = new Map(pendingStopGroups.map(g=>[g.representative.id,{...g.representative,order_locked:g.locked,is_urgent:g.urgent}] as const));

    return orderIds
      .map((id) => byId.get(id))
      .filter(Boolean)
      .map((delivery) => {
        const customer = getCustomerById(delivery!.customer_id);
        const point = optimizerResolvedPoints[delivery!.id] || null;

        return {
          delivery: delivery!,
          customer,
          point,
          approximate: optimizerApproximateIds.includes(delivery!.id),
        };
      });
  }, [
    getCustomerById,
    optimizerApproximateIds,
    optimizerOrder,
    optimizerResolvedPoints,
    pendingDeliveries,
    pendingStopGroups,
  ]);

  const circuitComparison = useMemo(() => {
    if (!optimizerOrigin || optimizerStale || optimizerRows.length !== optimizerPreviousOrder.length) return null;
    const byId = new Map(optimizerRows.map(row => [row.delivery.id,row] as const));
    const previous = optimizerPreviousOrder.map(id=>byId.get(id));
    if (previous.some(row=>!row) || optimizerRows.some(row=>row.approximate)) return null;
    const before=optimizerRoadMatrix?roadCircuitMeters(optimizerRoadMatrix,optimizerPreviousOrder):geometricCircuitMeters(optimizerOrigin,previous as typeof optimizerRows);
    const after=optimizerRoadMatrix?roadCircuitMeters(optimizerRoadMatrix,optimizerRows.map(row=>row.delivery.id)):geometricCircuitMeters(optimizerOrigin,optimizerRows);
    return before===null||after===null?null:{before,after};
  },[optimizerOrigin,optimizerRows,optimizerPreviousOrder,optimizerRoadMatrix,optimizerStale]);

  // Clientes com telefone para disparo de aviso de saída
  const hasPhysicalCash = useMemo(
    () => hasPhysicalCashForRoute(sortedDeliveries, route.change_money),
    [route.change_money, sortedDeliveries],
  );

  const hasCompletedForCashCopy = sortedDeliveries.some(delivery => delivery.completed === true && !isCancelledSiteDelivery(delivery));

  const departureChecklist = useMemo(() => deliveries.map((delivery) => {
    const customer = getCustomerById(delivery.customer_id);
    return {
      id: delivery.id,
      name: customer?.name || delivery.customer_name || 'Cliente',
      drinks: delivery.drinks?.trim() || '',
      change: deriveDeliveryPaymentState(delivery) === 'collect_on_delivery' &&
        delivery.payment_method === 'dinheiro' &&
        Number.isFinite(delivery.change_for) && Number(delivery.change_for) > 0
        ? Number(delivery.change_for) : 0,
      missingAddress: !delivery.address_string?.trim(),
      missingConfirmation:
        delivery.origin === 'ifood' &&
        !orderConfirmationCode(delivery.confirmation_code),
    };
  }), [deliveries, getCustomerById]);

  const departureDrinks = departureChecklist.filter((item) => item.drinks);
  const departureChange = departureChecklist.filter((item) => item.change > 0);
  const departureWarnings = departureChecklist.filter(
    (item) => item.missingAddress || item.missingConfirmation,
  );

  const clientsWithPhone = useMemo(() => deliveries
    .map((d) => {
      const cust = getCustomerById(d.customer_id);
      const phone = d.phone || cust?.phone;
      return {
        id: d.id,
        name: cust?.name || 'Cliente',
        phone,
        orderId: d.order_id
      };
    })
    .filter((c) => !!c.phone), [deliveries, getCustomerById]);

  let routeDuration = '';
  if (isCompleted && startedAt && route.end_time) {
    const start = firstValidTimestamp(startedAt);
    const end = firstValidTimestamp(route.end_time);
    const diffMins =
      start && end ? Math.floor((end.getTime() - start.getTime()) / 60000) : -1;

    if (diffMins >= 0) {
      const hrs = Math.floor(diffMins / 60);
      const mins = diffMins % 60;
      routeDuration = hrs > 0 ? `${hrs}h${mins}m` : `${mins}min`;
    }
  }

  const getPreviousRoute = (): Route | null => {
    if (!allRoutes?.length || !operationalRouteDateKey) return null;

    const currentStartMs = startedAt
      ? firstValidTimestamp(startedAt)?.getTime()
      : null;

    const uniqueDriverName = motoboyObj && motoboys.filter(m => m.name === motoboyObj.name).length === 1;
    const candidates = allRoutes
      .filter((candidate) => {
        if (candidate.id === route.id) return false;
        if (candidate.motoboy_id) {
          if (candidate.motoboy_id !== (route.motoboy_id || motoboyObj?.id)) return false;
        } else {
          if (!motoboyObj || candidate.motoboy_name !== motoboyObj.name ||
              !uniqueDriverName) return false;
        }
        if (candidate.status !== 'fechada') return false;
        if (!candidate.end_time) return false;

        const candidateDate = routeDate(candidate);
        if (!candidateDate || dateKey(candidateDate) !== operationalRouteDateKey) {
          return false;
        }

        const candidateEndMs =
          firstValidTimestamp(candidate.end_time)?.getTime();

        if (!candidateEndMs) return false;

        if (currentStartMs && candidateEndMs > currentStartMs) {
          return false;
        }

        return true;
      })
      .sort((a, b) => {
        const endA =
          firstValidTimestamp(a.end_time)?.getTime() ??
          Number.NEGATIVE_INFINITY;
        const endB =
          firstValidTimestamp(b.end_time)?.getTime() ??
          Number.NEGATIVE_INFINITY;

        return endB - endA;
      });

    return candidates[0] || null;
  };

  // Preparar apenas enquanto o painel estiver aberto. Nenhum envio ou cópia na prévia.
  const previewInput = useMemo(() => !isCopyMenuOpen || isPrivacyMode ? null : ({
    route, pendingDeliveries, sortedDeliveries, getCustomerById, ifoodConfirmationMode,
    messageDetailMode, storeAddress: storeSettings?.storeAddress || 'Patos de Minas, MG',
    previous: getPreviousRoute(), previewKind,
  } as const), [isCopyMenuOpen, isPrivacyMode, route, pendingDeliveries, sortedDeliveries,
    customers, getCustomerById, ifoodConfirmationMode, messageDetailMode, storeSettings?.storeAddress,
    allRoutes, motoboys, previewKind]);
  const [preview, setPreview] = useState<{input: typeof previewInput; text: string} | null>(null);
  useEffect(() => {
    if (!previewInput) { setPreview(null); return; }
    let current = true;
    const input = previewInput;
    async function prepare() {
      try {
        const text = input.previewKind === 'cash'
          ? routeCashScopeMessage(input.route.name, input.sortedDeliveries, input.route.change_money || 0, input.getCustomerById, 'pending')
          : (await generateRouteMessages(input.route, input.pendingDeliveries, input.storeAddress,
            input.getCustomerById, input.previous, input.ifoodConfirmationMode, input.messageDetailMode))
            .messages[input.previewKind === 'route' ? 0 : 1];
        if (current) setPreview({ input, text: text || 'Prévia indisponível' });
      } catch { if (current) setPreview({ input, text: 'Prévia indisponível' }); }
    }
    void prepare();
    return () => { current = false; };
  }, [previewInput]);

  const confirmStartRoute = async (signature:string) => {
    if (actionBusy) return;
    setActionBusy(true);
    const startedMs = Date.now();
    try {
      await safeRouteHaptic();
      await startRoute(route.id,signature);
      setDepartureChecklistOpen(false);
      await safeRouteHaptic(true);
      const latencyMs = Date.now() - startedMs;
      recordActionLatency('route_start', latencyMs, 'confirmed');
      if (latencyMs >= 2000) console.info('[DFL R220-R4] Inicio de rota confirmado', { totalMs: latencyMs });
      toast.success('Rota iniciada.', { description: latencyMs >= 4000
        ? `Checklist salvo após ${(latencyMs / 1000).toFixed(1).replace('.', ',')} s de confirmação.`
        : 'Checklist conferido e horário real de saída registrado.' });
    } catch (error) {
      recordActionLatency('route_start', Date.now() - startedMs, 'failed');
      toast.error(error instanceof Error ? error.message : 'Não foi possível iniciar a rota.');
    } finally { setActionBusy(false); }
  };

  const handleSyncSiteRoute = async () => {
    if (actionBusy||routeActionLock.current||!routeToolsOwner) return;
    const owner=routeToolsOwner;
    const sameOwner=()=>useAppStore.getState().user?.uid===owner;
    routeActionLock.current=true;
    setActionBusy(true);

    try {
      await startRoute(route.id);
      if(!sameOwner())return;

      if (Capacitor.isNativePlatform()) {
        void Haptics.notification({
          type: NotificationType.Success,
        }).catch(() => undefined);
      }

      toast.success('Reprocessamento confirmado.', {
        description:'O serviço concluiu a solicitação de integração. A saída física permanece registrada; entrega de mensagens não foi verificada.',
      });
    } catch (error) {
      if(sameOwner())toast.error(
        error instanceof Error
          ? error.message
          : 'Não foi possível confirmar a integração com o Site.',
      );
    } finally {
      routeActionLock.current=false;
      setActionBusy(false);
    }
  };

  const handleDepartureReady = async (ready: boolean,signature?:string) => {
    if (actionBusy) return;
    if(ready&&!signature){setDepartureChecklistOpen(true);return;}
    setActionBusy(true);
    try {
      if (!ready && !await confirmOperationalAction({title:'Voltar à montagem',description:'Desfazer a conferência da rota? A saída física não será registrada por esta ação.',confirmLabel:'Voltar à montagem',danger:true})) return;
      await setRouteDepartureReady(route.id, ready,signature);
      if(ready)setDepartureChecklistOpen(false);
      await safeRouteHaptic(true);
      toast.success(ready ? 'Rota pronta para sair.' : 'Rota voltou à montagem.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível confirmar prontidão.');
    } finally { setActionBusy(false); }
  };

  const handleStartRoute = async () => {
    if (actionBusy) return;
    await safeRouteHaptic();
    setDepartureChecklistOpen(true);
  };

  const handleCloseRoute = async () => {
    if (actionBusy || routeActionLock.current) return;
    routeActionLock.current = true;
    setActionBusy(true);
    const closeStartedAt = Date.now();
    let closePersisted = false;

    try {
      await closeRoute(route.id);
      closePersisted = true;
      recordActionLatency('route_close', Date.now() - closeStartedAt, 'confirmed');

      await safeRouteHaptic(true);

      const pendingIfood =
        useAppStore
          .getState()
          .ifoodPendingConfirmations
          .filter(
            (item) =>
              item.route_id === route.id &&
              (item.status || 'pending') === 'pending',
          );

      if (isReview) {
        toast.success('Conferência concluída.', {description:'Encerramento original preservado.'});
      } else if (pendingIfood.length > 0) {
        const params = new URLSearchParams();

        if (operationalRouteDateKey) {
          params.set('date', operationalRouteDateKey);
        }

        params.set('route', route.id);
        params.set(
          'routeName',
          route.name || 'Rota finalizada',
        );

        const href = `/confirmacoes?${params.toString()}`;

        toast.success('Rota finalizada!', {
          description:
            `${pendingIfood.length} pedido${
              pendingIfood.length === 1 ? '' : 's'
            } aguardando confirmação no iFood.`,
          action: {
            label: 'Confirmar iFood',
            onClick: () => router.push(href),
          },
        });
      } else {
        toast.success('Rota finalizada!', {
          description:
            'Enviada para as rotas concluídas.',
        });
      }

      setIsOpen(false);
    } catch (error) {
      if (!closePersisted) recordActionLatency('route_close', Date.now() - closeStartedAt, 'failed');
      toast.error(
        error instanceof Error
          ? error.message
          : 'Não foi possível finalizar a rota.',
      );
    } finally {
      routeActionLock.current = false;
      setActionBusy(false);
    }
  };

  const handleDeleteEmptyRoute = async () => {
    if (actionBusy || routeActionLock.current) return;
    routeActionLock.current = true;
    setActionBusy(true);
    try {
      if(!await confirmOperationalAction({title:'Excluir rota vazia?',description:'Esta rota ainda não foi iniciada e não possui pedidos. A exclusão é permanente.',confirmLabel:'Excluir rota',danger:true}))return;
      await safeRouteHaptic();
      await deleteRoute(route.id);
      toast.success('Rota excluída.');
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Não foi possível excluir a rota.',
      );
    } finally {
      routeActionLock.current = false;
      setActionBusy(false);
    }
  };

  const confirmReopenRoute = async () => {
    if (actionBusy || routeActionLock.current) return;
    routeActionLock.current = true;
    setActionBusy(true);
    try {
      await safeRouteHaptic();
      await reopenRoute(route.id);
      setIsReopenModalOpen(false);
      toast.success('Rota reaberta para correções.');
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Não foi possível reabrir a rota.',
      );
    } finally {
      routeActionLock.current = false;
      setActionBusy(false);
    }
  };

  const copyCashScope=async(scope:'all'|'pending')=>{
    if(routeCopyLock.current||routeCardBusy)return;
    routeCopyLock.current=true;setRouteCopyBusy(true);
    try{
      await navigator.clipboard.writeText(routeCashScopeMessage(route.name,sortedDeliveries,route.change_money||0,getCustomerById,scope));
      toast.success('Conferência de dinheiro copiada.',{description:scope==='all'?'Inclui baixadas, sem orientar nova cobrança.':'Somente pedidos pendentes.'});
      setIsCopyMenuOpen(false);
    }catch{toast.error('Não foi possível copiar a conferência.');}
    finally{routeCopyLock.current=false;setRouteCopyBusy(false);}
  };
  // Copiar a rota (completa ou só as mudanças) passa a ser a referência da próxima comparação.
  const describeStop = (item: Delivery) => ({ name: getCustomerById(item.customer_id)?.name || item.customer_name || 'Cliente', collection: driverCollectionInstruction(item) });
  const rememberSharedRoute = () => {
    if (isVirtualRoute || isCompleted) return;
    void updateRoute(route.id, { shared_snapshot: routeShareSnapshot(route, routeRows, describeStop, new Date().toISOString()) })
      .catch(() => toast.warning('A cópia foi feita, mas não ficou registrada para comparar mudanças.'));
  };
  const pendingUpdates = isCompleted || isVirtualRoute ? [] : routeUpdates(route.shared_snapshot, route, routeRows, describeStop);
  const copyRouteUpdates = async () => {
    if (routeCopyLock.current || !pendingUpdates.length) return;
    routeCopyLock.current = true;
    setRouteCopyBusy(true);
    try {
      await navigator.clipboard.writeText(routeUpdatesMessage(route, pendingUpdates));
      toast.success('Atualizações copiadas.', { description: 'Envie ao motoboy: copiar não confirma o envio.' });
      rememberSharedRoute();
    } catch { toast.error('Não foi possível copiar. Verifique a permissão da área de transferência.'); }
    finally { routeCopyLock.current = false; setRouteCopyBusy(false); }
  };

  const handleCopyMessage = async (msgType: 1 | 2 | 3) => {
    if (routeCopyLock.current || routeCardBusy) return;
    routeCopyLock.current = true;
    setRouteCopyBusy(true);
    try {
      await safeRouteHaptic();
      const storeAddr = storeSettings?.storeAddress || 'Patos de Minas, MG';
      const result = await generateRouteMessages(route, pendingDeliveries, storeAddr, getCustomerById, getPreviousRoute(), ifoodConfirmationMode, messageDetailMode);
      if (result.hasFuzzyAddresses && result.fuzzyList.length > 0 && msgType === 1) {
        setCurrentFuzzyList(result.fuzzyList);
        setPendingActionType('copy1');
        setFuzzyModalOpen(true);
        return;
      }
      await copyGeneratedRouteMessage(msgType, result.messages);
    } catch (error) {
      console.error('[ROUTE COPY]', error);
      toast.error('Não foi possível preparar a mensagem. Tente novamente.');
    } finally {
      routeCopyLock.current = false;
      setRouteCopyBusy(false);
    }
  };

  const copyGeneratedRouteMessage = async (msgType: 1 | 2 | 3, messages: string[]) => {
    const message = messages[msgType - 1];
    if (!message?.trim()) throw new Error('Mensagem sem conteúdo');
    if (!navigator.clipboard?.writeText) throw new Error('Área de transferência indisponível');
    await navigator.clipboard.writeText(message);
    if (msgType === 1) rememberSharedRoute();
    const feedback = {
      1: ['Rota e contatos copiados!', 'Paradas, endereços, contatos e mapa prontos para o WhatsApp.'],
      2: ['Checklist de saída copiado!', ifoodConfirmationMode === 'motoboy' ? 'Bebidas, ID iFood, códigos e link oficial de confirmação.' : 'Bebidas, maquininha e códigos prontos para conferência.'],
      3: ['Dinheiro da rota copiado!', 'Recebimentos, trocos e retorno físico por parada prontos.'],
    }[msgType];
    toast.success(feedback[0], { description: feedback[1] });
    setFuzzyModalOpen(false);
    setPendingActionType(null);
    setIsCopyMenuOpen(false);
  };

  const executeCopyAction = async (msgType: 1 | 2 | 3, messages?: string[]) => {
    if (routeCopyLock.current || routeCardBusy) return;
    routeCopyLock.current = true;
    setRouteCopyBusy(true);
    try {
      const storeAddr = storeSettings?.storeAddress || 'Patos de Minas, MG';
      const prepared = messages || (await generateRouteMessages(route, pendingDeliveries, storeAddr, getCustomerById, getPreviousRoute(), ifoodConfirmationMode, messageDetailMode)).messages;
      await copyGeneratedRouteMessage(msgType, prepared);
    } catch (error) {
      console.error('[ROUTE COPY]', error);
      toast.error('Não foi possível copiar. Verifique a permissão da área de transferência.');
    } finally {
      routeCopyLock.current = false;
      setRouteCopyBusy(false);
    }
  };

  const saveRouteCard = () => {
    if (!routeCardPreview) return;
    const link = document.createElement('a');
    link.href = routeCardPreview.dataUrl;
    link.download = routeCardPreview.filename;
    link.click();
    toast.success('Imagem salva.');
  };

  const copyRouteCardMessage = async () => {
    if (!routeCardPreview) return;
    try {
      await navigator.clipboard.writeText(routeCardPreview.message);
      toast.success('Mensagem copiada.');
    } catch {
      toast.error('Não foi possível copiar a mensagem.');
    }
  };

  const sendRouteCard = async () => {
    const preview = routeCardPreview;
    if (!preview || routeCardLock.current) return;
    routeCardLock.current = true;
    setRouteCardBusy(true);
    try {
      const { message, mode, filename, dataUrl } = preview;
      if (Capacitor.isNativePlatform()) {
        const saved = await Filesystem.writeFile({ path: `dfl-rotas/${filename}`, data: dataUrl.split(',')[1], directory: Directory.Cache, recursive: true });
        await Share.share({ title: `${route.name} · ${route.motoboy_name}`, text: message, files: [saved.uri], dialogTitle: mode === 'checklist' ? 'Compartilhar checklist com imagem' : 'Compartilhar rota completa' });
      } else {
        const blob = await (await fetch(dataUrl)).blob();
        const file = new File([blob], filename, { type: 'image/png' });
        if (navigator.share && navigator.canShare?.({ files: [file] })) await navigator.share({ title: route.name, text: message, files: [file] });
        else {
          saveRouteCard();
          await navigator.clipboard.writeText(message);
          toast.success('Imagem salva e mensagem copiada.');
        }
      }
      // No Android e no Web Share, concluir o diálogo não prova o envio ao destinatário.
      toast.success('Compartilhamento preparado.', { description: preview.usedRealMap ? 'Confira o destinatário e envie no aplicativo escolhido.' : 'Confira o destinatário; imagem operacional sem mapa fictício.' });
      setRouteCardPreview(null);
    } catch (error) {
      if (error instanceof Error && /abort|cancel/i.test(error.name + ' ' + error.message)) {
        toast.info('Compartilhamento cancelado. O DFL não enviou nenhuma mensagem.');
      } else {
        console.error('[ROUTE CARD]', error);
        toast.error('Imagem indisponível. Copie a rota em texto.');
      }
    } finally {
      routeCardLock.current = false;
      setRouteCardBusy(false);
    }
  };

  const shareRouteCard = async (mode: 'full' | 'checklist' = 'full') => {
    if (routeCardBusy || routeCardLock.current) return;
    routeCardLock.current = true;
    setRouteCardBusy(true);
    try {
      const storeAddr = storeSettings?.storeAddress || 'Patos de Minas, MG';
      const generated = await generateRouteMessages(route, pendingDeliveries, storeAddr, getCustomerById, getPreviousRoute(), ifoodConfirmationMode, messageDetailMode);
      const message = mode === 'checklist' ? (generated.messages[1] || '') : [generated.messages[0], generated.messages[1]].filter(Boolean).join('\n\n');
      if (mode === 'full' && generated.hasFuzzyAddresses) {
        toast.error('Confira os endereços incompletos antes de compartilhar.', { description: 'Use o texto da rota para revisar os endereços e o link de navegação.' });
        await navigator.clipboard.writeText(message);
        setIsCopyMenuOpen(false);
        return;
      }
      const storeLat = Number(storeSettings?.storeLatitude);
      const storeLng = Number(storeSettings?.storeLongitude);
      const storePoint = Number.isFinite(storeLat) && Number.isFinite(storeLng)
        ? { lat: storeLat, lng: storeLng }
        : extractLatLngFromMapsUrl(storeSettings?.storeMapsLink);
      const stopPoints = Object.fromEntries(
        pendingStopGroups.map((group) => {
          const delivery = group.representative;
          const customer = getCustomerById(delivery.customer_id);
          const point = (!optimizerApproximateIds.includes(delivery.id) ? optimizerResolvedPoints[delivery.id] : undefined) || extractLatLngFromMapsUrl(delivery.maps_link) || extractLatLngFromMapsUrl(customer?.maps_link);
          return [delivery.id, point ? `${point.lat},${point.lng}` : null];
        }),
      );
      // Mesmo nome da mensagem de texto: o cadastro atual, com o do pedido como reserva.
      const namedDeliveries = pendingDeliveries.map(item => ({ ...item, customer_name: getCustomerById(item.customer_id)?.name || item.customer_name }));
      const card = await buildRouteShareCard(route, namedDeliveries, storeAddr, {
        origin: storePoint ? `${storePoint.lat},${storePoint.lng}` : null,
        stops: stopPoints,
      }, ifoodConfirmationMode, messageDetailMode);
      setRouteCardPreview({ dataUrl: card.dataUrl, message, mode, usedRealMap: card.usedRealMap, filename: `rota-${route.id}-${Date.now()}.png` });
      setIsCopyMenuOpen(false);
    } catch (error) {
      if (error instanceof Error && /abort|cancel/i.test(error.name + ' ' + error.message)) {
        toast.info('Compartilhamento cancelado. O DFL não enviou nenhuma mensagem.');
      } else {
        console.error('[ROUTE CARD]', error);
        toast.error('Imagem indisponível. Copie a rota em texto.');
      }
    } finally {
      routeCardLock.current = false;
      setRouteCardBusy(false);
    }
  };

  const getCurrentOrigin = async (): Promise<{ point: LatLngPoint | null; label: string }> => {
    const storedPoint = storedOriginPoint(storeSettings);
    if (storedPoint) {
      setOptimizerLocationError('');
      setOptimizerLocationFailure(null);
      return { point: storedPoint, label: 'Loja · origem precisa salva' };
    }
    const storeAddress = storeSettings?.storeAddress?.trim();
    // Geocodificar apenas "Patos de Minas, MG" falseia a origem no centro.
    if (storeAddress && hasSpecificStoreAddress(storeAddress)) {
      try {
        const point = await geocodeStoreAddress(storeAddress);
        await updateStoreSettings({ storeLatitude: point.lat, storeLongitude: point.lng });
        setOptimizerLocationError('');
        setOptimizerLocationFailure(null);
        return { point, label: 'Loja · endereço completo cadastrado' };
      } catch (error) { console.warn('Endereço da loja não localizado:', error); }
    }
    try {
      const point = await requestDeviceLocation();
      setOptimizerLocationFailure(null);
      setOptimizerLocationError('Origem da loja não cadastrada: esta prévia usa sua posição atual, que pode ser diferente da loja. Salve a origem correta em Loja → Configurações.');
      return { point, label: 'GPS atual · origem provisória' };
    } catch (error) {
      setOptimizerLocationFailure(error instanceof LocationFailure ? error.code : 'unknown');
      setOptimizerLocationError(error instanceof Error ? error.message : 'Não foi possível determinar a origem.');
      return { point: null, label: 'Origem indisponível' };
    }
  };

  const buildOptimizerPreview = async () => {
    if (optimizerLock.current || optimizerBusy || pendingStopGroups.length < 2) return;
    optimizerLock.current=true;
    setOptimizerBusy(true);
    setOptimizerRoadMatrix(null);
    setAcceptWorseCircuit(false);

    try {
      const signature=currentOptimizerSignature;
      const representatives = pendingStopGroups.map(g=>({...g.representative,order_locked:g.locked,is_urgent:g.urgent}));
      const previousIds = representatives.map((delivery) => delivery.id);

      const resolvedStops = await Promise.all(
        representatives.map(async (delivery) => {
          const customer = getCustomerById(delivery.customer_id);
          // An order snapshot is authoritative: never borrow another saved destination.
          const savedPoint = extractLatLngFromMapsUrl(delivery.maps_link) || (!delivery.address_string?.trim()?extractLatLngFromMapsUrl(customer?.maps_link):null);
          if (savedPoint) return { delivery, customer, point: savedPoint };

          const address = bestOperationalAddress(
            delivery.address_string,
            customer?.address,
          );

          if (!address) {
            return {
              delivery,
              customer,
              point: null,
            };
          }

          try {
            const point = await geocodeAddress(address);
            return { delivery, customer, point };
          } catch {
            // Provider errors can contain destination text; never log those payloads.
            return { delivery, customer, point: null };
          }
        }),
      );
      const resolvedPoints = Object.fromEntries(
        resolvedStops
          .filter((item): item is typeof item & { point: LatLngPoint } => Boolean(item.point))
          .map((item) => [item.delivery.id, item.point]),
      );
      const approximate = resolvedStops.filter((item) => !item.point);

      const current = await getCurrentOrigin();

      setOptimizerEdited(false);
      setOptimizerSignature(signature);
      setOptimizerPreviousOrder(previousIds);
      setOptimizerResolvedPoints(resolvedPoints);
      setOptimizerApproximateIds(approximate.map((item) => item.delivery.id));
      setOptimizerOrigin(current.point);
      setOptimizerOriginLabel(current.label);

      if (!current.point) {
        setOptimizerOrder(previousIds);
        setOptimizerOpen(true);
        toast.warning('Não foi possível obter a localização.', {
          description: 'Autorize a localização para este site ou salve a posição da loja nas configurações.',
        });
        return;
      }

      const smartStops = resolvedStops.map(({ delivery, customer, point }) => ({ delivery, customer, point }));
      const matrix=await fetchRoadMatrix(current.point,smartStops);
      setOptimizerRoadMatrix(matrix);
      const nextIds = (matrix?buildRoadRoutePreview(matrix,smartStops):buildReturnAwareRoutePreview(current.point,smartStops)).map((item) => item.delivery.id);

      setOptimizerOrder(nextIds);
      setOptimizerOpen(true);

      if (Capacitor.isNativePlatform()) {
        void Haptics.impact({ style: ImpactStyle.Medium }).catch(() => undefined);
      }
    } finally {
      optimizerLock.current=false;
      setOptimizerBusy(false);
    }
  };

  const moveOptimizerItem = (index: number, direction: -1 | 1) => {
    if(optimizerBusy||optimizerStale||optimizerRows[index]?.delivery.order_locked||optimizerRows[index+direction]?.delivery.order_locked||optimizerRows[index]?.delivery.is_urgent||optimizerRows[index+direction]?.delivery.is_urgent)return;
    setAcceptWorseCircuit(false);
    const applyMove = () => { setOptimizerOrder((current) => {
      const next = [...current];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    setOptimizerEdited(true); };
    const documentWithTransition = typeof document === 'undefined' ? null : document as Document & { startViewTransition?: (callback: () => void) => unknown };
    if (documentWithTransition?.startViewTransition && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      documentWithTransition.startViewTransition(() => flushSync(applyMove));
    } else applyMove();
  };

  const applyOptimizerOrder = async () => {
    if (optimizerLock.current||optimizerBusy||optimizerOrder.length < 2 || !optimizerOrigin||optimizerStale) return;
    if(circuitComparison&&circuitComparison.after>circuitComparison.before+0.01&&!acceptWorseCircuit)return;
    const latest=useAppStore.getState().deliveries.filter(d=>d.route_id===route.id&&!isCancelledSiteDelivery(d));
    const latestGroups=groupDeliveriesByStop(latest).flatMap(g=>g.pending.length?[{...g,representative:g.pending[0],deliveries:g.pending,completed:[]}]:[]);
    if(previewSignature(latestGroups)!==optimizerSignature){toast.warning('A rota mudou. Refaça a prévia.');return;}
    optimizerLock.current=true;
    setOptimizerBusy(true);
    const feedbackId = `dfl-optimizer-${route.id}`;
    const optimizerOwner=useAppStore.getState().user?.uid;
    toast.loading('Salvando nova ordem da rota…', { id: feedbackId, duration: Infinity });

    try {
      const now = new Date().toISOString();

      const expandedOrder = optimizerOrder.flatMap((id) => {
        const delivery = pendingDeliveries.find((item) => item.id === id);
        if (!delivery) return [];
        const key = deliveryStopKey(delivery);
        return pendingDeliveries
          .filter((item) => deliveryStopKey(item) === key)
          .map((item) => item.id);
      });

      await setDeliveryOrder(
        route.id,
        expandedOrder,
        {
          metadata: {
            // O otimizador nunca cria trava em massa. Travas explícitas permanecem
            // intactas porque setDeliveryOrder só altera os metadados informados aqui.
            order_source: optimizerEdited ? 'manual' : 'smart',
            order_updated_at: now,
            order_smart_route_id: route.id,
          },
        },
      );
      setLastAppliedOrder(optimizerPreviousOrder);
      setOptimizerOpen(false);

      if(useAppStore.getState().user?.uid===optimizerOwner)toast.success(optimizerEdited ? 'Ordem manual aplicada.' : 'Ordem inteligente aplicada.', {
        id:feedbackId,
        description: optimizerEdited ? 'A sequência foi salva sem criar travas automáticas.' : 'A sequência continua livre para encaixar novas paradas.',
      });
      else toast.dismiss(feedbackId);
    } catch (error) {
      console.error('[DFL V60] Falha ao persistir ordem mista:', error);
      if(useAppStore.getState().user?.uid===optimizerOwner){
       const title='Ordem da rota sem confirmação.';
       if(optimizerOwner)feedbackWithDetails('error',title,{owner:optimizerOwner,title,summary:operationalErrorExplanation(error),rows:[]},{id:feedbackId,duration:9000});
       else toast.error(title,{id:feedbackId});
      }else toast.dismiss(feedbackId);
    } finally {
      optimizerLock.current=false;
      setOptimizerBusy(false);
    }
  };

  const undoOptimizerOrder = async () => {
    if (!lastAppliedOrder?.length) return;

    try {
      await setDeliveryOrder(
        route.id,
        lastAppliedOrder,
        {
          metadata: {
            order_locked: false,
            order_source: 'manual',
            order_updated_at: new Date().toISOString(),
          },
        },
      );
      setLastAppliedOrder(null);

      if (Capacitor.isNativePlatform()) {
        void Haptics.impact({ style: ImpactStyle.Medium }).catch(() => undefined);
      }

      toast.success('Ordem anterior restaurada.');
    } catch {
      toast.error('Não foi possível restaurar a ordem anterior.');
    }
  };

  const handleOpenMaps = async () => {
    await safeRouteHaptic();

    const stops = pendingStopGroups.map((group) => {
      const d = group.representative;
      const cust = getCustomerById(d.customer_id);
      return resolveStopLocation(d, cust?.maps_link);
    });

    if (stops.length === 0) return;

    const storeAddr = storeSettings?.storeAddress || 'Patos de Minas, MG';
    const mapUrl = buildGoogleMapsRouteUrl(storeAddr, stops);

    window.open(mapUrl, '_blank');
  };

  return (
    <div data-dfl-op-route="true" data-dfl-op-route-state={isNotStarted ? "montando" : isInProgress ? "na-rua" : "concluida"} data-dfl-op-route-expanded={isOpen ? "true" : "false"} className={clsx("overflow-hidden rounded-[20px] border transition-colors duration-150 relative", isNotStarted ? "bg-zinc-900 border-zinc-700/80" : isInProgress ? "bg-zinc-900 border-zinc-600/70" : "bg-emerald-500/10 border-emerald-500/30 shadow-[0_0_15px_rgba(16,185,129,0.05)]")}>
      {!isOpen && totalDeliveries > 0 && isInProgress && !isCompleted && (
        <div className="absolute top-0 left-0 h-1 bg-zinc-800 w-full">
          <div role="progressbar" aria-label={`Progresso da rota ${route.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressPercent} className="h-full bg-emerald-500 transition-all duration-500" style={{ width: `${progressPercent}%` }} />
        </div>
      )}
      <button type="button" data-dfl-route-header="true" onClick={toggleRouteOpen} aria-expanded={isOpen} aria-label={onCollapse&&isOpen?`Recolher detalhes da ${route.name}`:`${route.name} · ${route.motoboy_name} · ${isOpen ? 'Recolher' : 'Expandir'} detalhes da rota`} className="grid min-h-14 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 pt-3 pb-0 text-left transition-transform active:scale-[0.99] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-emerald-400 motion-reduce:transition-none">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className={clsx('flex h-10 w-10 items-center justify-center rounded-xl transition-colors shrink-0', isNotStarted ? 'bg-zinc-800 text-zinc-400' : isInProgress ? 'bg-sky-500/20 text-sky-400' : 'bg-emerald-500/20 text-emerald-500')}>
            <Bike size={22} />
          </div>
          <div className="flex min-w-0 flex-col text-left">
            <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <p className={clsx("min-w-0 break-words font-heading text-base font-bold leading-tight min-[390px]:text-lg", isCompleted ? "text-emerald-400" : "text-zinc-50")}>{route.name}</p>
              {isNotStarted && <span className="shrink-0 rounded-full bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">Montando</span>}
              {isInProgress && <span className="rounded-full bg-sky-500 px-2 py-0.5 text-[9px] font-bold uppercase text-white shadow-sm shadow-sky-500/30">{isReview ? "Em conferência" : "Na rua"}</span>}
            </div>
            {!isOpen && !isCompleted && pendingDeliveriesCount>0 && <span className="mt-0.5 text-[10px] text-zinc-400">{pendingStopsCount===pendingDeliveriesCount?`${pendingDeliveriesCount} pendente${pendingDeliveriesCount!==1?'s':''}`:`${pendingDeliveriesCount} ${pendingDeliveriesCount===1?'pedido':'pedidos'} · ${pendingStopsCount} ${pendingStopsCount===1?'parada':'paradas'}`}</span>}

          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <div className="flex min-w-0 flex-col items-end gap-1">
            {totalDeliveries > 0 && <span data-dfl-route-revenue="true" className="text-sm font-black tabular-nums text-zinc-100" aria-label="Vendas da rota">{isPrivacyMode ? 'R$ •••' : routeRevenue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</span>}
          {!isCompleted ? (
            closingRoute || (pendingDeliveriesCount === 0 && totalDeliveries > 0) ? (
              <span className="max-w-[100px] rounded-lg bg-emerald-500/15 px-2 py-1 text-center text-[10px] font-bold leading-tight text-emerald-300">{closingRoute ? 'Conferindo fechamento…' : isReview ? 'Conferência pendente' : 'A finalizar'}</span>
            ) : totalDeliveries > 0 ? <span className="text-[10px] font-medium text-zinc-500">Total dos pedidos</span> : null
          ) : (
            <div className="flex min-w-0 items-center gap-1.5">
              {routeDuration && (
                <div className="hidden min-[440px]:flex items-center gap-1 bg-zinc-800/80 border border-zinc-700/50 px-2.5 py-1 rounded-full">
                  <Timer size={12} className="text-zinc-400" />
                  <span className="text-zinc-300 font-bold text-[10px]">{routeDuration}</span>
                </div>
              )}
              <div className="flex max-w-[115px] min-[390px]:max-w-[145px] items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-1">
                <CheckCircle2 size={14} className="text-emerald-400" />
                <span className="truncate text-emerald-400 font-bold text-[10px]">
                  Rota concluída
                </span>
              </div>
            </div>
          )}
          </div>
          <ChevronDown size={18} className={clsx('shrink-0 text-zinc-500 transition-transform duration-200', isOpen && 'rotate-180')} />
        </div>
      </button>

      <div className="mx-3 mb-1 flex items-center gap-2 pl-[50px]">
        {route.motoboy_id&&motoboyObj?.id===route.motoboy_id&&ownerCanOpenSettlement&&!hideMotoboyActions&&!isVirtualRoute?<button type="button" aria-label={`Motoboy ${route.motoboy_name}`} onClick={()=>{void safeRouteHaptic();router.push(withCurrentOperationalReturnTo(`/motoboys/details?id=${encodeURIComponent(route.motoboy_id!)}`,true));}} className="inline-flex min-h-11 min-w-0 items-center gap-1.5 text-left text-xs font-semibold text-sky-300"><MotoIcon size={15} className="shrink-0"/><span className="break-words">{route.motoboy_name}</span><ArrowRight size={12} className="shrink-0"/></button>:<span className="flex min-h-8 items-center gap-1.5 text-xs font-semibold text-zinc-400"><MotoIcon size={13}/>{route.motoboy_name}</span>}
      </div>
      {/* DE07: o cartão recolhido já diz o que conferir, sem painel à parte. */}
      {pendingUpdates.length > 0 && <div data-route-updates className="mx-3 mb-2 rounded-2xl bg-amber-500/10 p-3">
        <p className="flex items-center gap-2 text-xs font-bold text-amber-200"><RotateCcw size={14} aria-hidden="true"/>A rota recebeu alterações</p>
        <p className="mt-1 text-[11px] text-zinc-400">{routeUpdatesSummary(pendingUpdates)}</p>
        <button type="button" disabled={routeCopyBusy} onClick={() => void copyRouteUpdates()} className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-amber-400/40 text-xs font-bold text-amber-100 disabled:opacity-40"><Copy size={14} aria-hidden="true"/>Copiar atualizações</button>
      </div>}
      {!isOpen && !isCompleted && routeChecks.length > 0 && <button type="button" onClick={toggleRouteOpen} className="mx-3 mb-1 flex min-h-11 w-[calc(100%-24px)] items-center justify-between gap-2 border-t border-zinc-800/80 text-left text-[11px]">
        <span className="min-w-0 font-bold text-amber-300">Conferir {routeChecks.join(' e ')}</span>
        <span className="inline-flex shrink-0 items-center gap-1 font-bold text-emerald-300">Abrir rota <ArrowRight size={12}/></span>
      </button>}
      {isOpen && emptyAssembly && <section data-empty-route="true" aria-label="Rota vazia em montagem" className="space-y-2 border-t border-zinc-800/80 px-3 py-2">
        <button type="button" onClick={()=>{void safeRouteHaptic();router.push(withCurrentOperationalReturnTo('/entregas/nova?route='+encodeURIComponent(route.id),true));}} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-xs font-black text-emerald-300"><Plus size={18}/> Adicionar pedido</button>
        <div className="flex items-center gap-2"><button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo(routeDetailsHref,true))} className="flex min-h-11 flex-1 items-center justify-center gap-1 text-xs font-bold text-zinc-400">Ver detalhes da rota <ArrowRight size={14}/></button><button type="button" disabled={actionBusy} onClick={handleDeleteEmptyRoute} aria-label="Excluir Rota Vazia" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-red-500/20 text-red-400 disabled:opacity-40"><Trash2 size={17}/></button></div>
      </section>}
      {returnedCount>0 && <div role="status" className="mx-3 mb-2 rounded-xl border border-amber-500/25 bg-amber-500/[.06] px-3 py-2 text-xs text-amber-200">{returnedCount} {returnedCount===1?'retorno':'retornos'} à loja nesta rota · <button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/entregas/retornos',true))} className="font-black underline">Ver pendências</button></div>}
      {closingRoute && <div role="status" aria-live="polite" className="mx-3 mb-2 rounded-xl border border-sky-500/25 bg-sky-500/10 px-3 py-2 text-[11px] font-semibold text-sky-200">Última entrega salva. Conferindo e fechando a rota no servidor…</div>}
      {isOpen && !isCompleted && !isVirtualRoute && (totalDeliveries > 0 || returnedCount > 0) && pendingDeliveriesCount === 0 && (
        <div className="mx-3 mb-2 flex min-w-0 items-start gap-2 rounded-xl border border-sky-500/20 bg-sky-500/[.055] px-3 py-2.5 text-[11px] leading-relaxed text-sky-200" role="status" aria-live="polite">
          <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-sky-400" aria-hidden="true" />
          <span>{isReview ? 'Revise os dados e conclua a conferência. O encerramento original será preservado.' : storeSettings.autoCloseCompletedRoutes !== false ? 'Todas as paradas foram atendidas. Retornos, se houver, continuam na fila de reentrega.' : 'Todas as paradas foram atendidas. Finalize a rota quando estiver pronto.'}</span>
        </div>
      )}
      {/* DE09/DE10: o resumo muda com a fase e faz parte da própria rota, sem caixa. */}
      {isOpen && totalStops>0 && <section aria-label="Resumo operacional da rota" className="mx-3 space-y-2 border-t border-zinc-800/80 py-3">
        {isNotStarted ? <>
          {route.change_money > 0 && <p className="flex items-baseline justify-between gap-2"><span className="text-[11px] font-semibold text-zinc-400">Fundo de troco</span><strong className="text-base font-black tabular-nums text-zinc-100">{isPrivacyMode ? 'R$ •••••' : `R$ ${amountBR(route.change_money)}`}</strong></p>}
          {changeShortfall > 0 && <LigeiroNote domain="financeiro" text={`Faltam ${isPrivacyMode ? 'R$ •••' : `R$ ${amountBR(changeShortfall)}`} de troco: reforce o fundo ou combine Pix antes da saída.`}/>}
          {routeChecks.includes('código iFood') && <p className="text-xs font-bold text-amber-300">Conferir código iFood antes da entrega.</p>}
        </> : <>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1"><strong className="text-xs font-black tabular-nums text-zinc-100">{totalStops-pendingStopsCount} de {totalStops} {totalStops===1?'parada concluída':'paradas concluídas'}</strong>{route.change_money > 0 && <span className="text-[11px] tabular-nums text-zinc-400">Fundo de troco: {isPrivacyMode ? 'R$ •••••' : `R$ ${amountBR(route.change_money)}`}</span>}</div>
          <div className="flex items-center gap-2"><div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-800"><div className="h-full rounded-full bg-emerald-400" style={{width:`${progressPercent}%`}}/></div><span className="text-[10px] font-bold tabular-nums text-zinc-400">{Math.round(progressPercent)}%</span></div>
          {!isCompleted && nextStopName && <p className="text-[11px] text-zinc-400">Próxima parada na sequência: <strong className="text-zinc-100">{nextStopName}</strong></p>}
        </>}
        {!isVirtualRoute&&<p className="text-[11px] text-zinc-500">{routeOrganizationLabel(pendingDeliveries.length?pendingDeliveries:deliveries,route.id)}</p>}
        {totalDeliveries!==totalStops&&<p className="text-[11px] tabular-nums text-zinc-400">{totalDeliveries} {totalDeliveries===1?'pedido':'pedidos'} · {pendingDeliveriesCount} {pendingDeliveriesCount===1?'pendente':'pendentes'}</p>}
        {/* Sem parada concluída os três filtros mostrariam a mesma lista. */}
        {(pendingStopsCount < totalStops || stopFilter !== 'all') && <OperationalFilterBar<StopFilter> label="Filtrar paradas da rota" value={stopFilter} onChange={changeStopFilter} options={[{value:'all',label:'Todas',count:totalStops},{value:'pending',label:'Pendentes',count:pendingStopsCount},{value:'completed',label:'Concluídas',count:totalStops-pendingStopsCount}]}/>}
      </section>}

      {isOpen && !emptyAssembly && (
        <div className="flex flex-col gap-1 border-t border-zinc-800/80 px-2 pt-2 pb-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-black text-zinc-200">Paradas · {totalStops}</span>
            {!isVirtualRoute&&!isCompleted&&attentionCount>0&&<button type="button" onClick={()=>{setRouteToolsOpen(true);}} className="min-h-9 text-[11px] font-bold text-amber-300">{attentionCount} com atenção</button>}
            {!isCompleted && !isVirtualRoute && clientsWithPhone.length > 0 && (
              <button
                onClick={() => setIsDispatchModalOpen(true)}
                className="flex min-h-11 items-center gap-1.5 px-1 text-xs font-bold text-emerald-300 active:scale-95"
              >
                <Send size={12} /> Avisar Clientes ({clientsWithPhone.length})
              </button>
            )}
          </div>

          {isVirtualRoute && sortedDeliveries.length > 0 && (
            <div
              className={clsx(
                'mb-3 rounded-[20px] border px-4 py-3',
                isRecoveryRoute
                  ? 'border-amber-500/20 bg-amber-500/[.07]'
                  : 'border-sky-500/15 bg-sky-500/[.05]',
              )}
            >
              <p
                className={clsx(
                  'text-xs font-black',
                  isRecoveryRoute ? 'text-amber-300' : 'text-sky-300',
                )}
              >
                {isRecoveryRoute
                  ? 'Entregas em recuperação'
                  : isSiteAwaitingConfirmation
                    ? 'Aguardando confirmação da loja'
                    : 'Aguardando vínculo com rota'}
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                {isRecoveryRoute
                  ? 'A referência de rota destes pedidos não é mais válida. Abra o pedido e corrija o vínculo antes de continuar.'
                  : isSiteAwaitingConfirmation
                    ? 'Estes pedidos chegaram do Site e ainda estão no fluxo comercial. Confirme-os antes de vinculá-los a uma rota real.'
                    : 'Estes pedidos estão válidos, mas ainda não pertencem a uma rota real. Vincule-os antes de iniciar a operação logística.'}
              </p>
            </div>
          )}

          {sortedDeliveries.length === 0 ? (
            <p className="py-4 text-center text-sm text-zinc-600">Nenhuma entrega nesta rota ainda.</p>
          ) : visibleStopGroups.length===0 ? (
            <p role="status" className="rounded-xl border border-zinc-800 py-3 text-center text-xs text-zinc-400">Nenhuma parada neste filtro.</p>
          ) : (
            visibleStopGroups.map((stopGroup) => {
              // A referência do card precisa ser pendente enquanto houver
              // qualquer pedido pendente na parada, mesmo se o primeiro foi baixado.
              const first = stopGroup.pending[0] || stopGroup.representative;
              const physicalStop = stopMeta.get(first.id);
              const cust = getCustomerById(first.customer_id);
              const nearby = neighborMeta.get(first.id);

              return (
                <DeliveryCard
                  key={stopGroup.key}
                  delivery={first}
                  stopDeliveries={stopGroup.deliveries}
                  customer={cust}
                  route={route}
                  isNeighbor={Boolean(nearby)}
                  neighborPosition={nearby?.position}
                  neighborTotal={nearby?.total}
                  position={!first.completed ? physicalStop?.stopNumber : undefined}
                  pendingCount={pendingStopGroups.length}
                />
              );
            })
          )}

          {!isVirtualRoute && !isCompleted && sortedDeliveries.length>0 && route.status==='aberta'&&<section data-dfl-route-tools-r4="true" className="border-t border-zinc-800">
            <button type="button" aria-label="Ferramentas da rota" aria-expanded={showRouteTools} aria-controls={`route-toolbar-${route.id}`} onClick={()=>{void safeRouteHaptic();setRouteToolsOpen(!showRouteTools);setSequenceExpanded(false);setSequenceShowAll(false);}} className="flex min-h-14 w-full items-center gap-3 p-3 text-left"><Wrench size={19} className="shrink-0 text-zinc-400"/><span className="min-w-0 flex-1"><strong className="block text-xs font-black text-zinc-100">Ferramentas da rota</strong><small className="mt-1 block text-[10px] text-zinc-400">Sequência, compartilhamento e trajeto</small></span><ChevronDown size={16} className={clsx('shrink-0 text-zinc-500',showRouteTools&&'rotate-180')}/></button>
            {showRouteTools&&<div id={`route-toolbar-${route.id}`} className="space-y-2 border-t border-zinc-800 p-2">
      {showRouteTools && !isCompleted && !isVirtualRoute && totalStops>0 && (
        <section id={`route-planning-${route.id}`} aria-label="Planejamento e sequência" className="space-y-2 rounded-2xl border border-zinc-800 bg-zinc-950/40 p-2.5">

          {isOpen && !isCompleted && !isVirtualRoute && routePreviewStops.length > 0 && (
        <div className="pb-1" aria-label="Prévia da sequência da rota">
          <div className={`rounded-2xl border px-3 py-2.5 ${isInProgress?'border-amber-500/25 bg-amber-500/[.04]':'border-zinc-800 bg-zinc-950/40'}`}>
            <button type="button" onClick={() => { setSequenceExpanded(value => !value); setSequenceShowAll(false); }} aria-expanded={sequenceExpanded} aria-controls={`sequence-${route.id}`} aria-label={`${sequenceExpanded ? 'Recolher' : 'Expandir'} sequência da ${route.name}`} className="flex min-h-10 w-full items-center justify-between gap-2 text-left">
              <span className="flex items-center gap-1.5 text-[10px] font-black text-sky-300"><MapPinned size={13}/> Sequência da rota</span>
              <span className="flex items-center gap-1 text-[10px] font-bold text-zinc-400">{routePreviewStops.length} parada{routePreviewStops.length===1?'':'s'}<ChevronDown size={14} className={`transition-transform ${sequenceExpanded?'rotate-180':''}`}/></span>
            </button>
            {sequenceExpanded && (
              <div id={`sequence-${route.id}`}>
                <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">{routePreviewStops.slice(0, sequenceShowAll ? undefined : 3).map((stop,index)=><div key={`${stop.number}-${stop.customer}`} className={`flex min-w-0 items-center gap-2 rounded-xl border px-2.5 py-2 ${index===0&&isInProgress?'border-amber-500/35 bg-amber-500/[.08]':'border-zinc-800 bg-zinc-950/45'}`}><span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[11px] font-black ${index===0&&isInProgress?'bg-amber-400 text-zinc-950':'bg-zinc-800 text-zinc-200'}`}>{stop.number}</span><div className="min-w-0 flex-1"><p className="truncate text-[11px] font-bold text-zinc-200">{stop.customer}</p><p className="truncate text-[9px] text-zinc-500">{stop.place}{stop.grouped>1?` · ${stop.grouped} ${stop.grouped===1?'pedido':'pedidos'}`:''}</p></div>{index===0&&isInProgress&&<span className="shrink-0 text-[8px] font-black uppercase text-amber-300">Próxima</span>}</div>)}</div>
                {routePreviewStops.length>3&&<button type="button" onClick={()=>setSequenceShowAll(value=>!value)} aria-expanded={sequenceShowAll} className="mt-2 min-h-10 w-full rounded-lg border border-zinc-800/80 text-[10px] font-black text-sky-300 active:bg-sky-500/5">{sequenceShowAll?'Mostrar apenas 3 paradas':`Ver todas · mais ${routePreviewStops.length-3}`}</button>}
              </div>
            )}
          </div>
        </div>
      )}
          {isNotStarted && <div className="space-y-2">
            <PreRouteIntelligence route={route} deliveries={sortedDeliveries} customers={customers} />
            <RouteSequenceAdvisor route={route} deliveries={sortedDeliveries} customers={customers} />
          </div>}
        </section>
      )}

      {showRouteTools && sortedDeliveries.length>0 && route.status==='aberta' && !isVirtualRoute && (
        <div id={`route-tools-${route.id}`} role="region" aria-label="Ferramentas e compartilhamento" className="flex flex-col gap-2 rounded-[18px] border border-zinc-800 bg-zinc-950/55 p-2">
                {isInProgress && hasSiteDelivery && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={handleSyncSiteRoute}
                    className="flex w-full items-center justify-between rounded-xl border border-sky-500/20 bg-sky-500/[.06] px-3 py-2.5 text-left active:scale-[0.99] disabled:opacity-50"
                  >
                    <span className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300">
                        <RotateCcw size={18} />
                      </span>
                      <span>
                        <b className="block text-[11px] text-sky-200">Reprocessar integração do Site</b>
                        <small className="mt-0.5 block text-[9px] text-zinc-600">Use somente se uma atualização da rota não chegar automaticamente.</small>
                      </span>
                    </span>
                    <ArrowRight size={15} className="text-sky-400" />
                  </button>
                )}
                <button
                  onClick={buildOptimizerPreview}
                  disabled={optimizerBusy || pendingDeliveries.length < 2}
                  className="flex w-full items-center justify-between rounded-xl border border-violet-500/20 bg-violet-500/[.07] px-3 py-2.5 text-left active:scale-[0.99] disabled:opacity-40"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300">
                      <Sparkles size={18} />
                    </span>
                    <div>
                      <p className="text-xs font-black text-zinc-100">Otimizar sequência</p>
                      <p className="mt-0.5 text-[10px] text-zinc-500">Sugere a melhor sequência sem alterar suas travas manuais</p>
                    </div>
                  </div>
                  <ArrowRight size={16} className="text-violet-300" />
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button onClick={() => { setPreviewKind('route'); setShareMode(null); setChecklistOptionsOpen(false); setIsCopyMenuOpen(true); }} className="flex min-h-12 items-center gap-2 rounded-xl border border-emerald-500/15 bg-emerald-500/[.05] p-2.5 text-left active:scale-[.98]">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-500/15 text-emerald-400"><MessageCircle size={16}/></span>
                    <span><b className="block text-[11px] text-zinc-100">Enviar rota</b><small className="mt-0.5 block text-[9px] text-zinc-500">WhatsApp</small></span>
                  </button>
                  <button onClick={handleOpenMaps} className="flex min-h-12 items-center gap-2 rounded-xl border border-sky-500/15 bg-sky-500/[.05] p-2.5 text-left active:scale-[.98]">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sky-500/15 text-sky-400"><Navigation size={16}/></span>
                    <span><b className="block text-[11px] text-zinc-100">Abrir trajeto</b><small className="mt-0.5 block text-[9px] text-zinc-500">Google Maps</small></span>
                  </button>
                </div>

                <button type="button" onClick={() => router.push(withCurrentOperationalReturnTo(routeDetailsHref,true))} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-zinc-800 text-xs font-bold text-zinc-300">Ver detalhes da rota <ArrowRight size={14}/></button>
                {lastAppliedOrder && (
                  <button
                    onClick={undoOptimizerOrder}
                    className="flex h-10 items-center justify-center gap-2 rounded-xl border border-amber-500/20 bg-amber-500/10 text-[11px] font-black text-amber-300 active:scale-95"
                  >
                    <Undo2 size={14} />
                    Desfazer organização
                  </button>
                )}
                </div>
      )}


              <RouteStopBriefing deliveries={sortedDeliveries} routeName={route.name}/>
            </div>}
          </section>}
          <div className="mt-2 flex flex-col gap-2">


            {!isVirtualRoute && isNotStarted && totalDeliveries > 0 && (departureReady || departureNeedsReview) && (
              <div className="rounded-xl border border-amber-500/20 bg-amber-500/[.035] p-2.5" role="status">
                <p className="text-xs font-black text-amber-100">{departureReady ? 'Rota pronta para sair' : 'Conferência precisa ser refeita'}</p>
                <p className="mt-1 text-[11px] text-zinc-400">{departureReady ? 'Conferida; falta despachar o motoboy.' : 'Os pedidos ou a sequência mudaram. Revise antes de sair.'}</p>
                {departureReady && <button type="button" disabled={actionBusy} onClick={() => void handleDepartureReady(false)} className="mt-1 min-h-10 w-full rounded-lg text-xs font-bold text-amber-300 disabled:opacity-40">Voltar à montagem</button>}
              </div>
            )}
            {!isVirtualRoute && route.status === 'aberta' && totalDeliveries > 0 ? (
              !startedAt ? (
                <PremiumButton
                  data-dfl-route-departure="true"
                  onClick={handleStartRoute}
                  disabled={actionBusy}
                  size="lg"
                  fullWidth
                  icon={<ClipboardCheck size={18} />}
                >
                  {departureReady ? 'Conferir e iniciar rota' : 'Conferir saída'}
                </PremiumButton>
              ) : (
                <button
                  onClick={handleCloseRoute}
                  disabled={actionBusy || pendingDeliveriesCount > 0}
                  className={clsx(
                    "flex w-full items-center justify-center gap-2 rounded-[20px] border py-3.5 text-sm font-bold transition-all active:scale-95 disabled:active:scale-100",
                    pendingDeliveriesCount === 0
                      ? "border-emerald-500 bg-emerald-500 text-zinc-950 shadow-lg shadow-emerald-500/15"
                      : "cursor-not-allowed border-zinc-800 bg-zinc-900/70 text-zinc-600",
                    actionBusy && "opacity-50",
                  )}
                >
                  <CheckCircle2 size={18} />
                  {pendingDeliveriesCount > 0
                    ? `${pendingDeliveriesCount} entrega${pendingDeliveriesCount === 1 ? '' : 's'} pendente${pendingDeliveriesCount === 1 ? '' : 's'}`
                    : isReview?'Concluir conferência':'Finalizar rota'}
                </button>
              )
            ) : null}
            {!isVirtualRoute && route.status === 'fechada' && (
              <button
                onClick={() => setIsReopenModalOpen(true)}
                disabled={actionBusy}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-[20px] border border-amber-500/20 bg-amber-500/[.06] py-3.5 text-sm font-semibold text-amber-400 active:scale-95 disabled:opacity-50"
              >
                <RotateCcw size={16} /> Reabrir rota para correções
              </button>
            )}
            {!isVirtualRoute && !(sortedDeliveries.length>0 && route.status==='aberta') && (
              <button
                onClick={() => router.push(withCurrentOperationalReturnTo(routeDetailsHref,true))}
                className="flex w-full items-center justify-center rounded-[18px] border border-zinc-800 py-3 text-xs font-bold text-zinc-400 active:scale-95"
              >
                Ver detalhes da rota
              </button>
            )}
          </div>
        </div>
      )}

      {departureChecklistOpen && (
        <RouteDepartureChecklist
          route={route}
          deliveries={deliveries}
          getCustomerById={getCustomerById}
          isPrivacyMode={isPrivacyMode}
          ifoodConfirmationMode={ifoodConfirmationMode}
          busy={actionBusy}
          onClose={() => setDepartureChecklistOpen(false)}
          onConfirm={confirmStartRoute}
          onPrepare={signature=>handleDepartureReady(true,signature)}
          onSavePartial={async(expected,receipts)=>{
            if(actionBusy)return;
            setActionBusy(true);
            try{
              await saveRouteDepartureTaskDraft(route.id,expected,receipts);
              setDepartureChecklistOpen(false);
              toast.success('Conferência parcial salva. A rota continua em montagem.');
            }catch(error){toast.error(error instanceof Error?error.message:'Não foi possível salvar a conferência.');}
            finally{setActionBusy(false);}
          }}
        />
      )}

      {optimizerOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[310] flex flex-col justify-end overflow-hidden bg-black/85 backdrop-blur-sm animate-in fade-in">
          <div className="flex max-h-[calc(100dvh-12px)] min-h-0 flex-col overflow-hidden rounded-t-[28px] border-t border-zinc-700 bg-[#151515]">
            <div className="flex items-start justify-between gap-3 border-b border-zinc-800 px-5 pb-4 pt-5">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-300">
                  <Sparkles size={20} />
                </span>
                <div>
                  <p className="text-[10px] font-black text-violet-400">Prévia inteligente</p>
                  <h3 className="mt-1 font-heading text-xl font-black text-zinc-50">Nova sequência</h3>
                  <p className="mt-1 text-[11px] text-zinc-500">Nada muda até você confirmar.</p>
                </div>
              </div>
              <button onClick={() => setOptimizerOpen(false)} className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-900 text-zinc-400">
                <X size={18} />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-2xl border border-sky-500/20 bg-sky-500/[.07] p-3">
                  <p className="flex items-center gap-1 text-[9px] font-black text-sky-400">
                    <Crosshair size={11} /> Origem
                  </p>
                  <p className="mt-1 text-xs font-bold text-zinc-200">{optimizerOriginLabel}</p>
                </div>
                <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[.07] p-3">
                  <p className="flex items-center gap-1 text-[9px] font-black text-emerald-400">
                    <MapPinned size={11} /> Precisão
                  </p>
                  <p className="mt-1 text-xs font-bold text-zinc-200">
                    {pendingStopGroups.length - optimizerApproximateIds.length}/{pendingStopGroups.length} {pendingStopGroups.length===1?'parada':'paradas'}
                  </p>
                </div>
              </div>

              {optimizerApproximateIds.length > 0 && (
                <div className="mt-3 rounded-2xl border border-amber-500/20 bg-amber-500/[.06] p-3">
                  <p className="flex items-center gap-2 text-[10px] font-black text-amber-300">
                    <AlertTriangle size={13} />
                    {optimizerApproximateIds.length} parada{optimizerApproximateIds.length !== 1 ? 's' : ''} não localizada{optimizerApproximateIds.length !== 1 ? 's' : ''}
                  </p>
                  <p className="mt-1 text-[10px] leading-relaxed text-zinc-500">
                    A comparação está incompleta. A sugestão automática conserva a sequência atual; ajuste manualmente se necessário.
                  </p>
                </div>
              )}

              {!optimizerOrigin && (
                <div className="mt-3 rounded-2xl border border-red-500/20 bg-red-500/[.06] p-3">
                  <p className="text-[10px] font-black text-red-300">GPS indisponível</p>
                  <p className="mt-1 text-[10px] text-zinc-500">
                    {optimizerLocationError || 'Não foi possível determinar a origem.'}
                  </p>
                  <div className="mt-3"><LocationPermissionGuide code={optimizerLocationFailure} compact /></div>
                  <button onClick={buildOptimizerPreview} disabled={optimizerBusy} className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-red-500/10 text-[10px] font-black text-red-300 disabled:opacity-40"><Crosshair size={13}/>{optimizerBusy?'Consultando GPS...':'Tentar GPS novamente'}</button>
                </div>
              )}

              <p className="mt-3 rounded-xl border border-zinc-800 bg-zinc-950/40 px-3 py-2 text-[9px] leading-relaxed text-zinc-600">
                {optimizerRoadMatrix?'Distância viária estimada pela Geoapify (modo automóvel), considerando ida e retorno. Não é previsão de trânsito nem garantia de trajeto de moto.':'Estimativa em linha reta: matriz viária indisponível ou fora do limite de consulta (10 paradas). Não é distância pelas ruas.'} A sugestão respeita posições fixadas.
              </p>

              {circuitComparison && <div className="mt-3 rounded-xl border border-violet-500/20 bg-violet-500/[.05] p-3 text-[11px] text-zinc-300"><p className="font-black text-violet-300">{optimizerRoadMatrix?'Circuito viário estimado':'Circuito aproximado'} · ida e retorno</p><p className="mt-1">Atual: {formatDistance(circuitComparison.before)} · Prévia: {formatDistance(circuitComparison.after)}</p>{circuitComparison.after>circuitComparison.before+0.01&&optimizerRows.some(row=>row.delivery.is_urgent)&&<p role="status" className="mt-2 text-[11px] text-sky-300">Prioridade urgente na rota: a estimativa maior pode ser justificada por ela (+{formatDistance(circuitComparison.after-circuitComparison.before)}). Não é erro.</p>}{circuitComparison.after>circuitComparison.before+0.01&&<label className="mt-2 flex min-h-11 items-center gap-2 font-bold text-amber-300"><input type="checkbox" checked={acceptWorseCircuit} onChange={e=>setAcceptWorseCircuit(e.target.checked)}/> Confirmo que a alteração manual aumenta a estimativa.</label>}</div>}
              {optimizerStale&&<div role="status" className="mt-3 rounded-xl border border-amber-500/20 p-3 text-xs text-amber-300">A rota mudou desde a consulta. <button type="button" className="ml-2 min-h-10 font-black underline" onClick={buildOptimizerPreview} disabled={optimizerBusy}>Refazer prévia</button></div>}
              <div className="mt-4 space-y-2">
                {optimizerRows.map((row, index) => {
                  const previousIndex = optimizerPreviousOrder.indexOf(row.delivery.id);
                  const changed = previousIndex !== index;

                  let legDistance: string | null = null;
                  let storeDistance: string | null = null;
                  if (optimizerOrigin && row.point && !optimizerStale) {
                    const previousPrecise = optimizerRows.slice(0, index).reverse().find((item) => item.point);
                    const from = previousPrecise?.point || optimizerOrigin;
                    legDistance = optimizerRoadMatrix ? formatDistance(optimizerRoadMatrix.distances[previousPrecise?optimizerRoadMatrix.ids.indexOf(previousPrecise.delivery.id)+1:0][optimizerRoadMatrix.ids.indexOf(row.delivery.id)+1]) : formatDistance(distanceMeters(from, row.point));
                    storeDistance = formatDistance(distanceMeters(optimizerOrigin, row.point));
                  }

                  return (
                    <div
                      key={row.delivery.id}
                      style={{ viewTransitionName: `dfl-stop-${row.delivery.id.replace(/[^a-zA-Z0-9_-]/g, '-')}` }}
                      className={`rounded-[20px] border p-3 transition-colors duration-200 ${
                        row.approximate
                          ? 'border-amber-500/15 bg-amber-500/[.04]'
                          : changed
                            ? 'border-violet-500/20 bg-violet-500/[.06]'
                            : 'border-zinc-800 bg-zinc-900/60'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className={`flex h-9 w-9 items-center justify-center rounded-xl text-xs font-black ${
                          row.approximate
                            ? 'bg-amber-500/10 text-amber-300'
                            : 'bg-violet-500/10 text-violet-300'
                        }`}>
                          {index + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-black text-zinc-200">
                            {row.customer?.name || row.delivery.customer_name || `Pedido ${row.delivery.order_id || ''}`}
                          </p>
                          {row.customer?.neighborhood && (
                            <p className="mt-1 text-[10px] font-black text-zinc-400">
                              {row.customer.neighborhood}
                            </p>
                          )}
                          <p className="mt-0.5 break-words text-[10px] leading-snug text-zinc-500">
                            {row.delivery.address_string || row.customer?.address || 'Endereço não informado'}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <div className="text-right">
                          {row.approximate ? (
                            <span className="text-[9px] font-black text-amber-400">Aproximado</span>
                          ) : (
                            <>
                              <span className="block text-[9px] font-black text-emerald-400">{legDistance ? `~${legDistance} ${optimizerRoadMatrix?'por vias':'em linha reta'} do ponto anterior` : 'Ponto localizado'}</span>
                              {storeDistance && <span className="mt-0.5 block text-[10px] font-bold text-zinc-400">~{storeDistance} em linha reta da loja</span>}
                            </>
                          )}
                          {changed && (
                            <p className="mt-1 text-[9px] font-bold text-zinc-600">era {previousIndex + 1}º</p>
                          )}
                          </div>
                          <div className="flex flex-col gap-1">
                            <button type="button" disabled={optimizerStale||index===0||row.delivery.order_locked||row.delivery.is_urgent||optimizerRows[index-1]?.delivery.order_locked||optimizerRows[index-1]?.delivery.is_urgent} onClick={() => moveOptimizerItem(index, -1)}
                              className="h-7 w-8 rounded-lg border border-zinc-700 bg-zinc-900 text-xs font-black disabled:opacity-20">↑</button>
                            <button type="button" disabled={optimizerStale||index===optimizerRows.length-1||row.delivery.order_locked||row.delivery.is_urgent||optimizerRows[index+1]?.delivery.order_locked||optimizerRows[index+1]?.delivery.is_urgent} onClick={() => moveOptimizerItem(index, 1)}
                              className="h-7 w-8 rounded-lg border border-zinc-700 bg-zinc-900 text-xs font-black disabled:opacity-20">↓</button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="shrink-0 border-t border-zinc-800 bg-zinc-950/80 p-4 pb-[calc(12px+env(safe-area-inset-bottom))]">
              <button
                onClick={applyOptimizerOrder}
                disabled={optimizerBusy || optimizerOrder.length < 2 || !optimizerOrigin||optimizerStale||Boolean(circuitComparison&&circuitComparison.after>circuitComparison.before+0.01&&!acceptWorseCircuit)}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-black text-zinc-950 disabled:opacity-40"
              >
                {optimizerBusy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" /> : <Navigation size={17} />}
                {optimizerBusy ? 'Salvando ordem…' : optimizerEdited ? 'Aplicar ordem corrigida' : 'Aplicar ordem sugerida'}
              </button>
              <button onClick={() => setOptimizerOpen(false)} className="mt-2 flex h-11 w-full items-center justify-center text-xs font-bold text-zinc-500">
                Manter ordem atual
              </button>
            </div>
          </div>
        </div>
      , document.body)}

      {/* MODAL BOTTOM SHEET DE CÓPIA DO WHATSAPP */}
      {routeCardPreview && <ImagePreviewSheet title="Prévia da rota" src={routeCardPreview.dataUrl} alt={`Imagem da rota ${route.name}`} busy={routeCardBusy}
        onClose={() => setRouteCardPreview(null)} onSend={() => void sendRouteCard()} onSave={Capacitor.isNativePlatform() ? undefined : saveRouteCard} onCopy={() => void copyRouteCardMessage()} sendLabel={Capacitor.isNativePlatform() ? 'Enviar ou salvar' : 'Enviar'} />}
      {isCopyMenuOpen && typeof document !== 'undefined' && createPortal(
        <OneShareSheet title={routeCopyBusy ? 'Copiando mensagem…' : 'Copiar para o motoboy'} label="Copiar para o motoboy" onClose={() => setIsCopyMenuOpen(false)}
          subtitle={ifoodConfirmationMode === 'motoboy' ? 'Motoboy confirma iFood · link do portal incluso.' : 'Loja confirma iFood · coletar o código com o cliente.'}
          note="Copiar ou compartilhar não confirma que a mensagem foi recebida.">
             <div className="flex flex-col gap-2.5">
               {!isPrivacyMode && <section aria-label="Prévia da mensagem" className="space-y-2 rounded-2xl border border-emerald-500/20 bg-emerald-500/[.045] p-3">
                 <div className="flex gap-1" role="group" aria-label="Conteúdo da prévia">
                   {(['route','checklist','cash'] as const).map(kind => kind === 'cash' && !hasPhysicalCash ? null :
                     <button type="button" key={kind} aria-pressed={previewKind===kind} onClick={()=>setPreviewKind(kind)}
                       className="min-h-11 flex-1 rounded-xl text-xs font-bold text-zinc-400 aria-pressed:bg-emerald-500/15 aria-pressed:text-emerald-300">
                       {{route:'Rota',checklist:'Checklist',cash:'Dinheiro'}[kind]}
                     </button>)}
                 </div>
                 {previewKind !== 'cash' && <div className="flex gap-2" role="group" aria-label="Estilo da mensagem">
                   {(['compact','guided'] as const).map(mode => <button type="button" key={mode} aria-pressed={messageDetailMode===mode}
                     disabled={routeCopyBusy || routeCardBusy} onClick={()=>setShareMode(mode)}
                     className="min-h-11 flex-1 rounded-xl bg-zinc-900 text-xs font-bold text-zinc-400 aria-pressed:text-emerald-300 aria-pressed:ring-1 aria-pressed:ring-emerald-500/40">
                     {mode==='compact'?'Compacta':'Orientada'}</button>)}
                 </div>}
                 <p tabIndex={0} className="max-h-40 overflow-y-auto whitespace-pre-wrap break-words text-xs leading-relaxed text-zinc-200 [overflow-wrap:anywhere]">{preview?.input===previewInput
                   ? preview.text.split(/\*([^*\n]+)\*/g).map((part,index)=>index%2 ? <b key={index} className="font-bold text-zinc-50">{part}</b> : part)
                   : 'Preparando prévia…'}</p>
               </section>}
               <div className="flex flex-col">
                 <OneShareOption icon={<MapPinned size={21}/>} title="Rota unificada" description="Sequência de paradas, contatos e mapa" trailing={<Copy size={17}/>}
                   disabled={routeCopyBusy || routeCardBusy} onClick={() => void handleCopyMessage(1)}/>
                 <OneShareOption icon={<ClipboardCheck size={21}/>} title="Checklist de saída" description="Texto ou imagem pronta para compartilhar" expanded={checklistOptionsOpen}
                   trailing={<ChevronDown size={18} className={`transition-transform ${checklistOptionsOpen ? 'rotate-180' : ''}`}/>}
                   disabled={routeCopyBusy || routeCardBusy} onClick={() => setChecklistOptionsOpen(open => !open)}/>
               </div>
               {checklistOptionsOpen && <div className="grid grid-cols-2 gap-2 rounded-2xl border border-sky-500/20 bg-sky-500/[.035] p-2" role="group" aria-label="Como enviar o checklist?">
                 <button type="button" disabled={routeCopyBusy || routeCardBusy} onClick={() => void handleCopyMessage(2)} className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-2 text-[11px] font-bold text-zinc-200 disabled:opacity-50"><Copy size={17}/>Somente texto</button>
                 <button type="button" disabled={routeCopyBusy || routeCardBusy} onClick={() => void shareRouteCard('checklist')} className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border border-sky-500/25 bg-sky-500/15 px-2 text-[11px] font-bold text-sky-200 disabled:opacity-50"><Send size={17}/>Checklist com imagem</button>
               </div>}
               {hasPhysicalCash && <section aria-label="Dinheiro da rota" className="rounded-2xl bg-zinc-900/70 p-3"><div className="flex items-center gap-2 text-sm font-black text-zinc-100"><Wallet size={18} className="text-emerald-300"/> Dinheiro da rota</div><p className="mt-1 text-[11px] text-zinc-400">{hasCompletedForCashCopy ? 'Baixadas entram apenas para conferência.' : 'Recebimentos, trocos e retorno previstos.'}</p><div className="mt-3 grid gap-2">{hasCompletedForCashCopy && <button type="button" disabled={routeCopyBusy||routeCardBusy} onClick={()=>void copyCashScope('all')} className="flex min-h-11 items-center justify-between rounded-xl border border-amber-500/25 px-3 text-left text-xs font-bold text-amber-200">Todas as entregas da rota<Copy size={15}/></button>}<button type="button" disabled={routeCopyBusy||routeCardBusy} onClick={()=>void copyCashScope('pending')} className="flex min-h-11 items-center justify-between rounded-xl border border-zinc-700 px-3 text-left text-xs font-bold text-zinc-200">{hasCompletedForCashCopy ? 'Somente pendentes' : 'Copiar dinheiro da rota'}<Copy size={15}/></button></div></section>}

             </div>
        </OneShareSheet>
      , document.body)}

      {/* MODAL PARA O BALCÃO AVISAR CLIENTES DA SAÍDA */}
      {isDispatchModalOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[310] flex items-center justify-center overflow-hidden bg-black/80 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-3xl p-6 shadow-2xl flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-emerald-400">
                <MessageCircle size={22} />
                <h3 className="text-base font-bold text-zinc-50">Avisar Saída do Pedido</h3>
              </div>
              <button onClick={() => setIsDispatchModalOpen(false)} className="text-zinc-500 hover:text-zinc-300"><X size={20}/></button>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">Toque no cliente para abrir a conversa no WhatsApp avisando que o motoboy <strong className="text-zinc-200">{route.motoboy_name}</strong> saiu com a entrega:</p>

            <div className="flex flex-col gap-2 max-h-60 overflow-y-auto pr-1">
              {clientsWithPhone.map((c) => (
                <a
                  key={c.id}
                  href={generateClientDispatchUrl(c.name, c.phone!, route.motoboy_name)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between p-3 rounded-2xl bg-zinc-950 border border-zinc-800 hover:border-emerald-500/40 active:scale-95 transition-all"
                >
                  <div className="flex flex-col truncate pr-2">
                    <span className="text-xs font-bold text-zinc-200 truncate">{c.name} {c.orderId && `(#${c.orderId})`}</span>
                    <span className="text-[10px] text-zinc-500">{c.phone}</span>
                  </div>
                  <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-xl shrink-0">
                    Avisar <Send size={10} />
                  </span>
                </a>
              ))}
            </div>
          </div>
        </div>
      , document.body)}

      {/* MODAL DE REABERTURA */}
      {isReopenModalOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[310] flex items-center justify-center overflow-hidden bg-black/80 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="max-h-[calc(100dvh-24px)] w-full max-w-md overflow-y-auto overscroll-contain bg-zinc-900 border border-zinc-800 rounded-3xl p-5 shadow-2xl flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-amber-500">
                <AlertTriangle size={24} />
                <h3 className="text-lg font-bold text-zinc-50">Atenção ao Reabrir</h3>
              </div>
              <button onClick={() => setIsReopenModalOpen(false)} className="text-zinc-500 hover:text-zinc-300"><X size={20}/></button>
            </div>
            <p className="text-sm text-zinc-300 leading-relaxed bg-amber-500/10 border border-amber-500/20 p-4 rounded-2xl">
              Se você precisa <strong className="text-amber-400">apenas consultar</strong> dados, não é necessário reabrir. As entregas já estão visíveis acima.
            </p>
            <p className="text-xs text-zinc-400 leading-relaxed px-1">Reabrir a rota reiniciará o status para aberta e permitirá edições. O tempo original de entrega da rota está seguro.</p>
            <div className="flex flex-col gap-2.5 pt-3">
              <button onClick={confirmReopenRoute} className="w-full h-12 text-sm rounded-2xl bg-amber-500 font-bold text-zinc-950 shadow-lg shadow-amber-500/20 transition-all active:scale-[0.98] hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500 disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60">Sim, Reabrir para Alterações</button>
              <button onClick={() => setIsReopenModalOpen(false)} className="w-full h-11 bg-zinc-800 hover:bg-zinc-700 rounded-xl font-semibold text-zinc-300 text-xs active:scale-95 transition-all">Cancelar e Manter Fechada</button>
            </div>
          </div>
        </div>
      , document.body)}

      {/* MODAL DE ENDEREÇOS FUZZY */}
      {fuzzyModalOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[310] flex items-center justify-center overflow-hidden bg-black/80 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="max-h-[calc(100dvh-24px)] w-full max-w-md overflow-y-auto overscroll-contain bg-zinc-900 border border-zinc-800 rounded-3xl p-5 shadow-2xl flex flex-col gap-4">
            <div className="flex items-center justify-between"><div className="flex items-center gap-2.5 text-amber-400"><AlertTriangle size={24} /><h3 className="text-lg font-bold text-zinc-50">Endereços Incompletos</h3></div><button onClick={() => setFuzzyModalOpen(false)} className="text-zinc-500 hover:text-zinc-300"><X size={20}/></button></div>
            <p className="text-xs text-zinc-400 leading-relaxed">Encontramos <strong className="text-zinc-200">{currentFuzzyList.length}</strong> {currentFuzzyList.length === 1 ? 'parada' : 'paradas'} sem número explícito. O Google Maps pode se confundir.</p>
            <div className="flex flex-col gap-2 max-h-48 overflow-y-auto pr-1">
              {currentFuzzyList.map((item, idx) => (
                <div key={idx} className="bg-zinc-950 border border-zinc-800 p-3 rounded-2xl flex flex-col gap-1">
                  <span className="text-xs font-bold text-zinc-200">{item.index}. {item.name}</span>
                  <span className="text-[11px] text-zinc-400 truncate">{item.address}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-col gap-2.5 pt-2">
              <button disabled={routeCopyBusy || routeCardBusy} onClick={() => { if (pendingActionType) void executeCopyAction(pendingActionType === 'copy1' ? 1 : pendingActionType === 'copy3' ? 3 : 2); }} className="w-full h-12 bg-sky-500 hover:bg-sky-400 rounded-xl font-bold text-zinc-950 text-sm active:scale-95 transition-all shadow-lg shadow-sky-500/20">Prosseguir Mesmo Assim</button>
              <button onClick={() => setFuzzyModalOpen(false)} className="w-full h-11 bg-zinc-800 hover:bg-zinc-700 rounded-xl font-semibold text-zinc-300 text-xs active:scale-95 transition-all">Cancelar e Inserir Links Manuais</button>
            </div>
          </div>
        </div>
      , document.body)}
    </div>
  );
}
