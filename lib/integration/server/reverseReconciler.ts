// READ-GUARD V45B: preservar ativos dfl_site + recuperação limitada; nunca reintroduzir scan histórico completo.
import { decisionToReport, settledFeeToReport } from '@/lib/operation/redelivery-request';
import { pointLink } from '@/lib/operation/redelivery-destination';
import { isAwaitingRedelivery } from '@/lib/operation/return-to-store';
import 'server-only';
import { resolveSiteOriginTerminal } from './siteTerminalAuthority';
import { createHash } from 'node:crypto';
import { FieldPath, type QueryDocumentSnapshot } from 'firebase-admin/firestore';
import { adminDb } from './admin';
import { buildIntegrationEvent, buildOutboxRecord } from '../contracts';
import { analyticsSnapshotRevision, analyticsEventId } from './analyticsRevision';
import type { Delivery } from '@/types';
import { deliveryStopKey } from '@/lib/route-stops';
import { isCancelledSiteDelivery } from '../site-order';
import { trackingPositionOccurredAt,trackingPositionEventId,TRACKING_POSITION_REVISION,type TrackingPositionState } from '../trackingPositionRevision';

type Raw = Record<string, unknown>;
type Item = { id: string; data: Raw };
type Stop = { key: string; deliveries: Item[]; pending: Item[] };
export type ReverseReconcileOptions = {
  tracking?: boolean;
  recovery?: boolean;
  analytics?: boolean;
  activeLimit?: number;
  routeId?: string;
  deliveryId?: string;
  statusRecoveryReplay?: boolean;
  terminalOnly?: boolean;
  /** Exact, already queued native sources only; never combine with tracking/recovery. */
  analyticsDeliveryIds?: readonly string[];
};

const str = (value: unknown) => typeof value === 'string' ? value : '';
const bool = (value: unknown) => value === true;
const num = (value: unknown) =>
  (typeof value==='number'||(typeof value==='string'&&value.trim()!=='')) && Number.isFinite(Number(value)) ? Number(value) : Number.MAX_SAFE_INTEGER;

function stopKey(id: string, data: Raw) {
  return str(data.stop_group_id).trim() || id;
}

function domainDelivery(item:Item):Delivery {
  return {...item.data,id:item.id} as unknown as Delivery;
}
/** Devolvido à loja: continua não concluído, porém fora da fila da rua. */
const returnedToStore = (data: Raw) => isAwaitingRedelivery(data as Parameters<typeof isAwaitingRedelivery>[0]);
const returnOf = (data: Raw) => data.return_to_store as { attempt_id: string; at: string; reason: string };
const resumedAttempt = (data: Raw) => {
  const value = data.redispatch as { after_attempt_id?: unknown; at?: unknown } | null | undefined;
  return !returnedToStore(data) && typeof value?.after_attempt_id === 'string' && value.after_attempt_id &&
    Number.isFinite(Date.parse(String(value.at))) ? { id: value.after_attempt_id, at: String(value.at) } : null;
};
/** Aceite posterior não muda o que já foi informado: a proposta e o valor são os mesmos. */
const redeliveryPayload = (data: Raw) => {
  const request = decidedRequest(data)!;
  return { attemptId: request.attempt_id, version: request.version, feeCents: request.fee_cents,
    feeState: request.fee_cents ? 'proposed' : 'none',
    decision: request.status === 'declined' ? 'declined' : request.fee_cents ? 'adjusted' : 'confirmed',
    // Só quando a loja confirmou e o ponto do cliente é o destino que a entrega usa; ausente = não confirmada.
    ...(request.status === 'confirmed' && request.location && str(data.maps_link) === pointLink(request.location)
      ? { locationConfirmedAt: request.decided_at! } : {}) };
};
const queuedStop = (group: Stop) => group.pending.some(member => !returnedToStore(member.data));

function physicalStopKey(item:Item) {return deliveryStopKey(domainDelivery(item));}

/** Reuse the physical identity already used by the route UI. Keep the
 * persisted operational order for previousStopCompleted; canceled orders
 * and pickups do not occupy a physical stop on the street. */
export function groupReverseRouteStops(items: Item[]): Stop[] {
  const ordered = items.filter(item=>item.data.fulfillment_mode!=='pickup' &&
    !isCancelledSiteDelivery(domainDelivery(item))).sort((a, b) => {
    const delta = num(a.data.order_index) - num(b.data.order_index);
    return delta || a.id.localeCompare(b.id);
  });
  const map = new Map<string, Stop>();
  for (const item of ordered) {
    const key = physicalStopKey(item);
    const current = map.get(key) || { key, deliveries: [], pending: [] };
    current.deliveries.push(item);
    if (!bool(item.data.completed)) current.pending.push(item);
    map.set(key, current);
  }
  return [...map.values()];
}

function stableHash(value: unknown) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 24);
}

function routeStarted(route: Raw | undefined) {
  return Boolean(str(route?.started_at) || str(route?.departure_time));
}

function routeClosed(route: Raw | undefined) {
  return route?.status === 'fechada';
}

function occurredAt(delivery: Raw, route: Raw | undefined) {
  const candidates = [
    str(delivery.completed_at), str(delivery.order_updated_at), str(delivery.updated_at),
    str(route?.end_time), str(route?.updated_at), str(route?.started_at), str(route?.departure_time),
  ].filter(Boolean);
  const valid = candidates.map((value) => ({ value, time: Date.parse(value) }))
    .filter((item) => Number.isFinite(item.time)).sort((a, b) => b.time - a.time);
  return valid[0]?.value || new Date().toISOString();
}

function latestIso(values: string[]) {
  const valid = values
    .filter(Boolean)
    .map((value) => ({ value, time: Date.parse(value) }))
    .filter((item) => Number.isFinite(item.time))
    .sort((a, b) => b.time - a.time);

  return valid[0]?.value || '';
}

function routeMovementAt(
  routeItems: Item[],
  route: Raw | undefined,
) {
  return latestIso([
    ...routeItems.flatMap((item) => [
      str(item.data.completed_at),
      str(item.data.order_updated_at),
      str(item.data.updated_at),
    ]),
    str(route?.end_time),
    str(route?.updated_at),
    str(route?.started_at),
    str(route?.departure_time),
  ]);
}

function eventOccurredAt(
  type: string,
  delivery: Raw,
  route: Raw | undefined,
  routeItems: Item[],
) {
  if (type === 'delivery.out_for_delivery') {
    return (
      str(route?.started_at) ||
      str(route?.departure_time) ||
      occurredAt(delivery, route)
    );
  }

  if (type === 'delivery.failed') return returnOf(delivery).at;
  if (type === 'delivery.redelivery_decided') return decidedRequest(delivery)!.decided_at!;
  if (type === 'delivery.pickup_ready') return str(delivery.pickup_ready_at) || occurredAt(delivery, route);
  if (type === 'delivery.kitchen_preparing') return str(delivery.preparation_started_at) || occurredAt(delivery, route);
  if (type === 'delivery.kitchen_ready') return str(delivery.preparation_ready_at) || occurredAt(delivery, route);

  if (type === 'delivery.completed') {
    return str(delivery.completed_at) || occurredAt(delivery, route);
  }

  if (
    type === 'delivery.next_stop' ||
    type === 'delivery.position_changed'
  ) {
    return (
      routeMovementAt(routeItems, route) ||
      occurredAt(delivery, route)
    );
  }

  if (type === 'route.completed') {
    return (
      str(route?.end_time) ||
      str(route?.updated_at) ||
      occurredAt(delivery, route)
    );
  }

  return occurredAt(delivery, route);
}

const redeliveryOn = () => process.env.DFL_REDELIVERY_REQUEST_ENABLED === '1';
const decidedRequest = (data: Raw) => decisionToReport(data as Parameters<typeof decisionToReport>[0]);

function eventTypes(delivery: Raw, route: Raw | undefined, pendingIndex: number, pendingStops: number, totalStops: number) {
  const base = logisticTypes(delivery, route, pendingIndex, pendingStops, totalStops);
  // A decisão da loja sobre o pedido do cliente independe da etapa logística.
  return redeliveryOn() && str(delivery.source_system) === 'dfl_site' && decidedRequest(delivery) &&
    !/cancel/i.test(str(delivery.site_order_status)) ? [...base, 'delivery.redelivery_decided' as const] : base;
}

function logisticTypes(delivery: Raw, route: Raw | undefined, pendingIndex: number, pendingStops: number, totalStops: number) {
  if (str(delivery.source_system) === 'dfl_site' && /cancel/i.test(str(delivery.site_order_status))) return [] as const;
  // Falha só é informada com devolução física à loja e com a emissão ligada (depois que o Site souber retomar).
  if (!bool(delivery.completed) && returnedToStore(delivery) && process.env.DFL_DELIVERY_FAILED_EMIT === '1') return ['delivery.failed'] as const;
  if (bool(delivery.completed)) {
    // A commercial close echoed by Site is not a physical handoff.
    if(delivery.operational_completion_source==='dfl_site' ||
       !Number.isFinite(Date.parse(str(delivery.completed_at)))) return [] as const;
    return routeClosed(route)
      ? ['delivery.completed', 'route.completed'] as const
      : ['delivery.completed'] as const;
  }
  if (str(delivery.fulfillment_mode) === 'pickup') return str(delivery.source_system) === 'dfl_site' && str(delivery.external_order_id) && str(delivery.pickup_ready_at) ? ['delivery.pickup_ready'] as const : [] as const;
  if (routeClosed(route)) return ['route.completed'] as const;
  // Nem saída, nem posição, nem "você é o próximo" para quem voltou à loja.
  if (returnedToStore(delivery)) return [] as const;

  // Estar apenas alocado em uma rota NÃO significa estar na rua.
  // A saída real exige started_at/departure_time da rota.
  if (!routeStarted(route)) {
    return str(delivery.route_id) ? ['delivery.assigned'] as const : [] as const;
  }

  // Ao iniciar a rota existem duas informações diferentes:
  // 1) o pedido saiu para entrega;
  // 2) a posição operacional atual.
  // Mantemos ambas no outbox, mas somente next_stop deve significar
  // "você é o próximo".
  if (pendingIndex === 0 && pendingStops >= totalStops) {
    return ['delivery.out_for_delivery'] as const;
  }
  return pendingIndex === 0
    ? ['delivery.out_for_delivery', 'delivery.next_stop'] as const
    : ['delivery.out_for_delivery', 'delivery.position_changed'] as const;
}

async function loadRoute(routeId: string): Promise<Raw | undefined> {
  if (!routeId) return undefined;
  const snap = await adminDb.collection('routes').doc(routeId).get();
  return snap.exists ? snap.data() as Raw : undefined;
}

async function loadRouteDeliveries(routeId: string, fallback: Item): Promise<Item[]> {
  if (!routeId) return [fallback];
  const snap = await adminDb.collection('deliveries').where('route_id', '==', routeId).get();
  return (snap.docs as QueryDocumentSnapshot[]).map((doc) => ({ id: doc.id, data: doc.data() as Raw }));
}

/**
 * The same Firestore transaction observes the route, all physical stops and the
 * durable per-delivery checkpoint. A return to an earlier geometry is a fresh
 * revision. Unchanged observations create neither a write nor a new event.
 * Source observations and cursor/outbox writes are serialized by Firestore.
 */
export async function reconcileAuthoritativeRoutePositions(routeId:string|null,deliveryIds:readonly string[]){
 if(deliveryIds.length<1||deliveryIds.length>100||new Set(deliveryIds).size!==deliveryIds.length||
   deliveryIds.some(id=>!id||id.includes('/'))||(!routeId&&deliveryIds.length!==1))
   throw Error('TRACKING_POSITION_SCOPE_INVALID');
 return adminDb.runTransaction(async tx=>{
   const routeSnap=routeId?await tx.get(adminDb.collection('routes').doc(routeId)):null;
   const memberSnap=routeId?await tx.get(adminDb.collection('deliveries').where('route_id','==',routeId)):null;
   const lone=routeId?null:await tx.get(adminDb.collection('deliveries').doc(deliveryIds[0]));
   const revision=analyticsSnapshotRevision(memberSnap?.readTime??lone?.readTime);
   if(!revision)throw Error('TRACKING_POSITION_READ_TIME_MISSING');
   const route=routeSnap?.exists?routeSnap.data() as Raw:undefined;
   // A missing route is not proof of assignment/departure. Retry when present.
   if(routeId&&!route)throw Error('TRACKING_POSITION_ROUTE_MISSING');
   const items:Item[]=memberSnap?memberSnap.docs.map(doc=>({id:doc.id,data:doc.data() as Raw})):
      lone?.exists&&!str(lone.data()?.route_id).trim()?[{id:lone.id,data:lone.data() as Raw}]:[];
   const groups=groupReverseRouteStops(items);
   const pending=groups.filter(queuedStop);
   const selected=items.filter(item=>deliveryIds.includes(item.id)&&
      item.data.source_system==='dfl_site'&&str(item.data.external_order_id).trim()&&
      item.data.fulfillment_mode!=='pickup'&&!bool(item.data.completed)&&!returnedToStore(item.data)&&!isCancelledSiteDelivery(domainDelivery(item)));
   const refs=selected.map(item=>adminDb.collection('integration_tracking_position_v1').doc(stableHash(item.id)));
   const snapshots=await Promise.all(refs.map(ref=>tx.get(ref)));
   const eventIds:string[]=[];let created=0;
   for(let i=0;i<selected.length;i++){
      const item=selected[i],prior=snapshots[i].data();
      const stopIndex=groups.findIndex(group=>group.deliveries.some(member=>member.id===item.id));
      const pendingIndex=pending.findIndex(group=>group.pending.some(member=>member.id===item.id));
      const state:TrackingPositionState=!routeId?'unassigned':routeClosed(route)?'closed':routeStarted(route)&&pendingIndex>=0?'active':'assigned';
      const active=state==='active';
      const externalOrderId=str(item.data.external_order_id);
      const payload={
        externalOrderId,externalOrderSource:'dfl_site' as const,deliveryId:item.id,
        routeId,routeName:str(route?.name)||null,motoboyId:str(route?.motoboy_id)||null,motoboyName:str(route?.motoboy_name)||null,
        stopGroupId:stopKey(item.id,item.data),stopPosition:active?stopIndex+1:null,
        stopsAhead:active?pendingIndex:null,totalStops:active?groups.length:null,
        nextStop:active&&pendingIndex===0,
        trackingPositionState:state,
        ...(resumedAttempt(item.data)?{afterAttemptId:resumedAttempt(item.data)!.id}:{}),
      };
      const digest=createHash('sha256').update(JSON.stringify(payload)).digest('hex');
      if(prior){
        if(prior.deliveryId!==item.id||prior.externalOrderId!==externalOrderId||
          typeof prior.revision!=='string'||!TRACKING_POSITION_REVISION.test(prior.revision)||
          prior.eventId!==trackingPositionEventId(item.id,prior.revision))throw Error('TRACKING_POSITION_CHECKPOINT_CONFLICT');
        if(prior.digest===digest){eventIds.push(prior.eventId);continue;}
        if(revision<=prior.revision)throw Error('TRACKING_POSITION_REVISION_NOT_ADVANCED');
      }
      const eventId=trackingPositionEventId(item.id,revision);
      const event=buildIntegrationEvent({event_id:eventId,event_type:'delivery.position_changed',occurred_at:trackingPositionOccurredAt(revision),
       source_system:'dfl_entregas',entity_type:'delivery',entity_id:item.id,correlation_id:externalOrderId,payload:{...payload,trackingPositionRevision:revision}});
      tx.create(adminDb.collection('integration_outbox').doc(encodeURIComponent(eventId)),buildOutboxRecord(event));
      tx.set(refs[i],{deliveryId:item.id,externalOrderId,revision,digest,eventId});
      eventIds.push(eventId);created++;
   }
   return {route,items,eventIds,created,coveredDeliveryIds:selected.map(item=>item.id)};
 });
}

export async function reconcileReverseTrackingOutbox(options: ReverseReconcileOptions = {}) {
  const trackingEnabled = options.tracking !== false;
  const recoveryEnabled = options.recovery !== false;
  const analyticsEnabled = options.analytics !== false;
  const directedAnalytics=options.analyticsDeliveryIds;
  if(directedAnalytics!==undefined&&(!Array.isArray(directedAnalytics)||directedAnalytics.length<1||directedAnalytics.length>20||
    new Set(directedAnalytics).size!==directedAnalytics.length||directedAnalytics.some(id=>typeof id!=='string'||!id||id.length>512||id.includes('/')||id==='.'||id==='..')||
    trackingEnabled||recoveryEnabled||!analyticsEnabled||options.statusRecoveryReplay||options.terminalOnly||options.routeId||options.deliveryId))throw Error('ANALYTICS_DIRECTED_SCOPE_INVALID');
  const activeLimit = Math.max(1, Math.min(40, Math.trunc(options.activeLimit || 40)));
  // O worker reverso só precisa partir de deliveries pertencentes ao Site.
  // A versão anterior lia TODAS as deliveries e TODAS as routes a cada minuto.
  // V42: reconciliation is a bounded recovery path, not a full-history scanner.
  const targetedRouteId = str(options.routeId).trim();
  const targetedDeliveryId = str(options.deliveryId).trim();
  // R83: evento por ID persistido para retirada, sem varrer historico concluido.
  const directedDeliverySnap = trackingEnabled && targetedDeliveryId
    ? await adminDb.collection('deliveries').doc(targetedDeliveryId).get() : null;

  /*
   * Fast lane dirigida:
   *
   * Quando a própria operação informa qual rota mudou, não fazemos uma
   * busca global pelas primeiras deliveries ativas. Consultamos somente
   * aquela rota e filtramos as deliveries do Site em memória.
   *
   * O caminho global limitado continua existindo exclusivamente para
   * o worker periódico de recuperação.
   */
  const activeSnap = trackingEnabled && !targetedDeliveryId
    ? targetedRouteId
      ? await adminDb.collection('deliveries')
        .where('route_id', '==', targetedRouteId)
        .get()
      : await adminDb.collection('deliveries')
        .where('source_system', '==', 'dfl_site')
        .where('completed', '==', false)
        .limit(activeLimit)
        .get()
    : null;

  const statusRecoveryReplayEnabled =
    options.statusRecoveryReplay === true;

  const statusRecoveryCutoff =
    new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();

  const statusRecoverySnap = statusRecoveryReplayEnabled
    ? await adminDb.collection('deliveries')
      .where('source_system', '==', 'dfl_site')
      .where('completed', '==', true)
      .where('updated_at', '>', statusRecoveryCutoff)
      .orderBy('updated_at', 'asc')
      .limit(40)
      .get()
    : null;

  const statusRecoveryDocs =
    (statusRecoverySnap?.docs || []) as QueryDocumentSnapshot[];

  const statusRecoveryIds =
    new Set(statusRecoveryDocs.map((doc) => doc.id));

  const maintenanceRef = adminDb
    .collection('integration_checkpoints')
    .doc('reverse_recovery_v3');
  const maintenanceSnap = !directedAnalytics && (recoveryEnabled || analyticsEnabled) ? await maintenanceRef.get() : null;
  const maintenanceState = maintenanceSnap?.data() || {};
  const lastMaintenanceAt = Date.parse(str(maintenanceState.last_run_at));
  const maintenanceDue = recoveryEnabled &&
    (!Number.isFinite(lastMaintenanceAt) || Date.now() - lastMaintenanceAt >= 7 * 24 * 60 * 60 * 1000);

  const recentCutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const completedCursor = str(maintenanceState.completed_cursor).trim();
  let recentCompletedDocs: QueryDocumentSnapshot[] = [];
  try {
    // Recuperação é uma rede de segurança, não parte do polling rápido.
    // Repetir a mesma janela de 48h a cada minuto multiplicava leituras.
    if (!maintenanceDue) throw new Error('maintenance-not-due');
    const recentCompletedSnap = await adminDb.collection('deliveries')
      .where('source_system', '==', 'dfl_site')
      .where('completed', '==', true)
      .where('updated_at', '>', completedCursor || recentCutoff)
      .orderBy('updated_at', 'asc')
      .limit(120)
      .get();
    recentCompletedDocs = recentCompletedSnap.docs as QueryDocumentSnapshot[];
  } catch (error) {
    if (error instanceof Error && error.message === 'maintenance-not-due') {
      // Ciclo rápido: somente entregas ativas.
    } else {
    // Missing composite index must not stop active delivery reconciliation.
    console.warn('[integration/reverse-reconciler] recent recovery skipped', {
      error: error instanceof Error ? error.message : String(error),
    });
    }
  }

  // R18: recover physical completions on the existing 15-minute tracking cycle.
  // New APK writes a durable flag; legacy APKs remain covered by a bounded
  // completed_at cursor, using the existing single-field index.
  const globalTracking=trackingEnabled && !targetedRouteId && !targetedDeliveryId;
  const terminalCheckpointRef=adminDb.collection('integration_checkpoints').doc('reverse_terminal_r18');
  const terminalState=globalTracking ? (await terminalCheckpointRef.get()).data()||{} : {};
  const terminalCutoff=new Date(Date.now()-48*60*60*1000).toISOString();
  const cursorAt=str(terminalState.completed_at),cursorId=str(terminalState.delivery_id);
  const legacyPage=()=>{
    let query=adminDb.collection('deliveries')
      .where('completed_at','>=',terminalCutoff).orderBy('completed_at','asc')
      .orderBy(FieldPath.documentId(),'asc').limit(40);
    if(cursorAt>=terminalCutoff && cursorId)query=query.startAfter(cursorAt,cursorId);
    return query.get();
  };
  const [pendingTerminalSnap,legacyTerminalSnap]=globalTracking ? await Promise.all([
    adminDb.collection('deliveries').where('site_completion_sync_pending','==',true).limit(40).get(),
    legacyPage(),
  ]) : [null,null];
  const pendingTerminalDocs=(pendingTerminalSnap?.docs||[]) as QueryDocumentSnapshot[];
  const legacyTerminalDocs=(legacyTerminalSnap?.docs||[]) as QueryDocumentSnapshot[];
  // Site-origin obligations never generate a reverse completion. Recover only
  // those backed by the exact inbound receipt, without emitting anything.
  for (const doc of pendingTerminalDocs) {
    const data = doc.data();
    if (data.operational_completion_source === 'dfl_site' && typeof data.completed_at === 'string')
      await resolveSiteOriginTerminal(doc.id, data.completed_at);
  }
  const isPhysicalSite=(data:Raw)=>data.source_system==='dfl_site' &&
    Boolean(str(data.external_order_id)) && data.completed===true &&
    data.operational_completion_source!=='dfl_site' &&
    Number.isFinite(Date.parse(str(data.completed_at))) &&
    !/cancel/i.test(str(data.site_order_status));
  const terminalDocs=[...pendingTerminalDocs,...legacyTerminalDocs].filter(doc=>isPhysicalSite(doc.data() as Raw));
  const terminalOnlyIds=new Set(terminalDocs.map(doc=>doc.id));
  if(options.terminalOnly && directedDeliverySnap?.exists && isPhysicalSite(directedDeliverySnap.data() as Raw))terminalOnlyIds.add(directedDeliverySnap.id);

  const byId = new Map<string, Item>();
  for (const doc of [
    ...(directedDeliverySnap?.exists ? [directedDeliverySnap] : []),
    ...((activeSnap?.docs || []) as QueryDocumentSnapshot[]),
    ...recentCompletedDocs,
    ...statusRecoveryDocs,
    ...terminalDocs,
  ]) {
    const data = doc.data() as Raw;
    if(targetedDeliveryId && doc.id !== targetedDeliveryId)continue;

    if (
      targetedRouteId &&
      (
        str(data.route_id).trim() !== targetedRouteId ||
        str(data.source_system).trim() !== 'dfl_site'
      )
    ) {
      continue;
    }

    byId.set(doc.id, { id: doc.id, data });
  }
  const siteDeliveries: Item[] = [...byId.values()]
    .filter((item) => item.data.source_system==='dfl_site' && str(item.data.external_order_id).trim().length > 0 && (!options.terminalOnly||terminalOnlyIds.has(item.id)));

  const routeIds = [...new Set(siteDeliveries.filter(item=>!terminalOnlyIds.has(item.id))
    .map((item) => str(item.data.route_id).trim()).filter(Boolean))];
  const routeMap = new Map<string, Raw | undefined>();
  const routeItemsMap = new Map<string, Item[]>();
  const positionAuthorityEnabled=process.env.DFL_TRACKING_POSITION_REVISION_V1==='1';
  const positionEventIds:string[]=[];let positionCreated=0;
  const positionCovered=new Set<string>();
  const positionFailures:string[]=[];

  // Carregamos somente as rotas que contêm deliveries do Site. As deliveries
  // da rota continuam necessárias para calcular posição por parada física.
  await Promise.all(routeIds.map(async (routeId) => {
    if(positionAuthorityEnabled){
      const ids=siteDeliveries.filter(item=>!terminalOnlyIds.has(item.id)&&str(item.data.route_id).trim()===routeId).map(item=>item.id);
      try{
        for(let start=0;start<ids.length;start+=100){
          const result=await reconcileAuthoritativeRoutePositions(routeId,ids.slice(start,start+100));
          routeMap.set(routeId,result.route);routeItemsMap.set(routeId,result.items);
          positionEventIds.push(...result.eventIds);positionCreated+=result.created;
          for(const id of result.coveredDeliveryIds)positionCovered.add(id);
        }
        return;
      }catch{
        // Authority failure is observable, but existing terminal/commercial
        // events retain their read-only legacy fallback and independent queue.
        positionFailures.push(routeId);
      }
    }
    const [route, items] = await Promise.all([
      loadRoute(routeId),
      loadRouteDeliveries(routeId, siteDeliveries.find((item) => str(item.data.route_id) === routeId)!),
    ]);
    routeMap.set(routeId, route);
    routeItemsMap.set(routeId, items);
  }));

  if(positionAuthorityEnabled){
    for(const item of siteDeliveries.filter(item=>!terminalOnlyIds.has(item.id)&&!str(item.data.route_id).trim()&&
      item.data.fulfillment_mode!=='pickup'&&!bool(item.data.completed))){
      try{
        const result=await reconcileAuthoritativeRoutePositions(null,[item.id]);
        positionEventIds.push(...result.eventIds);positionCreated+=result.created;
        for(const id of result.coveredDeliveryIds)positionCovered.add(id);
      }catch{positionFailures.push(item.id);}
    }
  }
  // Fila dirigida por escrita: zero paginação do histórico. Somente entregas
  // marcadas ao fechar uma rota (ou concluir retirada/balcão) são lidas.
  const analyticsPendingSnap = analyticsEnabled && !directedAnalytics
    ? await adminDb.collection('deliveries').where('analytics_sync_pending', '==', true).limit(20).get()
    : null;
  const exactAnalyticsDocs=directedAnalytics
    ? await adminDb.getAll(...directedAnalytics.map(id=>adminDb.collection('deliveries').doc(id)))
    : null;
  if(exactAnalyticsDocs?.some(doc=>!doc.exists))throw Error('ANALYTICS_DIRECTED_SOURCE_MISSING');
  const analyticsDocs=exactAnalyticsDocs
    ? exactAnalyticsDocs.filter(doc=>doc.data()?.analytics_sync_pending===true)
    : analyticsPendingSnap?.docs||[];
  const analyticsItems=analyticsDocs.map(doc=>({id:doc.id,data:doc.data() as Raw,revision:analyticsSnapshotRevision(doc.updateTime)}));
  const analyticsEventIds:string[]=[];

  const candidates: Array<{ eventId: string; event: ReturnType<typeof buildIntegrationEvent> }> = [];
  const statusRecoveryReplayEventIds: string[] = [];
  const terminalEventIds: string[] = [];

  for(const item of analyticsItems){
    const updatedAt=str(item.data.updated_at).trim(),completedAt=str(item.data.completed_at).trim(),createdAt=str(item.data.created_at||item.data.createdAt).trim();
    const sourceSystem=str(item.data.source_system).trim(),externalOrderId=str(item.data.external_order_id).trim();
    const customerCharge=Number(item.data.customer_charge??item.data.value),value=Number(item.data.value),paymentMethod=str(item.data.payment_method).trim()||'nao_informado';
    const completed=bool(item.data.completed),occurred=completedAt||createdAt||updatedAt||new Date().toISOString();
    if(!item.revision)throw Error('ANALYTICS_SNAPSHOT_REVISION_MISSING');
    const eventType=completed?'delivery.completed':'delivery.created';
    const eventId=analyticsEventId(item.id,completed,item.revision);
    analyticsEventIds.push(eventId);
    candidates.push({eventId,event:buildIntegrationEvent({event_id:eventId,event_type:eventType,occurred_at:occurred,source_system:'dfl_entregas',entity_type:'delivery',entity_id:item.id,correlation_id:externalOrderId||`dfl_entregas:delivery:${item.id}`,payload:{analyticsNativeDelivery:true,analyticsSourceRevision:item.revision,completed,completedAt:completedAt||null,createdAt:createdAt||null,updatedAt:updatedAt||null,sourceSystem:sourceSystem||null,externalOrderId:externalOrderId||null,externalOrderSource:externalOrderId&&sourceSystem==='dfl_site'?'dfl_site':null,value:Number.isFinite(value)?value:0,customerCharge:Number.isFinite(customerCharge)?customerCharge:0,paymentMethod,origin:str(item.data.origin).trim()||'manual',fulfillmentMode:str(item.data.fulfillment_mode).trim()||'delivery'}})});
  }

  for (const item of siteDeliveries) {
    const routeId = str(item.data.route_id).trim();
    const route = routeId ? routeMap.get(routeId) : undefined;
    const routeItems = routeId ? (routeItemsMap.get(routeId) || [item]) : [item];
    const stopGroups = groupReverseRouteStops(routeItems);
    const key = physicalStopKey(item);
    const stopIndex = stopGroups.findIndex((group) => group.key === key && group.deliveries.some(member=>member.id===item.id));
    const pendingGroups = stopGroups.filter(queuedStop);
    const pendingIndex = pendingGroups.findIndex((group) => group.key === key && group.pending.some(member=>member.id===item.id));
    const started = routeStarted(route);
    const types = eventTypes(item.data, route, pendingIndex, pendingGroups.length, stopGroups.length)
      .filter(type=>!terminalOnlyIds.has(item.id)||type==='delivery.completed');

    // Old-client backfill repairs status silently when the action is historical.
    // New durable obligations retain their real notification intent.
    const legacyHistorical=bool(item.data.completed) &&
      item.data.site_completion_sync_pending!==true &&
      Date.now()-Date.parse(str(item.data.completed_at))>30*60_000;
    const recoveryReplay = (statusRecoveryIds.has(item.id) && item.data.site_completion_sync_pending!==true) || legacyHistorical;

    const payload = {
      externalOrderId: str(item.data.external_order_id),
      externalOrderSource: 'dfl_site' as const,
      deliveryId: item.id,
      routeId: routeId || null,
      routeName: str(route?.name) || null,
      motoboyId: str(route?.motoboy_id) || null,
      motoboyName: str(route?.motoboy_name) || null,
      // Keep the legacy wire identity opaque; the canonical address key is internal.
      stopGroupId: stopKey(item.id,item.data),
      stopPosition: stopIndex >= 0 ? stopIndex + 1 : null,
      stopsAhead: started && pendingIndex >= 0 ? pendingIndex : null,
      totalStops: stopGroups.length || null,
      nextStop: started && pendingIndex === 0,
      // Somente declarar parada anterior concluida quando existe prova no estado da rota.
      previousStopCompleted: started && stopIndex > 0 &&
        stopGroups[stopIndex - 1]?.pending.length === 0,
      completedAt: str(item.data.completed_at) || null,
      operationalCompletionSource: item.data.operational_completion_source==='dfl_site' ? 'dfl_site' :
        item.data.operational_completion_source==='dfl_entregas' ? 'dfl_entregas' : null,
      preparationStartedAt: str(item.data.preparation_started_at) || null,
      preparationReadyAt: str(item.data.preparation_ready_at) || null,
      failedReason: null,
      ...(recoveryReplay ? { recoveryReplay: true } : {}),
      // Enviado mesmo com a emissão de falha desligada, para não prender pedido já marcado como falho.
      ...(resumedAttempt(item.data) ? { afterAttemptId: resumedAttempt(item.data)!.id } : {}),
    };

    // R82: eventos reais de cozinha independentes da rota e de seus eventos
    // de posicao. Mesmo id do kick dirigido (deduplicacao por event_id).
    if (['delivery','pickup'].includes(str(item.data.fulfillment_mode)) &&
        !bool(item.data.completed) && !routeStarted(route) &&
        !/cancel/i.test(str(item.data.site_order_status))) {
      const prepAt = str(item.data.preparation_started_at);
      const readyAt = str(item.data.preparation_ready_at);
      const kitchenStages: Array<{type:'delivery.kitchen_preparing'|'delivery.kitchen_ready';at:string}> = [];
      if (Number.isFinite(Date.parse(prepAt))) kitchenStages.push({type:'delivery.kitchen_preparing',at:prepAt});
      if (str(item.data.fulfillment_mode) === 'delivery' && Number.isFinite(Date.parse(readyAt))) kitchenStages.push({type:'delivery.kitchen_ready',at:readyAt});
      for (const stage of kitchenStages) {
        const eventId = `evt-v1__${stage.type}__${encodeURIComponent(item.id)}__kitchen-${stableHash(stage.at)}`;
        candidates.push({ eventId, event: buildIntegrationEvent({
          event_id:eventId,event_type:stage.type,occurred_at:stage.at,
          source_system:'dfl_entregas',entity_type:'delivery',entity_id:item.id,
          correlation_id:str(item.data.external_order_id),payload,
        })});
      }
    }

    for (const type of types) {
      if(positionCovered.has(item.id)&&type==='delivery.position_changed')continue; // replaced by durable authority; next_stop retains its messaging identity.
      // delivery.out_for_delivery representa a SAÍDA da rota, não cada
      // alteração posterior de posição. Sua identidade precisa permanecer
      // estável enquanto a rota estiver na rua para não gerar WhatsApp repetido.
      const identity = type === 'delivery.pickup_ready'
        ? { type, deliveryId: item.id, readyAt: str(item.data.pickup_ready_at) }
        : type === 'delivery.out_for_delivery'
        ? {
            type,
            deliveryId: item.id,
            routeId: routeId || null,
            startedAt: str(route?.started_at) || str(route?.departure_time),
            // Só quando houve nova tentativa: a volta à mesma rota não pode repetir o evento anterior.
            ...(resumedAttempt(item.data) ? { afterAttemptId: resumedAttempt(item.data)!.id } : {}),
          }
        : type==='delivery.failed'
        ? {type,deliveryId:item.id,attemptId:returnOf(item.data).attempt_id}
        : type==='delivery.redelivery_decided'
        ? {type,deliveryId:item.id,...redeliveryPayload(item.data)}
        : type==='delivery.completed'
        ? {
            type,
            deliveryId:item.id,
            externalOrderId:payload.externalOrderId,
            completedAt:payload.completedAt,
            ...(resumedAttempt(item.data) ? { afterAttemptId: resumedAttempt(item.data)!.id } : {}),
          }
        : { type, payload };

      const isStatusRecoveryEvent =
        statusRecoveryIds.has(item.id) && item.data.site_completion_sync_pending!==true && type === 'delivery.completed';

      const fingerprint = stableHash(
        isStatusRecoveryEvent
          ? { identity, recoveryProtocol: 'status-v17.4' }
          : identity,
      );
      // New deterministic dispatch identity repairs a previously acknowledged
      // but commercially deferred snapshot. Old dispatches are status-only.
      // A saída retomada nunca pode parecer anterior à reinserção.
      const dispatchAt=type==='delivery.out_for_delivery' ? latestIso([eventOccurredAt(type,item.data,route,routeItems),resumedAttempt(item.data)?.at||'']) : '';
      const dispatchHistorical=Boolean(dispatchAt) && Date.now()-Date.parse(dispatchAt)>30*60_000;
      const prefix=isStatusRecoveryEvent?'recovery-v17-4-':type==='delivery.completed'
        ? recoveryReplay?'terminal-r18-recovery-':'terminal-r18-' :
          type==='delivery.out_for_delivery'?'dispatch-r18-':'snapshot-';
      const eventId =
        `evt-v1__${type}__${encodeURIComponent(item.id)}__${prefix}${fingerprint}`;
      if(type==='delivery.completed' && terminalOnlyIds.has(item.id) && !isStatusRecoveryEvent)terminalEventIds.push(eventId);

      if (isStatusRecoveryEvent) {
        statusRecoveryReplayEventIds.push(eventId);
      }

      candidates.push({
        eventId,
        event: buildIntegrationEvent({
          event_id: eventId, event_type: type, occurred_at: dispatchAt || eventOccurredAt(type, item.data, route, routeItems),
          source_system: 'dfl_entregas', entity_type: 'delivery', entity_id: item.id,
          correlation_id: str(item.data.external_order_id),
          payload:type==='delivery.redelivery_decided'
            ? {...payload,...redeliveryPayload(item.data)}
            : type==='delivery.failed'
            ? {...payload,attemptId:returnOf(item.data).attempt_id,failedReason:returnOf(item.data).reason,...(redeliveryOn()?{redeliveryRequest:'redelivery_request_v1'}:{})}
            : dispatchHistorical ? {...payload,recoveryReplay:true} : payload,
        }),
      });
    }
  }

  let created = 0;
  let existing = 0;

  // Taxa de nova tentativa recebida depois da entrega: fila própria, limpa só com o evento já gravado.
  const feeSnap = redeliveryOn() && globalTracking
    ? await adminDb.collection('deliveries').where('redelivery_fee_sync_pending', '==', true).limit(20).get() : null;
  const feeSources: string[] = [];
  for (const doc of (feeSnap?.docs || []) as QueryDocumentSnapshot[]) {
    const data = doc.data() as Raw;
    const fee = settledFeeToReport(data as Parameters<typeof settledFeeToReport>[0]);
    const externalOrderId = str(data.external_order_id);
    if (data.source_system !== 'dfl_site' || !externalOrderId || !fee) continue;
    const { receivedAt, ...payload } = fee;
    const eventId = `evt-v1__delivery.redelivery_fee_settled__${encodeURIComponent(doc.id)}__${stableHash(payload)}`;
    candidates.push({ eventId, event: buildIntegrationEvent({
      event_id: eventId, event_type: 'delivery.redelivery_fee_settled', occurred_at: receivedAt,
      source_system: 'dfl_entregas', entity_type: 'delivery', entity_id: doc.id,
      correlation_id: externalOrderId, payload: { externalOrderId, ...payload },
    }) });
    feeSources.push(doc.id);
  }

  // O event_id é determinístico e create() já é atômico. Evitamos uma leitura
  // Firestore por candidato antes de cada create: ALREADY_EXISTS é o caminho
  // idempotente normal para snapshots já materializados.
  for (const candidate of candidates) {
    const ref = adminDb.collection('integration_outbox').doc(encodeURIComponent(candidate.eventId));
    try {
      await ref.create(buildOutboxRecord(candidate.event));
      created += 1;
    } catch (error) {
      const code = typeof error === 'object' && error && 'code' in error ? String((error as { code?: unknown }).code) : '';
      if (code === '6' || code === 'already-exists' || code === 'ALREADY_EXISTS') {
        existing += 1;
        continue;
      }
      throw error;
    }
  }

  for (const id of feeSources) await adminDb.collection('deliveries').doc(id).set({ redelivery_fee_sync_pending: false }, { merge: true });

  // Advance the legacy cursor only after its candidates have durable outbox
  // records. A failure before this commit leaves the same page recoverable.
  const lastLegacy=legacyTerminalDocs.at(-1);
  if(lastLegacy){
    const at=str(lastLegacy.data().completed_at);
    await adminDb.runTransaction(async tx=>{
      const current=(await tx.get(terminalCheckpointRef)).data()||{};
      const prevAt=str(current.completed_at),prevId=str(current.delivery_id);
      if(at>prevAt || (at===prevAt && lastLegacy.id>prevId))
        tx.set(terminalCheckpointRef,{completed_at:at,delivery_id:lastLegacy.id,updated_at:new Date().toISOString()},{merge:true});
    });
  }

  // DFL_R249_GATE1_CAPTURE — OFF por padrão, preserva fluxo existente.
  // Captura no máximo 20 pedidos do Site já lidos por este reconciliador.
  // Falha de auditoria futura NÃO bloqueia o relay logístico.
  if (!options.terminalOnly && process.env.DFL_TRACKING_GATE1_ACTIVE === '1' &&
      process.env.DFL_TRACKING_BACKGROUND_CAPTURE === '1' && trackingEnabled) {
    try {
      const { capabilities, reconcileConfirmedEvents } = await import('@/lib/tracking/gate1/storage');
      const c = await capabilities();
      if (c && !c.kill_switch && c.mode !== 'OFF') {
        for (const item of siteDeliveries.slice(0, 20)) {
          await reconcileConfirmedEvents(c.tenant, item.id);
        }
      }
    } catch (error) {
      console.warn('[tracking/gate1] captura adiada', error instanceof Error ? error.name : 'unknown');
    }
  }

  // Enqueuing is not an ACK. Only the relay transaction may clear the exact
  // source revision after the authenticated receiver confirms its projection.

  if (!directedAnalytics && (maintenanceDue || analyticsItems.length > 0)) {
    const newestCompletedCursor = recentCompletedDocs.reduce((latest, doc) => {
      const value = str((doc.data() as Raw).updated_at).trim();
      return value > latest ? value : latest;
    }, completedCursor);
    await maintenanceRef.set({
      ...(maintenanceDue ? { last_run_at: new Date().toISOString() } : {}),
      recent_completed_read: recentCompletedDocs.length,
      analytics_pending_read: analyticsItems.length,
      ...(newestCompletedCursor ? { completed_cursor: newestCompletedCursor } : {}),
    }, { merge: true });
  }

  return {
    ok: positionFailures.length===0,
    positionAuthorityEnabled,positionFailures,
    maintenanceDue,
    trackingEnabled,
    recoveryEnabled,
    analyticsEnabled,
    activeLimit,
    analyticsNativePendingRead: analyticsDocs.length,
    analyticsNativeCandidates: analyticsItems.length,
    analyticsBatchLimit:20,
    analyticsEventIds,
    siteDeliveries: siteDeliveries.length,
    activeSiteDeliveries: activeSnap?.size || 0,
    recentCompletedRecoveries: recentCompletedDocs.length,
    recoveryWindowHours: 168,
    routesRead: routeIds.length,
    candidates: candidates.length+positionEventIds.length,
    created:created+positionCreated,
    existing:existing+positionEventIds.length-positionCreated,
    positionEventIds,
    statusRecoveryReplayEnabled,
    statusRecoveryReplayRead: statusRecoveryDocs.length,
    statusRecoveryReplayEventIds,
    terminalEventIds,
    terminalPendingRead:pendingTerminalDocs.length,
    terminalLegacyRead:legacyTerminalDocs.length,
    eventIds: [...candidates.map((candidate) => candidate.eventId),...positionEventIds],
  };
}
