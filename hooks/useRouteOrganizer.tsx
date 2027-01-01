'use client';

/** RT02/RT04: a única autoridade de organização da rota — usada pelo Início e pelos Detalhes. */
import { useMemo, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Crosshair } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import type { Delivery, Route } from '@/types';
import { useAppStore } from '@/store/useAppStore';
import { toast, operationalErrorExplanation, feedbackWithDetails } from '@/lib/operational-toast';
import { extractLatLngFromMapsUrl, type LatLngPoint } from '@/lib/maps';
import { geometricCircuitMeters, fetchRoadMatrix, roadCircuitMeters, type RoadMatrix } from '@/lib/route-intelligence';
import { geometricMatrix, planRouteStrategies } from '@/lib/operation/route-strategies';
import { requestDeviceLocation, LocationFailure, type LocationFailureCode } from '@/lib/device-location';
import { LocationPermissionGuide } from '@/components/location/LocationPermissionGuide';
import { storedOriginPoint, hasSpecificStoreAddress } from '@/lib/store-origin';
import { geocodeAddressDetailed, geocodeStoreAddress } from '@/lib/store-geocoding';
import { canonicalizeOperationalAddress } from '@/lib/operational-address';
import { bestOperationalAddress } from '@/lib/operational-address';
import { deliveryStopKey, groupDeliveriesByStop } from '@/lib/route-stops';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { isAwaitingRedelivery } from '@/lib/operation/return-to-store';
import { RouteSequenceSheet, type SequenceMode } from '@/components/routes/RouteSequenceSheet';

export type OrganizerStopGroup = { key: string; representative: Delivery; deliveries: Delivery[]; pending: Delivery[]; locked: boolean; urgent: boolean };

export function useRouteOrganizer(route: Route, pendingDeliveries: Delivery[], pendingStopGroups: OrganizerStopGroup[]) {
  const getCustomerById = useAppStore((state) => state.getCustomerById);
  const setDeliveryOrder = useAppStore((state) => state.setDeliveryOrder);
  const storeSettings = useAppStore((state) => state.storeSettings);
  const updateStoreSettings = useAppStore((state) => state.updateStoreSettings);
  const [mode, setMode] = useState<SequenceMode>('manual');
  const [analyzed, setAnalyzed] = useState(false);
  const [optimizerOpen, setOptimizerOpen] = useState(false);
  const [optimizerBusy, setOptimizerBusy] = useState(false);
  const [optimizerOrigin, setOptimizerOrigin] = useState<LatLngPoint | null>(null);
  const [optimizerOriginLabel, setOptimizerOriginLabel] = useState('Loja');
  const [optimizerLocationError, setOptimizerLocationError] = useState('');
  const [optimizerLocationFailure, setOptimizerLocationFailure] = useState<LocationFailureCode | null>(null);
  const [optimizerOrder, setOptimizerOrder] = useState<string[]>([]);
  const [optimizerEdited, setOptimizerEdited] = useState(false);
  const [optimizerPreviousOrder, setOptimizerPreviousOrder] = useState<string[]>([]);
  const [optimizerRoadMatrix, setOptimizerRoadMatrix] = useState<RoadMatrix | null>(null);
  const [optimizerSignature, setOptimizerSignature] = useState('');
  const [acceptWorseCircuit, setAcceptWorseCircuit] = useState(false);
  const optimizerLock = useRef(false);
  const [optimizerApproximateIds, setOptimizerApproximateIds] = useState<string[]>([]);
  const [optimizerResolvedPoints, setOptimizerResolvedPoints] = useState<Record<string, LatLngPoint>>({});
  const [optimizerEstimatedIds, setOptimizerEstimatedIds] = useState<string[]>([]);
  const [lastAppliedOrder, setLastAppliedOrder] = useState<string[] | null>(null);

  // An order snapshot is authoritative: never borrow another saved destination.
  const savedStopPoint = (delivery: Delivery) => extractLatLngFromMapsUrl(delivery.maps_link)
    || (!delivery.address_string?.trim() ? extractLatLngFromMapsUrl(getCustomerById(delivery.customer_id)?.maps_link) : null);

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

  const sequenceRows = useMemo(() => optimizerRows.map(row => {
    const group = pendingStopGroups.find(item => item.representative.id === row.delivery.id);
    const address = row.delivery.address_string || row.customer?.address || '';
    // O bairro é o do endereço deste pedido; o do cadastro só vale quando o pedido não tem endereço próprio.
    const neighborhood = canonicalizeOperationalAddress(address, row.delivery.address_string ? undefined : row.customer?.neighborhood).neighborhood
      || (!row.delivery.address_string || row.delivery.address_string === row.customer?.address ? row.customer?.neighborhood : '') || '';
    return { id: row.delivery.id, title: row.customer?.name || row.delivery.customer_name || `Cliente não informado · pedido ${row.delivery.order_id || ''}`.trim(),
      neighborhood, address: address || 'Endereço não informado', deliveryId: row.delivery.id, approximatePoint: optimizerEstimatedIds.includes(row.delivery.id),
      orders: group?.pending.length || 1, locked: Boolean(row.delivery.order_locked), urgent: Boolean(row.delivery.is_urgent), point: row.approximate ? null : row.point };
  }), [optimizerRows, pendingStopGroups, optimizerEstimatedIds]);
  // Matriz pelas ruas quando existe; senão linha reta entre pontos confirmados. Com ponto faltando, nenhuma.
  const sequenceMatrix = useMemo(() => {
    if (optimizerRoadMatrix) return optimizerRoadMatrix;
    const byId = new Map(optimizerRows.map(row => [row.delivery.id, row] as const));
    const stops = optimizerPreviousOrder.map(id => byId.get(id)).filter(Boolean) as typeof optimizerRows;
    return stops.length === optimizerRows.length && stops.every(row => !row.approximate) ? geometricMatrix(optimizerOrigin, stops) : null;
  }, [optimizerRoadMatrix, optimizerRows, optimizerPreviousOrder, optimizerOrigin]);
  const routePlan = useMemo(() => {
    const byId = new Map(sequenceRows.map(row => [row.id, row] as const));
    const current = optimizerPreviousOrder.map(id => byId.get(id));
    if (optimizerStale || current.some(row => !row)) return null;
    return planRouteStrategies(sequenceMatrix, current.map(row => ({ id: row!.id, orders: row!.orders, fixed: row!.locked || row!.urgent })));
  }, [sequenceMatrix, sequenceRows, optimizerPreviousOrder, optimizerStale]);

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

  /** RT02: organizar à mão abre na hora, só com o que já está salvo — sem GPS, geocodificação ou serviço externo. */
  const openManual = () => {
    if (optimizerLock.current || optimizerBusy || pendingStopGroups.length < 2) return;
    const ids = pendingStopGroups.map(g => g.representative.id);
    const points: Record<string, LatLngPoint> = {};
    pendingStopGroups.forEach(({ representative }) => {
      const point = savedStopPoint(representative);
      if (point) points[representative.id] = point;
    });
    const origin = storedOriginPoint(storeSettings);
    setMode('manual'); setAnalyzed(false); setOptimizerRoadMatrix(null); setAcceptWorseCircuit(false); setOptimizerEdited(false);
    setOptimizerSignature(currentOptimizerSignature);
    setOptimizerPreviousOrder(ids); setOptimizerOrder(ids);
    setOptimizerResolvedPoints(points); setOptimizerEstimatedIds([]); setOptimizerApproximateIds(ids.filter(id => !points[id]));
    setOptimizerOrigin(origin); setOptimizerOriginLabel(origin ? 'Loja' : 'Saída');
    setOptimizerOpen(true);
  };

  /** Com Ligeiro. `keep` preserva a ordem montada à mão enquanto a análise é feita. */
  const buildOptimizerPreview = async (keep?: string[]) => {
    setMode('ligeiro');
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
          const savedPoint = savedStopPoint(delivery);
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
            const { point, precision } = await geocodeAddressDetailed(address);
            return { delivery, customer, point, estimated: precision !== 'exact' };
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

      setOptimizerEdited(Boolean(keep));
      setAnalyzed(true);
      setOptimizerSignature(signature);
      setOptimizerPreviousOrder(previousIds);
      setOptimizerResolvedPoints(resolvedPoints);
      setOptimizerEstimatedIds(resolvedStops.filter((item) => 'estimated' in item && item.estimated).map((item) => item.delivery.id));
      setOptimizerApproximateIds(approximate.map((item) => item.delivery.id));
      setOptimizerOrigin(current.point);
      setOptimizerOriginLabel(current.label);

      if (!current.point) {
        setOptimizerOrder(keep || previousIds);
        setOptimizerOpen(true);
        toast.warning('Não foi possível obter a localização.', {
          description: 'Autorize a localização para este site ou salve a posição da loja nas configurações.',
        });
        return;
      }

      const smartStops = resolvedStops.map(({ delivery, customer, point }) => ({ delivery, customer, point }));
      const matrix=await fetchRoadMatrix(current.point,smartStops);
      setOptimizerRoadMatrix(matrix);
      const orders = new Map(pendingStopGroups.map(group => [group.representative.id, group.pending.length] as const));
      const plan = planRouteStrategies(matrix || geometricMatrix(current.point, smartStops), representatives.map(delivery => ({ id: delivery.id, orders: orders.get(delivery.id) || 1, fixed: Boolean(delivery.order_locked || delivery.is_urgent) })));
      const nextIds = keep || (plan ? plan[plan.recommended] : previousIds);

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
    if (optimizerLock.current||optimizerBusy||optimizerOrder.length < 2 || optimizerStale) return;
    if(mode==='ligeiro'&&circuitComparison&&circuitComparison.after>circuitComparison.before+1&&!acceptWorseCircuit)return;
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
            order_source: optimizerEdited || mode === 'manual' ? 'manual' : 'smart',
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

  const changeMode = (next: SequenceMode) => {
    if (next === mode || optimizerBusy) return;
    if (next === 'manual') { setMode('manual'); return; }
    if (analyzed) { setMode('ligeiro'); return; }
    void buildOptimizerPreview(optimizerEdited ? optimizerOrder : undefined);
  };
  const restore = () => { setAcceptWorseCircuit(false); setOptimizerEdited(false); setOptimizerOrder(optimizerPreviousOrder); };
  const refresh = () => { if (mode === 'manual') openManual(); else void buildOptimizerPreview(); };

  const sheet = optimizerOpen && typeof document !== 'undefined' ? createPortal(
    <RouteSequenceSheet
      mode={mode} onMode={changeMode} routeName={route.name}
      origin={optimizerOrigin} originLabel={!optimizerOrigin ? 'Saída da loja' : optimizerOriginLabel === 'Loja' ? 'Da Família Lanches' : optimizerOriginLabel} rows={sequenceRows} previousIds={optimizerPreviousOrder}
      matrix={sequenceMatrix} isRoad={Boolean(optimizerRoadMatrix)} plan={routePlan} costPerKm={storeSettings?.displacementCostPerKm}
      stale={optimizerStale} busy={optimizerBusy} edited={optimizerEdited} acceptLonger={acceptWorseCircuit} onAcceptLonger={setAcceptWorseCircuit}
      onMove={moveOptimizerItem} onStrategy={(ids) => { setAcceptWorseCircuit(false); setOptimizerEdited(false); setOptimizerOrder(ids); }}
      onApply={applyOptimizerOrder} onRestore={restore} onRetry={refresh} onClose={() => setOptimizerOpen(false)}
      notice={mode === 'ligeiro' && !optimizerBusy && !optimizerOrigin ? <div className="mt-3 rounded-2xl bg-red-500/10 p-3">
          <p className="text-xs font-black text-red-200">GPS indisponível</p>
          <p className="mt-1 text-[11px] text-zinc-400">{optimizerLocationError || 'Não foi possível determinar a origem.'}</p>
          <div className="mt-3"><LocationPermissionGuide code={optimizerLocationFailure} compact /></div>
          <button type="button" onClick={() => void buildOptimizerPreview()} disabled={optimizerBusy} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-red-500/10 text-xs font-black text-red-200 disabled:opacity-40"><Crosshair size={14} />{optimizerBusy ? 'Consultando GPS...' : 'Tentar GPS novamente'}</button>
        </div> : undefined}
    />, document.body) : null;

  return {
    sheet, busy: optimizerBusy, openManual, analyze: () => void buildOptimizerPreview(),
    canUndo: Boolean(lastAppliedOrder), undo: undoOptimizerOrder,
    resolvedPoint: (id: string) => optimizerApproximateIds.includes(id) ? undefined : optimizerResolvedPoints[id],
  };
}
