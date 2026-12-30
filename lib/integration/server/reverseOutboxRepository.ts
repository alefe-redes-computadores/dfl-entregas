import 'server-only';
import { FieldPath, FieldValue, type DocumentData, type DocumentReference, type QueryDocumentSnapshot, type Transaction } from 'firebase-admin/firestore';
import { adminDb } from './admin';
import { siteTerminalProof } from './siteTerminalAuthority';
import type { IntegrationEventEnvelope, IntegrationOutboxRecord } from '../contracts';
import { analyticsSnapshotRevision, revisionedNativeAnalytics } from './analyticsRevision';

const COLLECTION = 'integration_outbox';
const REVERSE_EVENT_TYPES = new Set([
  'delivery.payment_confirmed',
  'delivery.assigned',
  'delivery.out_for_delivery',
  'delivery.position_changed',
  'delivery.next_stop',
  'delivery.kitchen_preparing',
  'delivery.kitchen_ready',
  'delivery.preparation_review_acknowledged',
  'delivery.pickup_ready',
  'delivery.completed',
  'delivery.failed',
  'delivery.redelivery_decided',
  'delivery.redelivery_fee_settled',
  'route.started',
  'route.reordered',
  'route.completed',
]);

type Claimed = {
  refId: string;
  workerId: string;
  event: IntegrationEventEnvelope;
  attempts: number;
};

export type ReverseOutboxState = {
  exists: boolean;
  status: string;
  eventType: string | null;
  attempts: number;
  lockedAt: string | null;
  nextAttemptAt: string | null;
  processedAt: string | null;
  lastError: string | null;
};

export type ReverseOutboxClaimResult =
  | { kind: 'claimed'; item: Claimed }
  | { kind: 'not_claimed'; state: ReverseOutboxState };

function stateFrom(data?: DocumentData): ReverseOutboxState {
  if (!data) {
    return {
      exists: false,
      status: 'missing',
      eventType: null,
      attempts: 0,
      lockedAt: null,
      nextAttemptAt: null,
      processedAt: null,
      lastError: null,
    };
  }

  return {
    exists: true,
    status: String(data.status || 'unknown'),
    eventType: data.event_type ? String(data.event_type) : null,
    attempts: Number(data.attempts || 0),
    lockedAt: data.locked_at ? String(data.locked_at) : null,
    nextAttemptAt: data.next_attempt_at
      ? String(data.next_attempt_at)
      : null,
    processedAt: data.processed_at ? String(data.processed_at) : null,
    lastError: data.last_error ? String(data.last_error) : null,
  };
}

function eventFrom(data: DocumentData): IntegrationEventEnvelope {
  return {
    event_id: String(data.event_id),
    event_type: data.event_type,
    occurred_at: String(data.occurred_at),
    source_system: data.source_system,
    entity_type: data.entity_type,
    entity_id: String(data.entity_id),
    schema_version: data.schema_version,
    payload: data.payload,
    ...(data.correlation_id ? { correlation_id: String(data.correlation_id) } : {}),
    ...(data.causation_id ? { causation_id: String(data.causation_id) } : {}),
  };
}

function eligible(
  data: DocumentData,
  now: number,
  lockMs: number,
  allowFailedBeforeNextAttempt = false,
  allowDeadLetter = false,
) {
  if (data.source_system !== 'dfl_entregas') return false;
  const analytics=data.payload?.analyticsNativeDelivery===true;
  // Legacy native snapshots cannot be replayed against current analytics.
  // delivery.created is eligible only for the fenced native contract.
  if(analytics ? !revisionedNativeAnalytics(data) : !REVERSE_EVENT_TYPES.has(String(data.event_type)))return false;
  if(data.event_type==='delivery.payment_confirmed'){
    const p=data.payload as Record<string,unknown>|undefined;
    // A confirmação financeira do pedido do Site não depende do BOT (regra soberana do Pix, 30/12).
    // Só o Pix manual, que vira aviso ao cliente, continua atrás da chave do BOT.
    if(p?.manualPixV1===true&&process.env.DFL_BOT_PIX_CONFIRMATION_V2_ENABLED!=='true')return false;
  }
  if (data.status === 'pending') return true;
  if (data.status === 'failed') {
    if (allowFailedBeforeNextAttempt) return true;
    const next = data.next_attempt_at
      ? Date.parse(String(data.next_attempt_at))
      : 0;
    return !Number.isFinite(next) || next <= now;
  }
  if (data.status === 'processing') {
    const locked = data.locked_at ? Date.parse(String(data.locked_at)) : 0;
    return !Number.isFinite(locked) || locked + lockMs <= now;
  }
  if (data.status === 'dead_letter' && allowDeadLetter) return true;
  return false;
}

function timeOf(data: DocumentData) {
  const value = Date.parse(String(data.occurred_at || data.created_at || ''));
  return Number.isFinite(value) ? value : 0;
}

async function candidateDocs(limit: number) {
  const safeLimit = Math.max(1, Math.min(100, Math.trunc(limit || 20)));

  // Pending e o caminho quente. Failed/processing permanecem como recovery
  // limitado, sem restaurar tres scans minimos de 30 documentos por ciclo.
  const [pending, failed, processing] = await Promise.all([
    adminDb.collection(COLLECTION)
      .where('status', '==', 'pending')
      .limit(safeLimit)
      .get(),
    adminDb.collection(COLLECTION)
      .where('status', '==', 'failed')
      .limit(Math.max(2, Math.ceil(safeLimit / 4)))
      .get(),
    adminDb.collection(COLLECTION)
      .where('status', '==', 'processing')
      .limit(Math.max(2, Math.ceil(safeLimit / 4)))
      .get(),
  ]);

  const map = new Map<string, QueryDocumentSnapshot>();

  for (const snapshot of [pending, failed, processing]) {
    for (const doc of snapshot.docs) map.set(doc.id, doc);
  }

  return [...map.values()].sort((a, b) => {
    const delta = timeOf(a.data()) - timeOf(b.data());
    return delta || String(a.data().event_id || a.id)
      .localeCompare(String(b.data().event_id || b.id));
  });
}

/** Disposition is not an ACK. Keep the original event/attempts and never
 * retire financial, analytics or redelivery decisions on a logistics proof. */
async function supersedeSiteTerminalEvent(tx: Transaction, ref: DocumentReference, data: DocumentData, now: number) {
  const p = data.payload;
  if (data.source_system !== 'dfl_entregas' || !['delivery.completed','delivery.assigned','delivery.out_for_delivery','delivery.position_changed','delivery.next_stop'].includes(data.event_type) ||
      p?.externalOrderSource !== 'dfl_site' || p.analyticsNativeDelivery === true ||
      typeof p.deliveryId !== 'string' || p.deliveryId !== data.entity_id) return false;
  const deliveryRef = adminDb.collection('deliveries').doc(p.deliveryId);
  const delivery = (await tx.get(deliveryRef)).data();
  if (!delivery || delivery.external_order_id !== p.externalOrderId || delivery.operational_completion_source !== 'dfl_site') return false;
  const proof = await siteTerminalProof(tx, p.deliveryId, delivery);
  if (!proof) return false;
  // A completion does not authorize dropping a newer or undated event.
  const occurred = typeof data.occurred_at === 'string' ? Date.parse(data.occurred_at) : NaN;
  if (!Number.isFinite(occurred) || occurred > Date.parse(proof.completedAt)) return false;
  const updated = new Date(now).toISOString();
  tx.update(ref, { status: 'superseded', site_terminal_disposition_v1: {
    originalStatus: data.status, originalUpdatedAt: data.updated_at || null,
    authority: 'dfl_site', ...proof, dispositionAt: updated,
  }, updated_at: updated, locked_by: FieldValue.delete(), locked_at: FieldValue.delete(), next_attempt_at: FieldValue.delete() });
  if (delivery.site_completion_sync_pending === true) tx.update(deliveryRef, {
    site_completion_sync_pending: false, site_completion_synced_at: proof.verifiedAt,
    site_terminal_resolution_v1: { authority: 'dfl_site', ...proof }, updated_at: updated,
  });
  return true;
}

/** Bounded disposition-only lane: a dead letter is never claimed or replayed
 * by this scan. The cursor rotates even past unresolved/financial records. */
export async function retireProvenSiteTerminalDeadLetters(limit = 20) {
  const cap = Math.max(1, Math.min(20, Math.trunc(limit) || 20));
  const cursorRef = adminDb.collection('integration_checkpoints').doc('reverse_site_terminal_disposition_r24');
  const checkpoint = (await cursorRef.get()).data();
  const cursor = typeof checkpoint?.after_id === 'string' ? checkpoint.after_id : '';
  let query = adminDb.collection(COLLECTION).where('status', '==', 'dead_letter')
    .orderBy(FieldPath.documentId(), 'asc').limit(cap);
  if (cursor) query = query.startAfter(cursor);
  const page = await query.get();
  let superseded = 0;
  for (const doc of page.docs) {
    const retired = await adminDb.runTransaction(async tx => {
      const current = (await tx.get(doc.ref)).data();
      if (!current || current.status !== 'dead_letter') return false;
      return supersedeSiteTerminalEvent(tx, doc.ref, current, Date.now());
    });
    if (retired) superseded++;
  }
  const next = page.size === cap ? page.docs[page.docs.length - 1].id : '';
  if (next !== cursor) await cursorRef.set({ after_id: next, updated_at: new Date().toISOString() }, { merge: true });
  return { scanned: page.size, superseded };
}

export async function claimReverseOutboxBatch(input: {
  limit: number;
  workerId: string;
  lockMs: number;
}): Promise<Claimed[]> {
  const docs = await candidateDocs(input.limit);
  const claimed: Claimed[] = [];

  for (const candidate of docs) {
    if (claimed.length >= input.limit) break;
    const result = await adminDb.runTransaction(async (tx: Transaction) => {
      const fresh = await tx.get(candidate.ref);
      if (!fresh.exists) return null;
      const data = fresh.data()!;
      const now = Date.now();
      if (!eligible(data, now, input.lockMs)) return null;
      if(await supersedeSiteTerminalEvent(tx,candidate.ref,data,now)) return null;
      if(data.payload?.analyticsNativeDelivery===true){
        const delivery=await tx.get(adminDb.collection('deliveries').doc(data.entity_id));
        if(!delivery.exists||delivery.data()?.analytics_sync_pending!==true||analyticsSnapshotRevision(delivery.updateTime)!==data.payload.analyticsSourceRevision)return null;
      }

      const attempts = Number(data.attempts || 0) + 1;
      tx.update(candidate.ref, {
        status: 'processing',
        attempts,
        locked_by: input.workerId,
        locked_at: new Date(now).toISOString(),
        updated_at: new Date(now).toISOString(),
        last_error: FieldValue.delete(),
      });
      return { refId: candidate.id, workerId: input.workerId, event: eventFrom(data), attempts };
    });
    if (result) claimed.push(result);
  }
  return claimed;
}

export function exactTerminalAck(event:Record<string,unknown>,id:string,delivery:Record<string,unknown>,eventId:string){
 const p=event.payload as Record<string,unknown>|undefined;
 return event.event_id===eventId && eventId.startsWith('evt-v1__delivery.completed__'+encodeURIComponent(id)+'__terminal-r18-') &&
 event.status==='sent' && event.source_system==='dfl_entregas' && event.event_type==='delivery.completed' && event.entity_id===id &&
 typeof event.processed_at==='string' && Number.isFinite(Date.parse(event.processed_at)) &&
 p?.externalOrderSource==='dfl_site' && p.analyticsNativeDelivery!==true && p.deliveryId===id &&
 p.externalOrderId===delivery.external_order_id && p.completedAt===delivery.completed_at &&
 delivery.source_system==='dfl_site' && delivery.completed===true && delivery.site_completion_sync_pending===true &&
 delivery.operational_completion_source!=='dfl_site' && !/cancel/i.test(String(delivery.site_order_status||''));
}

export async function claimReverseOutboxByEventId(input: {
  eventId: string;
  workerId: string;
  lockMs: number;
  allowFailedBeforeNextAttempt?: boolean;
  allowDeadLetter?: boolean;
  recoverTerminalObligation?: boolean;
  expectedTerminal?: {deliveryId:string;completedAt:string};
}): Promise<ReverseOutboxClaimResult> {
  const ref = adminDb
    .collection(COLLECTION)
    .doc(encodeURIComponent(input.eventId));

  return adminDb.runTransaction(async (tx: Transaction) => {
    const fresh = await tx.get(ref);

    if (!fresh.exists) {
      return {
        kind: 'not_claimed',
        state: stateFrom(),
      };
    }

    const data = fresh.data()!;
    const now = Date.now();

    // A sent terminal identity can have a stale local pending marker after a
    // previous deployment. Repair only the exact durable ACK; do not send again.
    if(input.recoverTerminalObligation===true&&data.status==='sent'&&data.event_type==='delivery.completed'&&typeof data.entity_id==='string'&&input.eventId.startsWith('evt-v1__delivery.completed__'+encodeURIComponent(data.entity_id)+'__terminal-r18-')){
      const deliveryRef=adminDb.collection('deliveries').doc(data.entity_id);
      const delivery=(await tx.get(deliveryRef)).data();
      if(delivery&&exactTerminalAck(data,data.entity_id,delivery,input.eventId))tx.update(deliveryRef,{site_completion_sync_pending:false,site_completion_synced_at:data.processed_at,updated_at:new Date(now).toISOString()});
      return {kind:'not_claimed',state:stateFrom(data)};
    }
    if(input.expectedTerminal){
      const expected=input.expectedTerminal,p=data.payload as Record<string,unknown>|undefined;
      if(data.source_system!=='dfl_entregas'||data.event_type!=='delivery.completed'||data.entity_id!==expected.deliveryId||p?.deliveryId!==expected.deliveryId||p.externalOrderSource!=='dfl_site'||p.analyticsNativeDelivery===true||p.completedAt!==expected.completedAt)return {kind:'not_claimed',state:stateFrom(data)};
      const delivery=(await tx.get(adminDb.collection('deliveries').doc(expected.deliveryId))).data();
      if(!delivery||delivery.source_system!=='dfl_site'||delivery.external_order_id!==p.externalOrderId||delivery.completed!==true||delivery.completed_at!==expected.completedAt||delivery.site_completion_sync_pending!==true||delivery.operational_completion_source==='dfl_site'||/cancel/i.test(String(delivery.site_order_status||'')))return {kind:'not_claimed',state:stateFrom(data)};
    }
    // Only the automatic terminal lane may recover exhausted retries, and
    // only while the exact physical completion is still owed to Site.
    // Keep the existing manual dead-letter contract and a one-hour cooldown.
    let recoverTerminal = false;
    if (input.recoverTerminalObligation === true && data.status === 'dead_letter' &&
        data.event_type === 'delivery.completed' && data.source_system === 'dfl_entregas' &&
        Number.isFinite(Date.parse(String(data.updated_at || ''))) &&
        Date.parse(String(data.updated_at)) + 60 * 60_000 <= now) {
      const p = data.payload as Record<string, unknown> | undefined;
      if (p?.externalOrderSource === 'dfl_site' && p.analyticsNativeDelivery !== true &&
          p.recoveryReplay !== true && typeof p.deliveryId === 'string' &&
          p.deliveryId === data.entity_id && typeof p.completedAt === 'string') {
        const delivery = (await tx.get(adminDb.collection('deliveries').doc(p.deliveryId))).data();
        recoverTerminal = delivery?.site_completion_sync_pending === true &&
          delivery.source_system === 'dfl_site' && delivery.external_order_id === p.externalOrderId &&
          delivery.completed === true && delivery.completed_at === p.completedAt &&
          delivery.operational_completion_source === 'dfl_entregas' &&
          !/cancel/i.test(String(delivery.site_order_status || ''));
      }
    }
    if (
      !eligible(
        data,
        now,
        input.lockMs,
        input.allowFailedBeforeNextAttempt === true,
        input.allowDeadLetter === true || recoverTerminal,
      )
    ) {
      return {
        kind: 'not_claimed',
        state: stateFrom(data),
      };
    }

    if(await supersedeSiteTerminalEvent(tx,ref,data,now)) return {kind:'not_claimed',state:stateFrom({...data,status:'superseded'})};
    if(data.payload?.analyticsNativeDelivery===true){
      const delivery=await tx.get(adminDb.collection('deliveries').doc(data.entity_id));
      if(!delivery.exists||delivery.data()?.analytics_sync_pending!==true||analyticsSnapshotRevision(delivery.updateTime)!==data.payload.analyticsSourceRevision)
        return {kind:'not_claimed',state:stateFrom(data)};
    }
    const attempts = Number(data.attempts || 0) + 1;

    tx.update(ref, {
      status: 'processing',
      attempts,
      locked_by: input.workerId,
      locked_at: new Date(now).toISOString(),
      updated_at: new Date(now).toISOString(),
      last_error: FieldValue.delete(),
    });

    return {
      kind: 'claimed',
      item: {
        refId: ref.id,
        workerId: input.workerId,
        event: eventFrom(data),
        attempts,
      },
    };
  });
}

/**
 * A claim is valid only while the record is still processing with this worker
 * and claim-attempt counter. A stale sender must NEVER finalize a renewed lease.
 * We deliberately do not enforce elapsed lock time here: expiry alone doesn't
 * revoke a claim; another transaction must have reclaimed it first.
 */
export type ReverseOutboxLease = { workerId: string; attempts: number };

function isCurrentLease(data: DocumentData, lease: ReverseOutboxLease): boolean {
  return data.status === 'processing' &&
    typeof lease.workerId === 'string' &&
    lease.workerId.length > 0 &&
    data.locked_by === lease.workerId &&
    Number.isSafeInteger(lease.attempts) &&
    lease.attempts > 0 &&
    Number(data.attempts) === lease.attempts;
}

export async function markReverseOutboxSent(
  refId: string,
  lease: ReverseOutboxLease,
  analyticsAck?:{eventId:string;revision:string},
): Promise<boolean> {
  const ref = adminDb.collection(COLLECTION).doc(refId);
  return adminDb.runTransaction(async (tx: Transaction) => {
    const current = await tx.get(ref);
    if (!current.exists || !isCurrentLease(current.data()!, lease)) return false;
    const data=current.data()!;
    const p=data.payload as Record<string,unknown>|undefined;
    const nativeAnalytics=p?.analyticsNativeDelivery===true;
    if(nativeAnalytics&&(!revisionedNativeAnalytics(data)||analyticsAck?.eventId!==data.event_id||analyticsAck?.revision!==p?.analyticsSourceRevision))return false;
    const analyticsRef=nativeAnalytics?adminDb.collection('deliveries').doc(data.entity_id):null;
    const analyticsSnap=analyticsRef?await tx.get(analyticsRef):null;
    // The relay requires an explicit terminal ACK from Site before reaching here.
    // A late ACK for an older completion cannot clear a newer pending obligation.
    const completionRef=data.event_type==='delivery.completed' && p?.externalOrderSource==='dfl_site' &&
      p?.analyticsNativeDelivery!==true && typeof p.deliveryId==='string' &&
      p.deliveryId===data.entity_id && typeof p.completedAt==='string'
      ? adminDb.collection('deliveries').doc(p.deliveryId) : null;
    const completionSnap=completionRef ? await tx.get(completionRef) : null;
    const delivery=completionSnap?.data();
    const now = new Date().toISOString();
    // A real ACK may close its event, but cannot clear a newer source obligation.
    if(analyticsRef&&analyticsSnap?.exists&&analyticsSnap.data()?.analytics_sync_pending===true&&
       analyticsSnapshotRevision(analyticsSnap.updateTime)===analyticsAck?.revision){
      tx.update(analyticsRef,{analytics_sync_pending:false,analytics_synced_at:now,
        analytics_ack_event_id:analyticsAck!.eventId,analytics_ack_source_revision:analyticsAck!.revision});
    }
    if(completionRef && delivery?.site_completion_sync_pending===true &&
       delivery.source_system==='dfl_site' && delivery.external_order_id===p?.externalOrderId &&
       delivery.completed===true && delivery.completed_at===p?.completedAt)
      tx.update(completionRef,{site_completion_sync_pending:false,site_completion_synced_at:now,updated_at:now});
    tx.update(ref, {
      status: 'sent',
      ...(nativeAnalytics?{analytics_ack_event_id:analyticsAck!.eventId,analytics_ack_source_revision:analyticsAck!.revision}:{}),
      processed_at: now,
      updated_at: now,
      locked_by: FieldValue.delete(),
      locked_at: FieldValue.delete(),
      next_attempt_at: FieldValue.delete(),
      last_error: FieldValue.delete(),
    });
    return true;
  });
}

export async function markReverseOutboxFailed(input: {
  refId: string;
  workerId: string;
  attempts: number;
  error: string;
  maxAttempts: number;
}): Promise<boolean> {
  const ref = adminDb.collection(COLLECTION).doc(input.refId);
  return adminDb.runTransaction(async (tx: Transaction) => {
    const current = await tx.get(ref);
    if (!current.exists || !isCurrentLease(current.data()!, input)) return false;
    const dead = input.attempts >= input.maxAttempts;
    const backoffMs = Math.min(60 * 60_000, Math.max(5_000, 5_000 * 2 ** Math.max(0, input.attempts - 1)));
    const now = Date.now();
    tx.update(ref, {
      status: dead ? 'dead_letter' : 'failed',
      last_error: input.error.slice(0, 1000),
      updated_at: new Date(now).toISOString(),
      ...(dead ? { next_attempt_at: FieldValue.delete() } : { next_attempt_at: new Date(now + backoffMs).toISOString() }),
      locked_by: FieldValue.delete(),
      locked_at: FieldValue.delete(),
    });
    return true;
  });
}

/** Separate historical disposition, never added to sent/active counters. */
export async function reconciledAnalyticsCount(){
 return (await adminDb.collection(COLLECTION).where('status','==','reconciled').count().get()).data().count;
}

/** Obsolete nonfinancial historical events are not receipts or active obligations. */
export async function supersededCommercialCount(){
 return (await adminDb.collection(COLLECTION).where('status','==','superseded').count().get()).data().count;
}

export async function reverseOutboxStats() {
  const snapshots = await Promise.all(
    ['pending', 'processing', 'failed', 'dead_letter'].map(async (status) => ({
      status,
      count: (await adminDb.collection(COLLECTION).where('status', '==', status).count().get()).data().count,
    })),
  );
  return Object.fromEntries(snapshots.map((item) => [item.status, item.count]));
}

export async function recentReverseOutboxIssues(limit = 16) {
  const safeLimit = Math.max(1, Math.min(30, Math.trunc(limit)));
  const snapshots = await Promise.all(
    ['pending', 'processing', 'failed', 'dead_letter'].map((status) =>
      adminDb.collection(COLLECTION).where('status', '==', status).limit(safeLimit).get(),
    ),
  );
  return snapshots
    .flatMap((snapshot) => snapshot.docs.map((document) => {
      const data = document.data();
      const payload = data.payload && typeof data.payload === 'object' ? data.payload as Record<string, unknown> : {};
      return {
        eventId: String(data.event_id || decodeURIComponent(document.id)),
        eventType: String(data.event_type || 'evento'),
        entityId: String(data.entity_id || ''),
        routeId: String(payload.route_id || payload.routeId || ''),
        status: String(data.status || 'unknown'),
        attempts: Number(data.attempts || 0),
        occurredAt: String(data.occurred_at || data.created_at || ''),
        updatedAt: String(data.updated_at || ''),
        nextAttemptAt: data.next_attempt_at ? String(data.next_attempt_at) : null,
        lastError: data.last_error ? String(data.last_error).slice(0, 240) : null,
      };
    }))
    .sort((a, b) => {
      const aTime = Date.parse(a.updatedAt || a.occurredAt);
      const bTime = Date.parse(b.updatedAt || b.occurredAt);
      const delta = (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0);
      return delta || a.eventId.localeCompare(b.eventId);
    })
    .slice(0, safeLimit);
}
