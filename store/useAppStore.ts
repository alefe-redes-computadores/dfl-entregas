import { setOperationRegion } from '@/lib/operation-region';
import { STALE_RECOVERED_MESSAGE, dropConfirmedAbsent, incrementalSince, isStaleRecordError, transferAlreadyApplied, withReadableMessage, openIdsToVerify, unionById } from '@/lib/operation/open-set-reconciliation';
import {transitionShift,normalizeShiftRoster,currentOpenShift,shiftForNewRecord,assertSameOpenShift,type ShiftReceipt,type ShiftRosterChange} from '@/lib/operation/shift-context';
import { readStockProduct } from '@/lib/stock';
import {findStrongCustomer,activeCustomer,assertActiveCustomerRecord,assertActiveCustomerLinks} from '@/lib/customer-identity-360';
import {assertBeverageCatalogLinks} from '@/lib/operation/beverage-normalization';
import {prepareSelectedPlaceOrder} from '@/lib/customer-places-store';
import {customerIdentityRequest} from '@/lib/integration/client/customerIdentity';
import { futureRoutePlan } from '@/lib/operation/future-route-planning';
import { create } from 'zustand';
import { isFutureScheduledDelivery } from "@/lib/scheduled-delivery";
import { toast } from '@/lib/operational-toast';
import { persist } from 'zustand/middleware';
import { operationalPersistStorage, stableHead } from '@/lib/store/operationalPersistStorage';
import { archiveNativeLegacyOperationalCache } from '@/lib/operation/financial-cache-archive';
import {compatibleFinancialClaims,financialEpochBuild,FINANCIAL_CACHE_KEY,newFinancialEncoding} from '@/lib/operation/financial-epoch';
import {assertNewFinancialEncodingAuthorized} from '@/lib/operation/financial-epoch-client';
import { collection, doc, setDoc, getDoc, getDocFromServer, getDocs, getDocsFromServer, waitForPendingWrites, updateDoc, deleteDoc, writeBatch, deleteField, arrayUnion, arrayRemove, runTransaction, query, where, limit as firestoreLimit } from 'firebase/firestore';
import { assertEntityRevision, guardedEntityUpdate, nextEntityRevision } from '@/lib/store/guardedEntityUpdate';
import {samePurchaseCreationIntent,PurchaseAttemptConflict} from '@/lib/operation/purchase-draft-authority';
import {assertReceiptDocumentConsistent} from '@/lib/operation/purchase-receipt';
import { confirmPreparationReview, hasPendingPreparationReview } from '@/lib/preparation-checklist';
import { createSerializedWriteQueue } from '@/lib/store/serializedWriteQueue';
import { isLocalSafeSitePatch, isOfflineFailure } from '@/lib/operation/siteLocalFirst';
import { queueDeliveryDocuments } from '@/lib/store/atomicDeliveryWriteQueue';
import { recordActionLatency } from '@/lib/operation/action-latency';
import { beginOperationalWrite, finishOperationalWrite, observeOperationalWrite } from '@/lib/operation/operational-write-journal';
import { confirmCriticalWrite, confirmsDeparture, confirmsSiteCompletion, newCriticalAttemptId, CriticalWriteUnverified } from '@/lib/operation/critical-write-confirmation';
import { changedRouteOrderDocuments, routeSequenceValue, nextRouteInsertionIndex, routeHasProtectedOrder } from '@/lib/operation/route-sparse-order';
import {parseRouteSequence,routeSequenceClaimKey,routeSequenceClaimNames,reserveRouteSequence} from '@/lib/operation/next-route-name';
import { deliveryImportDocumentId, assertFreshRemoteImportIds } from '@/lib/operation/delivery-import-identity'; // DFL_R201_ATOMIC_IMPORT
import {requiresConfirmedCreation,appendConfirmedCreations} from '@/lib/operation/delivery-creation-recovery';
import { createKeyedWriteQueue } from '@/lib/store/keyedWriteQueue';
import { rollbackAddedEntity, rollbackUpdatedEntity, rollbackDeletedEntity, rollbackAddedEntities, rollbackUpdatedEntities } from '@/lib/operation/optimisticRollback';
import { signInWithPopup, signOut, signInWithCredential, GoogleAuthProvider, User as FirebaseUser } from 'firebase/auth';
import { db, auth, googleProvider } from '@/lib/firebase';
import { Capacitor } from '@capacitor/core';
import { GoogleAuth } from '@codetrix-studio/capacitor-google-auth';
import {
  cancelRouteDurationReminder,
  notifyRouteStarted,
  scheduleRouteDurationReminder,
  cancelStockSupplyCheckReminder,
  DEFAULT_NOTIFICATION_PREFERENCES,
  notifyIfoodRoutePending,
  notifyNewSiteOrder,
  notifyRouteFinished,
  notifyStockThresholdChanges,
  notifySyncFailure,
  scheduleStockSupplyCheckReminder,
  type NotificationPreferences,
} from '@/lib/native/notifications';
import type { Route, Delivery, Customer, OrderOrigin, Motoboy, Fueling, StockSupply, StockSupplier, TeamMember, StockProduct, StockMovement, DaySchedule, StorePause, HolidayOverride, IfoodPendingConfirmation, OperationalExpense, MotoboySettlementCategory, MotoboyAdjustment } from '@/types';
import { isDeliveryFulfillment } from '@/lib/delivery-mode';
import {
  dateKey,
  deliveryDate,
  deliveryOperationalDateKey,
  isSyntheticOperationalRoute,
  routeDate,
  routeOperationalDateKey,
  routeStartedAt,
} from '@/lib/operational-time';
import { isClosedSettlement, settlementDocumentId, assertCompleteSettlementAdjustments, samePendingAdjustmentIntent, assertExplicitSettlementDisposition, assertSettlementQuotaSnapshot } from '@/lib/motoboy-settlement-authority';
import { assertTemporaryCustomerBinding } from '@/lib/operation/temporary-customer-identity';
import { assertAuthorizedReturnPayment, redeliveryAdjustmentDocumentId } from '@/lib/motoboy-redelivery-authorization';
import { reconcileIfoodConfirmation } from '@/lib/ifood-confirmation-authority';
import { orderConfirmationCode } from '@/lib/operation/ifoodOrderCode';
import { fuelingDate } from '@/lib/fueling-analytics';
import { INITIAL_STOCK_PRODUCTS, INITIAL_STOCK_SUPPLIERS, STOCK_CATALOG_VERSION } from '@/lib/stock-catalog';
import {
  customerIdentityEvidence,
  extractCustomerNeighborhood,
  findExistingCustomer,
  nextCustomerName,
  normalizeCustomerAddress,
  normalizeCustomerName,
  normalizeCustomerPhone,
} from '@/lib/customer-identity';
import { customerPhones, customerAddresses, customerContactPayload } from '@/lib/customer-contact-book';
import { needsManualOrderNumber, withManualOrderNumber } from '@/lib/manual-order-number';
import { deliverySplitStatus } from '@/lib/delivery-payment-split';
import { ensureDeviceSlot, manualNumberLedger, manualNumberTag } from '@/lib/device-slot';
import { appendRelationshipNote, relationshipNotes, RELATIONSHIP_NOTES_STORED_MAX, type RelationshipNoteInput } from '@/lib/customer-relationship-notes';
import { stockProductCategory, suggestStockCategory } from '@/lib/stock-categories';
import { deliveryStopKey, expandStopOrder, groupDeliveriesByStop, keepPinnedStopPositions, moveStopToIndex, stopDeliveryIds } from '@/lib/route-stops';
import { rollbackRouteOrderFields, withRouteOrderWriteLock } from '@/lib/route-order-write-guard';
import { validOriginPoint } from '@/lib/store-origin';
import { assertClassificationPatch } from '@/lib/operation/classification-correction';
import { canMoveReceiptToPlatform, isPlatformManagedPayment, deliveryCustomerCharge, paymentStateForInput, isManualPixConfirmationTransition, sitePixCommerciallyCompatible, siteCashPixConversionEligible, buildSiteCashPixProof, isCanonicalPlatformEncoding, completionReceiptPatch, sitePixConfirmedByCompletion } from '@/lib/delivery-finance';
import { applyReceipt, balanceCents, canReceiveLater, limitCheck, newDeferredPayment, receivedCents } from '@/lib/operation/receivables';
import { textIdentityKey } from '@/lib/operation/text-identity';
import { isSiteOrderAwaitingConfirmation, isSitePixAwaitingAdvance, SITE_PIX_HOLD_MESSAGE, isSiteOrderAwaitingHomeReview } from '@/lib/integration/site-order';
import { latestSyncDiagnostic, recordSyncDiagnostic } from '@/lib/sync-diagnostics';
import { noteOperationalSyncAttempt } from '@/lib/operation/operational-sync-attempt';
import { assertRemoteSyncSnapshots } from '@/lib/operation/snapshot-sync-safety';
import { keepSameContent, keepUnchanged, mergeCloudFirstById, mergeDeliveriesPreservingExpansion } from '@/lib/operation/snapshotMerge';
import { deliveriesForRouteIndexed, findByIdIndexed } from '@/lib/operation/collection-lookup-index';
import { assertPreparationReviewTransition, assertRemoteDeliveryTransition, assertRouteClosureStable, assertRemoteSettlementAdjustment, sameData, isRevisionOnlyAdvance, isDeliveryRevisionOnlyAdvance, isSiteNoticeOnlyAdvance, observedWithSiteNotices, siteNoticeFields, revisionAfterSiteNotices } from '@/lib/operation/remoteOperationGuards';
import { redispatchNeedsAcceptance } from '@/lib/operation/redelivery-request';
import { isAwaitingRedelivery } from '@/lib/operation/return-to-store';
import { concludesOnSiteDeparture } from '@/lib/operation/site-logistics';
import { completionBlockedByReturn, RETURN_BLOCK_MESSAGE } from '@/lib/operation/returned-handover';
import { assertRouteStopTransfer, appendRouteTransferAudit, type StopTransferAudit } from '@/lib/operation/route-stop-transfer-policy';
import { resolveDestination, destinationNeedsCheck } from '@/lib/operation/destination-authority';
import { isSuperadminUid } from '@/lib/access/roles';
import { captureOperationalBaseline, operationalDeliverySignature, operationalRouteSignature, preserveInFlightLocalEdits, trustedIncrementalCheckpoint, syncOwnerStillCurrent } from '@/lib/operation/snapshot-sync-safety';
import { markUnreadSiteOrders, readUnreadSiteOrderIds } from '@/lib/site-order-inbox';
import { shouldAlertSiteOrderNow } from '@/lib/operation/site-order-alert-policy';
import { buildSmartRouteOrder, deliveryPoint } from '@/lib/route-intelligence';
import { kickSiteRoute } from '@/lib/integration/client/routeKick';
import { hmlRelayKick } from '@/lib/integration/client/hmlRelayKick';
import { buildAtomicManualPixRecord, buildAtomicSitePixRecord } from '@/lib/integration/atomicPixRecord';
import { buildAtomicPreparationReviewRecord } from '@/lib/integration/atomicPreparationReviewRecord';
import {
  clampStockExit,
  roundStockQuantity,
  stockExitExceeds,
} from '@/lib/stock-precision';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { isRouteDepartureReady, pendingPreparationReviews, routeDepartureSignature, routeDepartureActiveDeliveries,assertAssociationStartState,membershipReceipt,RouteDepartureConflict,recoverRouteDepartureConflict,reconcileDepartureSignature,departureRevisionOnly,departureRouteRevisionOnly,departureAckProjection,departureTaskFingerprints,assertDepartureDraftVersion,partialDeparturePatch,type DepartureDraftVersion,type DepartureTaskReceipts } from '@/lib/operation/route-departure-readiness';
import { assertSiteRouteAllocation, siteInboxProjection } from '@/lib/operation/siteInboxPolicy';
import { activeRouteDeliveries, canAutoCloseRoute } from '@/lib/route-closure-eligibility';
import { groupStockSupplyItems, planStockSupplyLedger } from '@/lib/stock-supply-ledger';
import {validCountReason} from '@/lib/operation/stockCountDraft';
import { planStockMovement, planStockCount, type StockCountInput } from '@/lib/stock-mutation-plan';
import { assertFreightIncluded,assertPostedFreightUnchanged,freightPostingId,planPurchaseFreight,planLinkedUberCorrection,structuredFreight,allowsZeroCollectionFee } from '@/lib/operation/stock-freight';

type FreightPendingIndex=Record<string,string[]>;
const freightPendingIndex=(value:unknown):FreightPendingIndex=>{
  if(value===undefined)return {};
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Índice de fretes inválido.');
  const result:FreightPendingIndex={};
  for(const [date,ids] of Object.entries(value)){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Array.isArray(ids)||!ids.every(id=>typeof id==='string'))throw Error('Índice de fretes inválido.');
    result[date]=[...new Set(ids)];
  }
  return result;
};

function releaseFreightReservation(index:FreightPendingIndex,date:string,id:string){
  const remaining=(index[date]||[]).filter(value=>value!==id);
  if(remaining.length)index[date]=remaining;else delete index[date];
}

async function commitPurchaseFreight(next:StockSupply,previous:StockSupply|undefined,actor?:{uid?:string;name?:string}){
  if(!actor?.uid||!syncOwnerStillCurrent(actor.uid,useAppStore.getState().user?.uid))throw Error('A conta mudou. Reabra a compra.');
  const now=next.updated_at;
  let historicalClosed=false;
  if(next.freight_kind==='motoboy'&&!previous?.freight_posted_at){
    const sourceId=`motoboy:${next.freight_motoboy_id}:${dateKey(next.occurred_at)}`;
    const historical=await getDocs(query(collection(db,'operational_expenses'),where('source_id','==',sourceId)));
    historicalClosed=!historical.empty;
  }
  return runTransaction(db,async transaction=>{
    const supplyRef=doc(db,'stock_supplies',next.id);
    const snapshot=await transaction.get(supplyRef);
    const remote=snapshot.exists()?{...snapshot.data(),id:snapshot.id} as StockSupply:undefined;
    if(!actor?.uid||!syncOwnerStillCurrent(actor.uid,useAppStore.getState().user?.uid))throw Error('A conta mudou. Reabra a compra.');
    if(!previous&&remote){if(!samePurchaseCreationIntent(remote,next))throw new PurchaseAttemptConflict(remote.id);return {supply:remote} as ReturnType<typeof planPurchaseFreight>;}
    if(Boolean(previous)!==snapshot.exists())throw Error('Compra alterada em outro aparelho. Sincronize antes de repetir.');
    if(historicalClosed)throw Error('O acerto da coleta já foi fechado. Não é possível lançar novo frete.');
    if(remote&&remote.updated_at!==previous?.updated_at)throw Error('Compra alterada em outro aparelho. Atualize a tela.');
    if(remote?.stock_integrated_at)throw Error('Compra já integrada ao estoque.');
    const candidate={...remote,...next,freight_posted_at:remote?.freight_posted_at,freight_posting_id:remote?.freight_posting_id,freight_operational_date:remote?.freight_operational_date};
    if(!actor?.uid||!syncOwnerStillCurrent(actor.uid,useAppStore.getState().user?.uid))throw Error('A conta mudou. Reabra a compra.');
    if(remote)assertPostedFreightUnchanged(remote,candidate);
    if(remote?.freight_posted_at){transaction.set(supplyRef,sanitizeForFirebase(candidate));return {supply:candidate} as ReturnType<typeof planPurchaseFreight>;}
    const previousDriverId=remote?.freight_kind==='motoboy'?remote.freight_motoboy_id:undefined;
    const nextDriverId=candidate.freight_kind==='motoboy'?candidate.freight_motoboy_id:undefined;
    const driverIds=[...new Set([previousDriverId,nextDriverId].filter((id):id is string=>Boolean(id)))];
    const driverRecords=new Map<string,{ref:ReturnType<typeof doc>;driver:Motoboy;pending:FreightPendingIndex}>();
    for(const id of driverIds){
      const ref=doc(db,'motoboys',id),snap=await transaction.get(ref);
      if(!snap.exists())throw Error('Motoboy não encontrado.');
      driverRecords.set(id,{ref,driver:{...snap.data(),id:snap.id} as Motoboy,pending:freightPendingIndex(snap.data().freight_pending_by_date)});
    }
    const nextDriver=nextDriverId?driverRecords.get(nextDriverId):undefined;
    const plan=planPurchaseFreight(candidate,nextDriver?.driver,now,actor);
    const reservationId=freightPostingId(candidate.id);
    // Reserve the competence while the purchase is still awaiting collection.
    // The same driver document is read by settlement closure, so Firestore retries concurrent changes.
    if(previousDriverId&&remote)releaseFreightReservation(driverRecords.get(previousDriverId)!.pending,dateKey(remote.occurred_at),reservationId);
    if(nextDriver&&nextDriverId){
      const date=dateKey(candidate.occurred_at);
      const closed=await transaction.get(doc(db,'operational_expenses',settlementDocumentId(`motoboy:${nextDriverId}:${date}`)));
      if(closed.exists())throw Error('O acerto da coleta já foi fechado. Não é possível lançar novo frete.');
      nextDriver.pending[date]=[...new Set([...(nextDriver.pending[date]||[]),reservationId])];
    }
    if(!actor?.uid||!syncOwnerStillCurrent(actor.uid,useAppStore.getState().user?.uid))throw Error('A conta mudou. Reabra a compra.');
    if(plan.adjustment){
      const adjustmentRef=doc(db,'motoboy_adjustments',plan.adjustment.id);
      const existing=await transaction.get(adjustmentRef);
      if(existing.exists())throw Error('Frete já lançado.');
      if(!actor?.uid||!syncOwnerStillCurrent(actor.uid,useAppStore.getState().user?.uid))throw Error('A conta mudou. Reabra a compra.');
      transaction.set(adjustmentRef,sanitizeForFirebase(plan.adjustment));
    }else if(plan.expense){
      const expenseRef=doc(db,'operational_expenses',plan.expense.id);
      const existing=await transaction.get(expenseRef);
      if(existing.exists())throw Error('Frete Uber já lançado.');
      if(!actor?.uid||!syncOwnerStillCurrent(actor.uid,useAppStore.getState().user?.uid))throw Error('A conta mudou. Reabra a compra.');
      transaction.set(expenseRef,sanitizeForFirebase(plan.expense));
    }
    for(const {ref,pending} of driverRecords.values())transaction.update(ref,{freight_pending_by_date:pending,updated_at:now});
    transaction.set(supplyRef,sanitizeForFirebase(plan.supply));
    return plan;
  });
}

async function commitLinkedUberCorrection(id:string,input:{expectedUpdatedAt:string;amount:number;reason:string},actor:{uid:string;name?:string}){
  return runTransaction(db,async transaction=>{
    const expenseRef=doc(db,'operational_expenses',id);
    const expenseSnap=await transaction.get(expenseRef);
    if(!expenseSnap.exists())throw Error('Despesa não encontrada.');
    const expense={...expenseSnap.data(),id:expenseSnap.id} as OperationalExpense;
    const source=expense.source_id||'';
    if(!source.startsWith('purchase-freight:'))throw Error('Despesa não possui vínculo de frete.');
    const supplyId=source.slice('purchase-freight:'.length);
    if(!supplyId||supplyId.includes('/')||id!==freightPostingId(supplyId))throw Error('Identidade do frete inválida.');
    const supplyRef=doc(db,'stock_supplies',supplyId);
    const supplySnap=await transaction.get(supplyRef);
    if(!supplySnap.exists())throw Error('Compra vinculada não encontrada.');
    const supply={...supplySnap.data(),id:supplySnap.id} as StockSupply;
    const plan=planLinkedUberCorrection(supply,expense,{...input,actor,now:new Date().toISOString()});
    transaction.update(supplyRef,sanitizeForFirebase(plan.supplyPatch));
    transaction.update(expenseRef,sanitizeForFirebase(plan.expensePatch));
    return plan;
  });
}

async function deleteUnpostedStockSupply(id:string){
  const ref=doc(db,'stock_supplies',id);
  await runTransaction(db,async transaction=>{
    const remote=await transaction.get(ref);
    if(!remote.exists())throw Error('Compra não encontrada.');
    const supply={...remote.data(),id:remote.id} as StockSupply;
    if(supply.freight_posted_at||supply.stock_integrated_at)throw Error('Compra integrada ou frete lançado não pode ser excluído.');
    if(supply.freight_kind==='motoboy'&&supply.freight_motoboy_id){
      const driverRef=doc(db,'motoboys',supply.freight_motoboy_id);
      const driver=await transaction.get(driverRef);
      if(!driver.exists())throw Error('Motoboy da coleta não encontrado.');
      const index=freightPendingIndex(driver.data().freight_pending_by_date);
      releaseFreightReservation(index,dateKey(supply.occurred_at),freightPostingId(id));
      transaction.update(driverRef,{freight_pending_by_date:index,updated_at:new Date().toISOString()});
    }
    transaction.delete(ref);
  });
}

const stockWriteConnectionError = (error: unknown) => {
  const code = String((error as { code?: unknown } | null)?.code || '');
  return /unavailable|deadline-exceeded|failed-precondition/.test(code);
};

const routeCreateLocks = new Set<string>();
const deliveryMutationLocks = new Set<string>();
// Serializa cadastros do mesmo nome dentro desta sessão, sem presumir identidade.
const customerCreationFlights = new Map<string, Promise<string>>();

// A chave do lock representa a tentativa/ID, não o motoboy: o mesmo motoboy pode ter várias rotas no dia.
const routeOperationKey = (route: Pick<Route, 'id'>) => route.id;

const sameExternalDelivery = (left: Delivery, right: Delivery) => {
  if (left.id === right.id) return true;
  if (left.external_order_id && right.external_order_id) {
    return left.source_system === right.source_system && left.external_order_id === right.external_order_id;
  }
  const leftIfood = (left.ifood_id || '').replace(/\D/g, '');
  const rightIfood = (right.ifood_id || '').replace(/\D/g, '');
  if (leftIfood && rightIfood && leftIfood === rightIfood) return true;
  const left99 = left.origin === 'food99' ? (left.order_id || '').replace(/\D/g, '') : '';
  const leftKeeta = left.origin === 'keeta' ? (left.order_id || '').trim().toUpperCase() : '';
  const right99 = right.origin === 'food99' ? (right.order_id || '').replace(/\D/g, '') : '';
  const rightKeeta = right.origin === 'keeta' ? (right.order_id || '').trim().toUpperCase() : '';
  if (!(left99 && right99 && left99 === right99) && !(leftKeeta && rightKeeta && leftKeeta === rightKeeta)) return false;
  // Rascunhos recuperados mantêm a data comercial no ID; a data operacional é a do cadastro.
  const leftCanonical=deliveryImportDocumentId(left),rightCanonical=deliveryImportDocumentId(right);
  if(leftCanonical&&rightCanonical)return leftCanonical===rightCanonical;
  const leftDate = deliveryDate(left);
  const rightDate = deliveryDate(right);
  return Boolean(leftDate && rightDate && dateKey(leftDate) === dateKey(rightDate));
};


async function autoOrganizeLoadedRouteAfterInsert(
  routeId: string,
  deliveries: Delivery[],
  customers: Customer[],
  settings: { storeLatitude?: number; storeLongitude?: number; routeOrderingMode?: 'manual' | 'smart' },
) {
  if (!routeId || settings.routeOrderingMode !== 'smart') return;
  // Prioridade absoluta a qualquer ordem manual confirmada nesta rota.
  // Não rearranjar parcialmente a lista após inserir um novo pedido.
  if (deliveries.some((delivery) => delivery.route_id === routeId && !delivery.completed &&
    delivery.order_source === 'manual' && Boolean(delivery.order_updated_at))) return;
  const items = deliveries
    .filter((delivery) => delivery.route_id === routeId && !delivery.completed && !isCancelledSiteDelivery(delivery))
    .sort((a, b) => (a.order_index ?? 999999) - (b.order_index ?? 999999));
  const groups = groupDeliveriesByStop(items);
  if (groups.length < 2) return;

  // R294: prioridade e ordem manual sao autoridades persistidas. O antigo
  // incremental gravava ordem 'smart' no Firestore sem conciliar o snapshot
  // local; reiniciar o app parecia embaralhar uma rota ja organizada.
  // A nova entrega nao autoriza recalcular uma rota manualmente ordenada.
  if (routeHasProtectedOrder(items)) return;

  const origin = validOriginPoint(settings.storeLatitude, settings.storeLongitude);
  if (!origin) return;

  const lockedAt = new Map<number, (typeof groups)[number]>();
  const freeGroups: typeof groups = [];
  groups.forEach((group, index) => {
    const locked = group.deliveries.some(
      (delivery) => delivery.order_locked === true && delivery.order_source !== 'smart',
    );
    if (locked) lockedAt.set(index, group);
    else freeGroups.push(group);
  });
  if (freeGroups.length < 2) return;

  const customerMap = new Map(customers.map((customer) => [customer.id, customer]));
  const freeStops = freeGroups.map((group) => {
    const delivery = group.representative;
    const customer = customerMap.get(delivery.customer_id);
    return { delivery, customer, point: deliveryPoint(delivery, customer) };
  });
  if (freeStops.filter((stop) => Boolean(stop.point)).length < 2) return;

  const smartFree = buildSmartRouteOrder(origin, freeStops);
  // Evita varrer todos os grupos livres para cada parada escolhida.
  const freeByKey = new Map(freeGroups.map((group) => [group.key, group] as const));
  const orderedFree = smartFree
    .map((stop) => freeByKey.get(deliveryStopKey(stop.delivery)))
    .filter((group): group is (typeof groups)[number] => Boolean(group));
  const finalGroups: typeof groups = [];
  let freeCursor = 0;
  for (let index = 0; index < groups.length; index += 1) {
    finalGroups[index] = lockedAt.get(index) || orderedFree[freeCursor++];
  }

  const expanded = finalGroups.flatMap((group) => group.deliveries.map((delivery) => delivery.id));
  const byDeliveryId = new Map(items.map((item) => [item.id, item] as const));
  const now = new Date().toISOString();
  const updates = expanded
    .map((id, index) => {
      const current = byDeliveryId.get(id);
      if (!current || current.order_locked === true) return null;
      if ((current.order_index ?? -1) === index && current.order_source === 'smart' && current.order_smart_route_id === routeId) return null;
      return { id, order_index: index, order_source: 'smart' as const, order_updated_at: now, order_smart_route_id: routeId };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
  if (!updates.length) return;

  // Se o gerente reordenou durante o calculo da insercao, cancelar o lote.
  // Uma leitura do estado atual evita gravar em cima de indices manuais.
  const latestRouteItems = useAppStore.getState().deliveries.filter(
    (item) => item.route_id === routeId && !item.completed && !isCancelledSiteDelivery(item),
  );
  if (routeHasProtectedOrder(latestRouteItems)) return;
  const actorUid=useAppStore.getState().user?.uid;
  if(!actorUid)return;
  // A pin saved while automatic sorting is in flight must win. Read every
  // observed member in the transaction before writing any ordering metadata.
  const applied=await queueDeliveryDocuments(queueEntityWrite,items.map(d=>d.id),()=>runTransaction(db,async tx=>{
    const snaps=await Promise.all(items.map(d=>tx.get(doc(db,'deliveries',d.id))));
    const remote=snaps.map(s=>s.exists()?{...s.data(),id:s.id} as Delivery:null);
    if(!syncOwnerStillCurrent(actorUid,useAppStore.getState().user?.uid)||remote.some((d,i)=>!d||d.route_id!==routeId||d.completed||isCancelledSiteDelivery(d)||d.updated_at!==items[i].updated_at||d.order_index!==items[i].order_index||d.order_locked!==items[i].order_locked)||routeHasProtectedOrder(remote.filter((d):d is Delivery=>Boolean(d))))return false;
    updates.forEach(update=>tx.update(doc(db,'deliveries',update.id),sanitizeForFirebase({...update,updated_at:now})));
    return true;
  }));
  if(applied&&syncOwnerStillCurrent(actorUid,useAppStore.getState().user?.uid)){
    const patches=new Map(updates.map(d=>[d.id,d]));
    const originals=new Map(items.map(d=>[d.id,d]));
    useAppStore.setState(state=>({deliveries:state.deliveries.map(d=>{
      const patch=patches.get(d.id),before=originals.get(d.id);
      return patch&&before&&d.route_id===routeId&&d.updated_at===before.updated_at&&d.order_locked===before.order_locked&&d.order_index===before.order_index?{...d,...patch,updated_at:now}:d;
    })}));
  }
}

interface AppState {
  user: FirebaseUser | null;
  authLoaded: boolean;
  hasHydrated: boolean;
  routes: Route[];
  /** Somente UI: rotas aguardando confirmação remota de fechamento. */
  closingRouteIds: string[];
  deliveries: (Delivery & { is_expanded?: boolean })[];
  customers: Customer[];
  motoboys: Motoboy[];
  fuelings: Fueling[];
  stockSupplies: StockSupply[];
  stockSuppliers: StockSupplier[];
  teamMembers: TeamMember[];
  stockProducts: StockProduct[];
  stockMovements: StockMovement[];
  ifoodPendingConfirmations: IfoodPendingConfirmation[];
  operationalExpenses: OperationalExpense[];
  motoboyAdjustments: MotoboyAdjustment[];
  selectedDate: Date;
  isSyncing: boolean;
  syncError: boolean;
  /** Uma sincronização já terminou nesta sessão (com sucesso ou falha). Nunca persistido. */
  syncSettled: boolean;
  /** R19: última busca integral confirmada pelo servidor, por conta. */
  syncCheckpoint: { uid: string; at: string } | null;
  isPrivacyMode: boolean;
  routeAlertsEnabled: boolean;
  theme: 'dark' | 'light' | 'system';
  storeSettings: {
    isOpen: boolean;
    settlementShift?: ShiftReceipt;
    settlementShiftHistory?: Record<string,ShiftReceipt>;
    openingTime: string; // Legado
    closingTime: string; // Legado
    activeDays: number[]; // Legado
    alertsEnabled: boolean;
    storeAddress?: string;
    /** Município da operação (busca e mapas). Ausente = Patos de Minas/MG. */
    operationCity?: string;
    operationUf?: string;
    storeLatitude?: number;
    storeLongitude?: number;
    storeMapsLink?: string;
    routeOrderingMode?: 'manual' | 'smart';
    /** L18: valor por km declarado pelo dono; 0 ou ausente = sem estimativa. */
    displacementCostPerKm?: number;
    /** LI02: previsão do tempo no Início; ligada por padrão. */
    weatherEnabled?: boolean;
    /** HF11: taxa inicial de pedido manual novo ('gratis', '' não informada, 'R:5,00'). Ausente = grátis. */
    manualDeliveryFeeDefault?: string;
    routeReminderEnabled?: boolean;
    routeReminderLeadMinutes?: 5|10|15|30|60;
    routeDurationReminderMinutes?: 15|30|60|90|120;
    /** Aviso visual na Caixa de Entrada; não altera janela de despacho. */
    sitePreparationLeadMinutes?: 15 | 30 | 60;
    autoCloseCompletedRoutes?: boolean;
    notificationPreferences?: NotificationPreferences;
    /** Plataforma entrega ou DFL entrega; ausencia preserva o padrao anterior. */
    marketplaceDeliveryModes?: { ifood: 'dfl' | 'platform'; food99: 'dfl' | 'platform'; keeta?: 'dfl' | 'platform' };
    /** Divergências com o Site que o gestor decidiu manter (chave → fato visto). */
    siteKnowledgeKept?: Record<string, string>;
    directCommercialChannelDefault?: 'store' | 'whatsapp';
    purchasePlanningTime?: string;
    stockReviewTime?: string;
    /** Categorias personalizadas do acerto, sincronizadas no documento da loja. */
    settlementAdjustmentCategories?: MotoboySettlementCategory[];
    // 🔥 NOVOS CAMPOS DE EXPEDIENTE AVANÇADO
    schedule?: Record<number, DaySchedule>;
    pauses?: StorePause[];
    holidaysOverrides?: Record<string, HolidayOverride>;
  };
  setHasHydrated: (value: boolean) => void;
  togglePrivacyMode: () => void;
  setRouteAlertsEnabled: (enabled: boolean) => void;
  setTheme: (theme: 'dark' | 'light' | 'system') => void;
  updateStoreSettings: (settings: Partial<AppState['storeSettings']>, rosterChange?:ShiftRosterChange) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  initData: () => Promise<void>;
  setSelectedDate: (date: Date) => void;
  goToPreviousDay: () => void;
  goToNextDay: () => void;
  getDeliveriesByRoute: (routeId: string) => (Delivery & { is_expanded?: boolean })[];
  getCustomerById: (customerId?: string) => Customer | undefined;
  addRoute: (route: Route, options?:{suggestedSequence?:boolean}) => Promise<void>;
  updateRoute: (routeId: string, data: Partial<Route>, expectedUpdatedAt?: string|null) => Promise<void>;
  /** Persistência transacional; nunca confirmar prontidão apenas no cache offline. */
  saveRouteDepartureTaskDraft: (routeId:string, expected:DepartureDraftVersion, receipts:DepartureTaskReceipts) => Promise<void>;
  setRouteDepartureReady: (routeId: string, ready: boolean, expectedSignature?:string) => Promise<void>;
  startRoute: (routeId: string, expectedSignature?:string) => Promise<void>;
  deleteRoute: (routeId: string) => Promise<void>;
  addDelivery: (delivery: Delivery) => Promise<void>;
  addDeliveries: (deliveries: Delivery[]) => Promise<void>;
  updateDelivery: (id: string, updatedData: Partial<Delivery>, linkedContactPatch?: {id:string;expected:Pick<Customer,'phone'|'phones'|'updated_at'>;next:Pick<Customer,'phone'|'phones'>}, expectedUpdatedAt?:string|null) => Promise<void>;
  /** Reatribuição transacional de parada física; apenas proprietário, sem baixa ou disparo de mensagem de saída. */
  moveRouteStop: (deliveryId: string, destinationId: string, memberIds: string[], selectedPatch?: Partial<Delivery>,expectedUpdatedAt?:string|null) => Promise<number>;
  allocateSiteDelivery: (deliveryId: string, target: ({routeId: string} | {newRoute: {name: string; motoboyId: string}}) & {operational?: {address_string?:string;phone?:string;observation?:string;payment_method?:Delivery['payment_method']}; expectedPlannedRouteId?: string;expectedUpdatedAt?:string|null}) => Promise<string>;
  /** Arquivamento operacional do Site; nao cancela comercialmente nem conclui entrega. */
  archiveSiteDelivery: (id: string, reason: string) => Promise<void>;
  reserveFutureSiteRoute: (deliveryId: string, routeId: string | null) => Promise<void>;
  deleteDelivery: (id: string) => Promise<void>;
  closeRoute: (routeId: string, options?: { effectiveEndTime?: string; autoClosedAt?: string }) => Promise<void>;
  reopenRoute: (routeId: string) => Promise<void>;
  reorderDelivery: (routeId: string, deliveryId: string, direction: 'up' | 'down') => Promise<void>;
  /** Trava toda a parada fisica em uma transacao; nenhuma confirmacao antes do servidor. */
  setStopPinned: (routeId: string, deliveryId: string, pinned: boolean) => Promise<void>;
  moveDeliveryToIndex: (routeId: string, deliveryId: string, targetIndex: number) => Promise<void>;
  setDeliveryOrder: (
    routeId: string,
    orderedPendingIds: string[],
    options?: {
      metadata?: {
        order_locked?: boolean;
        order_source?: 'manual' | 'smart';
        order_updated_at?: string;
        order_smart_route_id?: string;
      };
      manualMoveOverride?: boolean;
    },
  ) => Promise<void>;
  toggleDeliveryExpansion: (id: string, isExpanded: boolean) => void;
  addCustomer: (customer: Customer) => Promise<void>;
  updateCustomer: (id: string, updatedData: Partial<Customer>, expectedUpdatedAt?: string|null) => Promise<void>;
  registerReceivablePayment: (batchId: string, parts: { id: string; cents: number }[]) => Promise<void>;
  setReceivableDueDate: (deliveryId: string, date: string | null) => Promise<void>;
  /** Histórico de relacionamento por escopo (cliente/endereço/pedido); transacional e idempotente por id. */
  addCustomerRelationshipNote: (customerId: string, input: RelationshipNoteInput, noteId?: string) => Promise<void>;
  /** Marca/desmarca um item do checklist de preparo sem reescrever a lista inteira (arrayUnion/arrayRemove). */
  togglePreparationItem: (deliveryId: string, key: string, checked: boolean) => Promise<void>;
  acknowledgePreparationReview: (deliveryId:string,eventId:string,selected:readonly string[])=>Promise<void>;
  mergeCustomers: (sourceId: string, targetId: string) => Promise<{ deliveriesMoved: number }>;
  addMotoboy: (motoboy: Motoboy) => Promise<void>;
  updateMotoboy: (id: string, updatedData: Partial<Motoboy>, expectedUpdatedAt?: string|null) => Promise<void>;
  deleteMotoboy: (id: string) => Promise<void>;
  addFueling: (fueling: Fueling) => Promise<void>;
  updateFueling: (id: string, updatedData: Partial<Fueling>) => Promise<void>;
  deleteFueling: (id: string) => Promise<void>;
  addStockSupply: (supply: StockSupply) => Promise<void>;
  updateStockSupply: (id: string, updatedData: Partial<StockSupply>, expectedUpdatedAt?:string|null) => Promise<void>;
  deleteStockSupply: (id: string) => Promise<void>;
  reviseStockCollection:(id:string,input:{expectedUpdatedAt:string;amount:number;paymentState:'unknown'|'paid'|'pay_on_pickup';paymentAmount:number;reason:string;remove?:boolean})=>Promise<void>;
  addStockSupplier: (supplier: StockSupplier) => Promise<void>;
  updateStockSupplier: (id: string, data: Partial<StockSupplier>) => Promise<void>;
  seedStockCatalog: () => Promise<{ products: number; suppliers: number }>;
  addTeamMember: (member: TeamMember) => Promise<void>;
  updateTeamMember: (id: string, data: Partial<TeamMember>) => Promise<void>;
  addStockProduct: (product: StockProduct) => Promise<void>;
  updateStockProduct: (id: string, data: Partial<StockProduct>, expectedUpdatedAt?: string|null) => Promise<void>;
  cleanupDuplicateStockProducts: () => Promise<{ deleted: number; archived: number; groups: number }>;
  addStockMovement: (movement: Omit<StockMovement, 'balance_before' | 'balance_after' | 'created_at'> & { expected_balance?: number }) => Promise<void>;
  integrateStockSupply: (id: string,expectedUpdatedAt?:string|null) => Promise<void>;
  reverseStockSupply: (id: string) => Promise<void>;
  countStockProducts: (counts: StockCountInput[], responsible?: { id?: string; name?: string }) => Promise<void>;
  addOperationalExpense: (expense: OperationalExpense) => Promise<void>;
  addMotoboyAdjustment: (adjustment: MotoboyAdjustment) => Promise<void>;
  cancelMotoboyAdjustment: (id: string) => Promise<void>;
  closeMotoboySettlement: (expense: OperationalExpense, adjustmentIds: string[]) => Promise<void>;
  updateOperationalExpense: (id: string, data: Partial<OperationalExpense>, expectedUpdatedAt?: string|null) => Promise<void>;
  correctLinkedUberExpense: (id:string, input:{expectedUpdatedAt:string;amount:number;reason:string}) => Promise<void>;
  deleteOperationalExpense: (id: string) => Promise<void>;
  addIfoodPendingConfirmations: (items: IfoodPendingConfirmation[]) => Promise<void>;
  updateIfoodPendingConfirmation: (id: string, data: Partial<IfoodPendingConfirmation>) => Promise<void>;
  deleteIfoodPendingConfirmation: (id: string) => Promise<void>;
  findOrCreateCustomer: (
    name: string,
    details?: {
      address?: string;
      phone?: string;
      mapsLink?: string;
      confirmationCode?: string;
      observation?: string;
      origin?: OrderOrigin;
      preferredCustomerId?: string;
      /** Destino só deste pedido; nunca altera o cadastro do cliente escolhido. */
      temporaryCustomerId?: string;
    },
  ) => Promise<string>;
}

const sanitizeForFirebase = (value: any): any => {
  if (value === undefined) return undefined;
  if (value === null) return null;

  if (Array.isArray(value)) {
    return value
      .map((item) => sanitizeForFirebase(item))
      .filter((item) => item !== undefined);
  }

  if (typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);

    // Preserva Timestamp, FieldValue/deleteField e outras instâncias especiais
    // do Firebase em vez de desmontá-las como objetos comuns.
    if (proto !== Object.prototype && proto !== null) return value;

    const sanitized = Object.fromEntries(
      Object.entries(value)
        .filter(([key, item]) => key !== 'is_expanded' && item !== undefined)
        .map(([key, item]) => [key, sanitizeForFirebase(item)])
        .filter(([, item]) => item !== undefined),
    );

    return sanitized;
  }

  return value;
};

/** Edição parcial: campo enviado como `undefined` é um campo APAGADO pela pessoa.
 * Sem isto o Firestore ignora a chave, a tela mostra vazio e o valor antigo volta na próxima leitura. */
const patchForFirebase = (patch: object): any => ({
  ...sanitizeForFirebase(patch),
  ...Object.fromEntries(Object.entries(patch).filter(([, value]) => value === undefined).map(([key]) => [key, deleteField()])),
});

// Gerador do schedule padrão caso o usuário seja novo
const defaultSchedule = Object.fromEntries(
  [0, 1, 2, 3, 4, 5, 6].map(day => [
    day,
    { active: day !== 1, shifts: [{ start: '18:00', end: '23:59' }] }
  ])
);

/**
 * Compras usam atualização otimista no Zustand.
 *
 * Guardamos a Promise de persistência por compra para impedir uma corrida:
 * o usuário pode sair da tela imediatamente após salvar, mas uma eventual
 * integração/estorno sempre espera a gravação anterior chegar ao Firestore.
 */
const pendingStockSupplyWrites = new Map<string, Promise<void>>();

// Todas as gravações do documento store_settings seguem a ordem das alterações locais.
const queueStoreSettingsWrite = createSerializedWriteQueue();
// Serializa somente escritas do MESMO documento; evita sobrescrita fora de ordem.
const queueEntityWrite = createKeyedWriteQueue();

/**
 * V39 — orçamento de leituras Firestore.
 *
 * As três coleções historicamente mais pesadas deixam de ser baixadas por
 * inteiro em toda abertura. O estado persistido do Zustand vira o checkpoint:
 * buscamos somente documentos posteriores ao item local mais recente.
 *
 * O overlap curto protege contra diferenças de relógio/retries e o merge por
 * id mantém a versão da nuvem soberana quando o mesmo registro reaparece.
 *
 * Sem cache local válido, o comportamento continua sendo bootstrap completo,
 * portanto instalação nova / storage limpo não perde histórico.
 */
const incrementalCollection = <T>(
  collectionName: string,
  localItems: T[],
  timestampField: string,
  timestampOf: (item: T) => string | undefined | null,
  lastSyncMs: number,
) => {
  if (!localItems.length) {
    return collection(db, collectionName);
  }

  // R19: o ponto de partida nunca passa da última sincronização confirmada. Uma gravação
  // recente deste aparelho não pode esconder o que outro escreveu antes dela.
  const sinceMs = incrementalSince(trustedIncrementalCheckpoint(localItems, timestampOf, Date.now()), lastSyncMs);

  if (!sinceMs) {
    return collection(db, collectionName);
  }

  const since = new Date(sinceMs).toISOString();

  return query(
    collection(db, collectionName),
    where(timestampField, '>', since),
  );
};

const trackStockSupplyWrite = (
  id: string,
  operation: Promise<void>,
): Promise<void> => {
  const tracked = operation.finally(() => {
    if (pendingStockSupplyWrites.get(id) === tracked) {
      pendingStockSupplyWrites.delete(id);
    }
  });

  pendingStockSupplyWrites.set(id, tracked);
  return tracked;
};

const waitForStockSupplyWrite = async (id: string) => {
  const pending = pendingStockSupplyWrites.get(id);

  if (pending) {
    await pending;
  }
};

let initDataInFlight = false;

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      user: null,
      authLoaded: false,
      hasHydrated: false,
      routes: [],
      closingRouteIds: [],
      deliveries: [],
      customers: [],
      motoboys: [],
      fuelings: [],
      stockSupplies: [],
      stockSuppliers: [],
      teamMembers: [],
      stockProducts: [],
      stockMovements: [],
      ifoodPendingConfirmations: [],
      operationalExpenses: [],
      motoboyAdjustments: [],
      selectedDate: new Date(),
      isSyncing: false,
      syncError: false,
      syncSettled: false,
      syncCheckpoint: null,
      isPrivacyMode: false,
      routeAlertsEnabled: false,
      theme: 'system',
      storeSettings: {
        isOpen: false,
        openingTime: '18:00',
        closingTime: '23:59',
        activeDays: [1, 2, 3, 4, 5, 6, 0],
        alertsEnabled: false,
        storeAddress: 'Patos de Minas, MG',
        schedule: defaultSchedule,
        pauses: [],
        holidaysOverrides: {},
        routeOrderingMode: 'manual',
        routeReminderEnabled: true,
        routeReminderLeadMinutes: 15,
        routeDurationReminderMinutes: 60,
        autoCloseCompletedRoutes: true,
        notificationPreferences: DEFAULT_NOTIFICATION_PREFERENCES,
      },

      setHasHydrated: (value) => set({ hasHydrated: value }),
      togglePrivacyMode: () => set((state) => ({ isPrivacyMode: !state.isPrivacyMode })),
      setRouteAlertsEnabled: (enabled) => set({ routeAlertsEnabled: enabled }),
      setTheme: (theme) => set({ theme }),

      updateStoreSettings: async (settings,rosterChange) => {
        const uid = get().user?.uid;
        if (!uid) throw Error('Entre na conta antes de alterar a operação.');
        if(rosterChange&&!isSuperadminUid(uid))throw Error('Apenas o responsável autorizado pode confirmar a equipe.');
        const roster=rosterChange?{...normalizeShiftRoster(rosterChange),expectedRevision:rosterChange.expectedRevision}:undefined;
        const currentSettings = get().storeSettings;
        // O recibo do expediente pertence exclusivamente à transição confirmada.
        const {isOpen,settlementShift: _ignoredShift,settlementShiftHistory: _ignoredHistory,...patch} = settings;
        const ref = doc(db, 'store', 'store_settings');
        const hasTransition = typeof isOpen === 'boolean'||Boolean(roster);
        const newSettings = {...currentSettings,...patch};
        if (!hasTransition) set({storeSettings:newSettings});
        try {
          await queueStoreSettingsWrite(sanitizeForFirebase(patch), async snapshot => {
            if (!syncOwnerStillCurrent(uid,get().user?.uid)) throw Error('A conta mudou. Reabra a operação.');
            if (!hasTransition) {
              await setDoc(ref,snapshot,{merge:true});
              return;
            }
            const at = new Date().toISOString();
            const saved = await runTransaction(db, async tx => {
              const remote = await tx.get(ref);
              const previous = remote.data() as Partial<AppState['storeSettings']>|undefined;
              if(roster){
                const people=await Promise.all([...roster.motoboyIds.map(id=>doc(db,'motoboys',id)),...roster.teamMemberIds.map(id=>doc(db,'team_members',id))].map(person=>tx.get(person)));
                if(people.some(person=>!person.exists()||person.data()?.active!==true))throw Error('Um integrante não está mais ativo. Atualize a conferência.');
              }
              if (!syncOwnerStillCurrent(uid,get().user?.uid)) throw Error('A conta mudou. Reabra a operação.');
              const transition=transitionShift(previous||{},currentSettings,isOpen,at,dateKey(new Date(at)),roster);
              const confirmed = {...snapshot,...transition};
              tx.set(ref,sanitizeForFirebase(confirmed),{merge:true});
              return confirmed;
            });
            if (syncOwnerStillCurrent(uid,get().user?.uid)) set(state=>({storeSettings:{...state.storeSettings,...saved}}));
          });
        } catch (error) {
          if (!hasTransition && get().storeSettings === newSettings && syncOwnerStillCurrent(uid,get().user?.uid)) set({storeSettings:currentSettings});
          throw error;
        }
      },

      loginWithGoogle: async () => {
        try {
          if (Capacitor.isNativePlatform()) {
            /*
             * O DFL usa o Google apenas para obter o ID token e autenticar
             * no Firebase. Não precisamos de serverAuthCode/offline access.
             *
             * No CapacitorGoogleAuth 3.4.x o clientId passado aqui tem
             * prioridade sobre as demais fontes de configuração.
             */
            GoogleAuth.initialize({
              clientId: '773967662232-pjodqa7f4c4drrhl80439amdp27u31ha.apps.googleusercontent.com',
              scopes: ['profile', 'email'],
              grantOfflineAccess: false,
            });

            const googleUser = await GoogleAuth.signIn();
            const idToken = googleUser?.authentication?.idToken;

            if (!idToken) {
              throw new Error(
                'O Google retornou a conta, mas não retornou um ID token válido.',
              );
            }

            const credential = GoogleAuthProvider.credential(idToken);
            const result = await signInWithCredential(auth, credential);

            if (!result.user) {
              throw new Error('O Firebase não concluiu a autenticação do usuário.');
            }
          } else {
            await signInWithPopup(auth, googleProvider);
          }
        } catch (error: any) {
          toast.error('Erro no login', { description: error?.message || 'Erro desconhecido' });
        }
      },

      logout: async () => {
        try {
          await signOut(auth);
          set({ routes: [], deliveries: [], customers: [], motoboys: [], fuelings: [], stockSupplies: [], stockSuppliers: [], teamMembers: [], stockProducts: [], stockMovements: [], user: null, syncCheckpoint: null });
        } catch (error) { console.error('Erro no logout:', error); }
      },

      initData: async () => {
        // Sessão sem UID confirmado jamais deve iniciar leitura global de dados.
        if (!get().hasHydrated || !get().authLoaded || !get().user?.uid) return;

        // AuthGuard já inicializa uma única vez por montagem/login.
        // Chamadas explícitas posteriores são permitidas, mas nunca concorrentes.
        if (initDataInFlight || get().isSyncing) return;
        initDataInFlight = true;
        // Espaço de numeração deste aparelho: alocação única e transacional; falha/offline nunca bloqueia.
        void ensureDeviceSlot(db).catch(() => undefined);

        const syncStartedAt = new Date().toISOString();
        // A consulta assíncrona não pode reaplicar dados de uma conta anterior.
        const syncOwnerUid = get().user?.uid;
        const syncStartedMs = Date.now();
        noteOperationalSyncAttempt(syncOwnerUid, syncStartedMs);
        try {
        // Retire only the archived legacy projection before epoch1's first full native sync.
        // Never seed the new authority with potentially stale legacy financial records.
        if (financialEpochBuild && Capacitor.isNativePlatform() && isSuperadminUid(syncOwnerUid)) {
          const actor = auth.currentUser;
          const stillAuthorized = () => !!actor && auth.currentUser === actor && actor.uid === syncOwnerUid && get().user === actor;
          if (!actor || !stillAuthorized() || !compatibleFinancialClaims((await actor.getIdTokenResult()).claims) || !stillAuthorized()) {
            throw new Error('FINANCIAL_CACHE_SESSION_CHANGED');
          }
          await archiveNativeLegacyOperationalCache(stillAuthorized);
          if (!stillAuthorized()) throw new Error('FINANCIAL_CACHE_SESSION_CHANGED');
        }
        // Captura somente campos operacionais; gestos visuais não concorrem com Firestore.
        const deliveryBaseline = captureOperationalBaseline(get().deliveries, operationalDeliverySignature);
        const routeBaseline = captureOperationalBaseline(get().routes, operationalRouteSignature);
        const knownDeliveryIds = new Set(get().deliveries.map((item) => item.id));
        let siteOrderWatchReady = false;
        try {
          siteOrderWatchReady = localStorage.getItem('dfl-site-order-watch-ready') === '1';
        } catch {
          siteOrderWatchReady = false;
        }
        set({ isSyncing: true, syncError: false });
          const checkpoint = get().syncCheckpoint;
          const lastSyncMs = checkpoint && checkpoint.uid === syncOwnerUid ? Date.parse(checkpoint.at) || 0 : 0;
          const [openRoutesSnap, openDeliveriesSnap, routesSnap, deliveriesSnap, customersSnap, motoboysSnap, fuelingsSnap, stockSuppliesSnap, stockSuppliersSnap, teamMembersSnap, stockProductsSnap, stockMovementsSnap, pendingConfirmationsSnap, operationalExpensesSnap, motoboyAdjustmentsSnap, storeSnap] = await Promise.all([
            // O que está em andamento vem sempre do servidor, sem ponto de partida.
            getDocs(query(collection(db, 'routes'), where('status', '==', 'aberta'))),
            getDocs(query(collection(db, 'deliveries'), where('completed', '==', false))),
            getDocs(incrementalCollection('routes', get().routes, 'updated_at', (item) => item.updated_at || item.created_at, lastSyncMs)),
            getDocs(incrementalCollection(
              'deliveries',
              get().deliveries,
              'updated_at',
              (item) => item.updated_at || item.created_at || item.createdAt,
              lastSyncMs,
            )),
            getDocs(incrementalCollection(
              'customers',
              get().customers,
              'updated_at',
              (item) => item.updated_at,
              lastSyncMs,
            )),
            getDocs(incrementalCollection('motoboys', get().motoboys, 'updated_at', (item) => item.updated_at || item.createdAt, lastSyncMs)),
            getDocs(incrementalCollection(
              'fuelings',
              get().fuelings,
              'updated_at',
              (item) => item.updated_at || item.created_at || item.occurred_at,
              lastSyncMs,
            )),
            getDocs(incrementalCollection(
              'stock_supplies',
              get().stockSupplies,
              'updated_at',
              (item) => item.updated_at || item.created_at || item.occurred_at,
              lastSyncMs,
            )),
            getDocs(incrementalCollection('stock_suppliers', get().stockSuppliers, 'updated_at', (item) => item.updated_at || item.created_at, lastSyncMs)),
            getDocs(incrementalCollection('team_members', get().teamMembers, 'updated_at', (item) => item.updated_at || item.created_at, lastSyncMs)),
            getDocs(incrementalCollection('stock_products', get().stockProducts, 'updated_at', (item) => item.updated_at || item.created_at, lastSyncMs)),
            getDocs(incrementalCollection(
              'stock_movements',
              get().stockMovements,
              'created_at',
              (item) => item.created_at || item.occurred_at,
              lastSyncMs,
            )),
            getDocs(incrementalCollection('ifood_pending_confirmations', get().ifoodPendingConfirmations, 'updated_at', (item) => item.updated_at || item.created_at, lastSyncMs)),
            getDocs(incrementalCollection(
              'operational_expenses',
              get().operationalExpenses,
              'updated_at',
              (item) => item.updated_at || item.created_at || item.occurred_at,
              lastSyncMs,
            )),
            getDocs(incrementalCollection(
              'motoboy_adjustments',
              get().motoboyAdjustments,
              'updated_at',
              (item) => item.updated_at || item.created_at,
              lastSyncMs,
            )),
            getDoc(doc(db, 'store', 'store_settings'))
          ]);

          // Logout/troca de usuário enquanto as queries estavam em voo:
          // descartar a resposta antes de qualquer merge ou notificação.
          if (!syncOwnerStillCurrent(syncOwnerUid, get().user?.uid)) {
            set({ isSyncing: false });
            return;
          }

          // getDocs/getDoc podem retornar cache. Não tratar cache ou overlays
          // locais como snapshot confirmado, nem executar migrações sobre eles.
          assertRemoteSyncSnapshots([openRoutesSnap, openDeliveriesSnap, routesSnap, deliveriesSnap, customersSnap, motoboysSnap, fuelingsSnap, stockSuppliesSnap, stockSuppliersSnap, teamMembersSnap, stockProductsSnap, stockMovementsSnap, pendingConfirmationsSnap, operationalExpensesSnap, motoboyAdjustmentsSnap, storeSnap]);
          const syncCollections: Record<string, number> = {
            routes: routesSnap.size,
            deliveries: deliveriesSnap.size,
            customers: customersSnap.size,
            motoboys: motoboysSnap.size,
            fuelings: fuelingsSnap.size,
            stock_supplies: stockSuppliesSnap.size,
            stock_suppliers: stockSuppliersSnap.size,
            team_members: teamMembersSnap.size,
            stock_products: stockProductsSnap.size,
            stock_movements: stockMovementsSnap.size,
            ifood_pending_confirmations: pendingConfirmationsSnap.size,
            operational_expenses: operationalExpensesSnap.size,
            motoboy_adjustments: motoboyAdjustmentsSnap.size,
            store_settings: storeSnap.exists() ? 1 : 0,
          };

          let fbRoutes = unionById(routesSnap.docs.map(d => d.data() as Route), openRoutesSnap.docs.map(d => d.data() as Route));
          let fbDeliveries = unionById(deliveriesSnap.docs.map(d => d.data() as Delivery), openDeliveriesSnap.docs.map(d => d.data() as Delivery));
          // O que este aparelho ainda julga aberto e o servidor não devolveu é conferido um a um.
          const absentRoutes = new Set<string>(), absentDeliveries = new Set<string>();
          const verify = async <T extends { id: string }>(name: string, ids: string[], absent: Set<string>) => {
            const found: T[] = [];
            for (let i = 0; i < ids.length; i += 20) {
              await Promise.all(ids.slice(i, i + 20).map(async (id) => {
                const snap = await getDocFromServer(doc(db, name, id));
                if (snap.exists()) found.push(snap.data() as T); else absent.add(id);
              }));
            }
            return found;
          };
          const [checkedRoutes, checkedDeliveries] = await Promise.all([
            verify<Route>('routes', openIdsToVerify(get().routes.filter(r => !isSyntheticOperationalRoute(r)), fbRoutes, r => r.status === 'aberta'), absentRoutes),
            verify<Delivery>('deliveries', openIdsToVerify(get().deliveries, fbDeliveries, d => d.completed !== true), absentDeliveries),
          ]);
          fbRoutes = unionById(fbRoutes, checkedRoutes);
          fbDeliveries = unionById(fbDeliveries, checkedDeliveries);
          // Ausência só vale com a fila de gravações vazia: criação ainda não enviada é preservada.
          if ((absentRoutes.size || absentDeliveries.size) && !await Promise.race([
            waitForPendingWrites(db).then(() => true),
            new Promise<boolean>(done => setTimeout(() => done(false), 1500)),
          ])) { absentRoutes.clear(); absentDeliveries.clear(); }
          if (!syncOwnerStillCurrent(syncOwnerUid, get().user?.uid)) {
            set({ isSyncing: false });
            return;
          }
          const fbCustomers = customersSnap.docs.map(d => d.data() as Customer);
          const fbMotoboys = motoboysSnap.docs.map(d => d.data() as Motoboy);
          const fbFuelings = fuelingsSnap.docs.map(d => d.data() as Fueling);
          const fbStockSupplies = stockSuppliesSnap.docs.map(d => d.data() as StockSupply);
          const fbStockSuppliers = stockSuppliersSnap.docs.map(d => d.data() as StockSupplier);
          const fbTeamMembers = teamMembersSnap.docs.map(d => d.data() as TeamMember);
          const fbStockProducts = stockProductsSnap.docs.map(d => readStockProduct(d.data() as StockProduct));
          const fbStockMovements = stockMovementsSnap.docs.map(d => d.data() as StockMovement);
          const fbOperationalExpenses = operationalExpensesSnap.docs.map(d => d.data() as OperationalExpense);
          const fbMotoboyAdjustments = motoboyAdjustmentsSnap.docs.map(d => d.data() as MotoboyAdjustment);
          const fbPendingConfirmations = pendingConfirmationsSnap.docs.map(
            d => d.data() as IfoodPendingConfirmation,
          );

          const cloudStoreSettings = storeSnap.exists() ? storeSnap.data() : null;

          // R47: cloud authority and local UI state, with indexed reconciliation.
          // No Firestore reads or writes are added by this merge.
          // Cloud-first permanece a regra. Só edições feitas DURANTE esta
          // consulta vencem um snapshot remoto anterior; não criar writes extras.
          const mergedRoutes = dropConfirmedAbsent(preserveInFlightLocalEdits(mergeCloudFirstById(fbRoutes, get().routes), get().routes, routeBaseline, operationalRouteSignature), absentRoutes, routeBaseline, operationalRouteSignature);
          let mergedDeliveries = dropConfirmedAbsent(preserveInFlightLocalEdits(mergeDeliveriesPreservingExpansion(fbDeliveries, get().deliveries), get().deliveries, deliveryBaseline, operationalDeliverySignature), absentDeliveries, deliveryBaseline, operationalDeliverySignature);

          mergedDeliveries.sort((a, b) => {
             const orderA = a.order_index !== undefined ? a.order_index : new Date(a.updated_at || 0).getTime();
             const orderB = b.order_index !== undefined ? b.order_index : new Date(b.updated_at || 0).getTime();
             return orderA - orderB;
          });

          const mergedCustomers = mergeCloudFirstById(fbCustomers, get().customers).filter(activeCustomer);
          const mergedMotoboys = mergeCloudFirstById(fbMotoboys, get().motoboys);
          const mergedFuelings = mergeCloudFirstById(fbFuelings, get().fuelings);
          mergedFuelings.sort(
            (a, b) => fuelingDate(b).getTime() - fuelingDate(a).getTime(),
          );

          const mergedStockSupplies = mergeCloudFirstById(fbStockSupplies, get().stockSupplies);
          mergedStockSupplies.sort(
            (a, b) => new Date(b.occurred_at || b.created_at).getTime() - new Date(a.occurred_at || a.created_at).getTime(),
          );

          // Preserve the historical mergeById call sites while removing O(n²) scans.
          const mergeById = mergeCloudFirstById;
          const mergedTeamMembers = mergeById(fbTeamMembers, get().teamMembers).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
          const mergedStockSuppliers = mergeById(fbStockSuppliers, get().stockSuppliers).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
          const mergedStockProducts = mergeById(fbStockProducts, get().stockProducts).map(readStockProduct).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

          // Migração conservadora de categorias antigas.
          // Depois que existe uma categoria explícita válida, ela é soberana.
          const categoryMigrations = mergedStockProducts
            .map((product) => {
              const current = (product.category || '').trim();

              const normalize = (value: string) =>
                value
                  .normalize('NFD')
                  .replace(/[\u0300-\u036f]/g, '')
                  .trim()
                  .toLocaleLowerCase('pt-BR');

              const currentNorm = normalize(current);
              const nameNorm = normalize(product.name);

              let inferred: string | null = null;

              // Alias histórico.
              if (currentNorm === 'frios e laticinios') {
                inferred = 'Frios';
              }

              // Categoria genérica antiga: pode ser migrada uma vez.
              else if (/^ingredientes?$/.test(currentNorm)) {
                inferred = suggestStockCategory(product.name);
              }

              // Correções comprovadas de dados legados.
              else if (
                currentNorm === 'mercearia' &&
                /bacon(?:\s+fatiado)?/.test(nameNorm)
              ) {
                inferred = 'Frios';
              }

              else if (
                currentNorm === 'mercearia' &&
                /hamburg/.test(nameNorm)
              ) {
                inferred = 'Congelados';
              }

              else if (
                currentNorm === 'mercearia' &&
                /(file.*frango|peito.*frango)/.test(nameNorm)
              ) {
                inferred = 'Açougue';
              }

              else if (
                currentNorm === 'mercearia' &&
                /salsich/.test(nameNorm)
              ) {
                inferred = 'Frios';
              }

              return inferred && inferred !== current
                ? { product, inferred }
                : null;
            })
            .filter(
              (
                item,
              ): item is {
                product: StockProduct;
                inferred: string;
              } => Boolean(item),
            );

          if (categoryMigrations.length) {
            const migrationBatch = writeBatch(db);

            categoryMigrations.forEach(
              ({ product, inferred }) => {
                migrationBatch.update(
                  doc(db, 'stock_products', product.id),
                  {
                    category: inferred,
                    updated_at: new Date().toISOString(),
                  },
                );

                product.category = inferred;
              },
            );

            void migrationBatch.commit().catch((error) => {
              console.error(
                'Falha ao persistir categorias legadas do estoque:',
                error,
              );
            });
          }

          // V24.6: completa apenas apresentações canônicas ausentes.
          // Nunca apaga/reescreve opções personalizadas nem altera saldo/histórico.
          const normalizeCatalogKey = (value: string) =>
            value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g, ' ').trim();

          const canonicalById = new Map(INITIAL_STOCK_PRODUCTS.map((item) => [item.id, item]));
          const canonicalByName = new Map(INITIAL_STOCK_PRODUCTS.map((item) => [normalizeCatalogKey(item.name), item]));

          const presentationMigrations = mergedStockProducts
            .map((product) => {
              const canonical = canonicalById.get(product.id) || canonicalByName.get(normalizeCatalogKey(product.name));
              if (!canonical?.presentations?.length) return null;
              // V24.7: conversões são expressas na unidade-base do produto.
              // Nunca injete apresentação de um catálogo canônico com unidade diferente
              // em um cadastro legado (ex.: 0,4 kg não pode virar 0,4 g).
              if (canonical.unit !== product.unit) return null;
              const existing = [...(product.presentations || [])];
              let changed = false;
              for (const item of canonical.presentations) {
                const equivalent = existing.some((current) =>
                  current.id === item.id ||
                  (
                    current.purchase_unit === item.purchase_unit &&
                    Math.abs(Number(current.conversion_quantity) - Number(item.conversion_quantity)) < 1e-7
                  )
                );
                if (!equivalent) {
                  existing.push({ ...item });
                  changed = true;
                }
              }
              return changed ? { product, presentations: existing } : null;
            })
            .filter((item): item is { product: StockProduct; presentations: NonNullable<StockProduct['presentations']> } => Boolean(item));

          if (presentationMigrations.length) {
            const presentationBatch = writeBatch(db);
            const migratedAt = new Date().toISOString();
            presentationMigrations.forEach(({ product, presentations }) => {
              product.presentations = presentations;
              product.updated_at = migratedAt;
              presentationBatch.update(
                doc(db, 'stock_products', product.id),
                sanitizeForFirebase({ presentations, updated_at: migratedAt }),
              );
            });
            void presentationBatch.commit().catch((error) => {
              console.error('Falha ao padronizar apresentações comerciais do estoque:', error);
            });
          }

          const mergedStockMovements = mergeById(fbStockMovements, get().stockMovements).sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime());

          const mergedPendingConfirmations = mergeCloudFirstById(fbPendingConfirmations, get().ifoodPendingConfirmations);
          mergedPendingConfirmations.sort(
            (a, b) =>
              new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
          );

          const defaultSettings = get().storeSettings;

          // Tratamento para puxar dados novos e velhos sem quebrar
          const finalStoreSettings = cloudStoreSettings
            ? {
                ...defaultSettings,
                ...cloudStoreSettings,
                schedule: (cloudStoreSettings as any).schedule || defaultSettings.schedule,
                pauses: (cloudStoreSettings as any).pauses || defaultSettings.pauses,
                holidaysOverrides: (cloudStoreSettings as any).holidaysOverrides || defaultSettings.holidaysOverrides,
                notificationPreferences: {
                  ...DEFAULT_NOTIFICATION_PREFERENCES,
                  ...((cloudStoreSettings as any).notificationPreferences || {}),
                },
              }
            : defaultSettings;

          if (siteOrderWatchReady) {
            const newSiteOrders = fbDeliveries.filter((delivery) =>
              !knownDeliveryIds.has(delivery.id) &&
              delivery.source_system === 'dfl_site' &&
              (delivery.site_order_status || '').trim().toLocaleLowerCase('pt-BR') === 'pendente'
            );
            const alreadyUnread = new Set(readUnreadSiteOrderIds());
            markUnreadSiteOrders(newSiteOrders.map((delivery) => delivery.id));
            const customerById = new Map(mergedCustomers.map((item) => [item.id, item] as const));
            // Backlog continua no Inbox; somente eventos recentes e ainda não
            // observados pelo listener recebem alerta. O limite legado permanece.
            newSiteOrders.filter(delivery => !alreadyUnread.has(delivery.id) && shouldAlertSiteOrderNow(delivery, Date.now())).slice(0, 3).forEach((delivery) => {
              const customer = customerById.get(delivery.customer_id || '');
              void notifyNewSiteOrder(
                delivery.id,
                customer?.name,
                finalStoreSettings.notificationPreferences,
              );
            });
          }
          try {
            localStorage.setItem('dfl-site-order-watch-ready', '1');
          } catch {
            // Persistência indisponível: a sincronização continua normalmente.
          }

          set({
            routes: keepUnchanged(get().routes, mergedRoutes),
            deliveries: keepUnchanged(get().deliveries, mergedDeliveries),
            customers: keepUnchanged(get().customers, mergedCustomers),
            motoboys: keepUnchanged(get().motoboys, mergedMotoboys),
            fuelings: keepUnchanged(get().fuelings, mergedFuelings),
            stockSupplies: keepUnchanged(get().stockSupplies, mergedStockSupplies),
            stockSuppliers: keepUnchanged(get().stockSuppliers, mergedStockSuppliers),
            teamMembers: keepUnchanged(get().teamMembers, mergedTeamMembers),
            stockProducts: keepUnchanged(get().stockProducts, mergedStockProducts),
            stockMovements: keepUnchanged(get().stockMovements, mergedStockMovements),
            ifoodPendingConfirmations: keepUnchanged(get().ifoodPendingConfirmations, mergedPendingConfirmations),
            operationalExpenses: keepUnchanged(get().operationalExpenses, mergeById(fbOperationalExpenses, get().operationalExpenses)
              .sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime())),
            motoboyAdjustments: keepUnchanged(get().motoboyAdjustments, mergeById(fbMotoboyAdjustments, get().motoboyAdjustments)
              .sort((a, b) => b.created_at.localeCompare(a.created_at))),
            storeSettings: keepSameContent(get().storeSettings, finalStoreSettings as any),
            isSyncing: false,
            syncError: false,
            syncCheckpoint: syncOwnerUid ? { uid: syncOwnerUid, at: syncStartedAt } : null,
            syncSettled: true
          });
          recordSyncDiagnostic({
            startedAt: syncStartedAt,
            finishedAt: new Date().toISOString(),
            durationMs: Date.now() - syncStartedMs,
            status: 'success',
            totalDocuments: Object.values(syncCollections).reduce(
              (sum, count) => sum + count,
              0,
            ),
            collections: syncCollections,
          },syncOwnerUid??null);
        } catch (error) {
          // Resultado atrasado de outra conta não contamina a sessão atual.
          if (!syncOwnerStillCurrent(syncOwnerUid, get().user?.uid)) {
            set({ isSyncing: false });
            return;
          }
          // Record the original failure before a second persist attempt can throw.
          const diagnosticMessage = error instanceof Error ? error.name + ': ' + error.message : 'Falha desconhecida';
          console.error('Erro ao sincronizar:', error);
          // Uma falha isolada aparece no cabeçalho; só a repetida vira notificação.
          const repeatedFailure = latestSyncDiagnostic(syncOwnerUid ?? null)?.status === 'error';
          recordSyncDiagnostic({
            startedAt: syncStartedAt,
            finishedAt: new Date().toISOString(),
            durationMs: Date.now() - syncStartedMs,
            status: 'error',
            totalDocuments: 0,
            collections: {},
            message: diagnosticMessage,
          },syncOwnerUid??null);
          try { set({ isSyncing: false, syncError: true, syncSettled: true }); }
          catch { console.error('Falha ao persistir o estado de sincronização.'); }
          if (repeatedFailure) void notifySyncFailure(
            get().storeSettings.notificationPreferences,
          );
        } finally {
          initDataInFlight = false;
        }
      },

      setSelectedDate: (date) => set({ selectedDate: new Date(date) }),

      goToPreviousDay: () => set((state) => {
        const prev = new Date(state.selectedDate);
        prev.setDate(prev.getDate() - 1);
        return { selectedDate: prev };
      }),

      goToNextDay: () => set((state) => {
        const next = new Date(state.selectedDate);
        next.setDate(next.getDate() + 1);
        return { selectedDate: next };
      }),

      getDeliveriesByRoute: (routeId) => {
        const state = get();
        if (routeId === 'rota-site-aguardando-confirmacao' || routeId === 'rota-aguardando-vinculo' || routeId === 'rota-resgate-recuperada') {
          const selectedDateKey = dateKey(state.selectedDate);
          const validRouteIds = new Set(state.routes.map((route) => route.id));
          return state.deliveries.filter((delivery) => {
            if (!isDeliveryFulfillment(delivery)) return false;
            if (delivery.operational_dismissed_at) return false;
            const value = deliveryDate(delivery);
            const isSelectedDate = Boolean(value) && dateKey(value) === selectedDateKey;
            if (!isSelectedDate) return false;
            if (routeId === 'rota-site-aguardando-confirmacao') return !delivery.route_id && isSiteOrderAwaitingHomeReview(delivery);
            if (routeId === 'rota-aguardando-vinculo') return !delivery.route_id && !isSiteOrderAwaitingHomeReview(delivery);
            return Boolean(delivery.route_id) && !validRouteIds.has(delivery.route_id);
          });
        }
        return deliveriesForRouteIndexed(state.deliveries, routeId);
      },

      getCustomerById: (customerId) => findByIdIndexed(get().customers, customerId),

      addRoute: async (route,options) => {
        const r227RouteStartedAt = Date.now();
        const now = new Date().toISOString();
        const actorUid=get().user?.uid;
        if(!actorUid)throw Error('Entre na conta antes de criar a rota.');
        const observedShift=shiftForNewRecord(get().storeSettings,route.created_at||now,new Date(now));
        const routeShift=observedShift&&(!route.operational_date||route.operational_date===observedShift.date)?observedShift:undefined;
        const routeWithTimestamp: Route = {
          ...route,
          created_at: route.created_at || now,
          operational_date: route.operational_date || routeShift?.date || dateKey(route.created_at || now),
          updated_at: now,
        };
        const operationKey = routeOperationKey(routeWithTimestamp);
        if (routeCreateLocks.has(operationKey)) {
          throw new Error('Esta rota já está sendo criada. Aguarde um instante.');
        }
        // Bloqueia apenas colisão real de ID; rotas distintas podem coexistir, inclusive com o mesmo motoboy.
        const equivalent = get().routes.find((current) => current.id === routeWithTimestamp.id);
        if (equivalent) throw new Error('ROUTE_ID_COLLISION');
        routeCreateLocks.add(operationKey);
        const automatic=options?.suggestedSequence===true;
        // Do not display a suggested route as created before its sequence is confirmed remotely.
        let optimisticAdded=false;
        try {
          if(!automatic){set((state) => ({ routes: [routeWithTimestamp, ...state.routes] }));optimisticAdded=true;}
          const safeData = sanitizeForFirebase(routeWithTimestamp);
          const driverId=routeWithTimestamp.motoboy_id||'';
          const day=routeWithTimestamp.operational_date!;
          const recognized=(parseRouteSequence(routeWithTimestamp.name)?.value||0)>0;
          if(automatic&&(!recognized||!driverId||isSyntheticOperationalRoute(routeWithTimestamp)))throw Error('Sequência automática exige rota e motoboy reais.');
          const claimRef=recognized&&driverId&&!isSyntheticOperationalRoute(routeWithTimestamp)?doc(db,'route_sequence_claims',routeSequenceClaimKey(driverId,day)):null;
          // Existing canonical routes from this driver/day, plus locally loaded legacy rows.
          // No full history scan or new listener.
          const remoteRoutes=automatic?await getDocsFromServer(query(collection(db,'routes'),where('motoboy_id','==',driverId),where('operational_date','==',day),firestoreLimit(501))):null;
          if(remoteRoutes&&remoteRoutes.size>500)throw Error('Muitas rotas neste expediente. Confira a sequência manualmente.');
          const remoteNames=(remoteRoutes?.docs||[]).map(s=>({...s.data(),id:s.id}) as Route).filter(r=>!isSyntheticOperationalRoute(r)).map(r=>r.name);
          const knownNames=automatic?[...remoteNames,...get().routes.filter(r=>r.id!==routeWithTimestamp.id&&r.motoboy_id===driverId&&!isSyntheticOperationalRoute(r)&&routeOperationalDateKey(r)===day).map(r=>r.name)]:[];
          await runTransaction(db,async tx=>{
            const ref=doc(db,'routes',route.id);
            const existing=await tx.get(ref);
            if(existing.exists())throw Error('ROUTE_ID_COLLISION');
            if(routeShift){
              const settings=await tx.get(doc(db,'store','store_settings'));
              assertSameOpenShift(routeShift,settings.data()||{},new Date(now));
            }
            const previousClaim=claimRef?await tx.get(claimRef):null;
            const previousNames=claimRef?routeSequenceClaimNames(previousClaim?.exists()?previousClaim.data():undefined,driverId,day):[];
            const nextNames=claimRef?reserveRouteSequence({requested:routeWithTimestamp.name,automatic,knownNames,reserved:previousNames}):[];
            if(!syncOwnerStillCurrent(actorUid,get().user?.uid))throw Error('A conta mudou. Reabra a operação.');
            if(claimRef&&nextNames.length!==previousNames.length)tx.set(claimRef,{driverId,day,names:nextNames,updated_at:now});
            tx.set(ref,safeData);
          });
          if(automatic&&syncOwnerStillCurrent(actorUid,get().user?.uid)){
            try{set(state=>({routes:state.routes.some(r=>r.id===routeWithTimestamp.id)?state.routes:[routeWithTimestamp,...state.routes]}));}
            catch{toast.warning('Rota confirmada; a lista local precisa ser sincronizada.');}
          }
          recordActionLatency('route_create', Date.now() - r227RouteStartedAt, 'confirmed');
        } catch (error) {
          recordActionLatency('route_create', Date.now() - r227RouteStartedAt, 'failed');
          if(optimisticAdded&&syncOwnerStillCurrent(actorUid,get().user?.uid))set((state) => ({ routes: rollbackAddedEntity(state.routes, routeWithTimestamp) }));
          console.error(error);
          throw error;
        } finally {
          routeCreateLocks.delete(operationKey);
        }
      },

      updateRoute: async (routeId, data, expectedUpdatedAt) => {
        const previousRoute = get().routes.find((route) => route.id === routeId);
        if (!previousRoute) throw new Error('Rota não encontrada.');
        assertEntityRevision(previousRoute, expectedUpdatedAt);
        const now = nextEntityRevision(expectedUpdatedAt);
        const nextData: Partial<Route> = { ...data, updated_at: now };
        const optimisticRoute: Route = { ...previousRoute, ...nextData };
        set((state) => ({ routes: state.routes.map((route) => route.id === routeId ? optimisticRoute : route) }));
        try {
          await queueEntityWrite('routes', routeId, () => expectedUpdatedAt===undefined ? updateDoc(doc(db, 'routes', routeId), sanitizeForFirebase(nextData)) : guardedEntityUpdate(db,'routes',routeId,sanitizeForFirebase(nextData),expectedUpdatedAt));
        } catch (error) {
          set((state) => ({ routes: rollbackUpdatedEntity(state.routes, previousRoute, optimisticRoute) }));
          console.error('Erro ao atualizar rota:', error);
          throw error;
        }
      },

      saveRouteDepartureTaskDraft: async(routeId,expected,receipts)=>{
        const current=get().routes.find(r=>r.id===routeId);
        if(!current||isSyntheticOperationalRoute(routeId))throw Error('Rota operacional inexistente.');
        const actorUid=get().user?.uid;
        if(!actorUid)throw Error('Faça login antes de salvar a conferência.');
        // Authoritative receipt CAS: no optimistic persisted state, no implicit ready/start.
        const ref=doc(db,'routes',routeId);
        const patch=await queueEntityWrite('routes',routeId,async()=>{
          if(!syncOwnerStillCurrent(actorUid,get().user?.uid))throw Error('A conta mudou. Reabra a rota.');
          assertDepartureDraftVersion(current,expected);
          const memberRefs=(await getDocsFromServer(query(collection(db,'deliveries'),where('route_id','==',routeId)))).docs.map(s=>s.ref);
          if(memberRefs.length>250)throw Error('Rota extensa. Revise os pedidos antes de conferir.');
          return runTransaction(db,async tx=>{
            const [snapshot,...memberSnapshots]=await Promise.all([tx.get(ref),...memberRefs.map(member=>tx.get(member))]);
            if(!snapshot.exists())throw new RouteDepartureConflict();
            const remote={...snapshot.data(),id:snapshot.id} as Route;
            const remoteItems=memberSnapshots.filter(s=>s.exists()).map(s=>({...s.data(),id:s.id} as Delivery));
            const fields=partialDeparturePatch(remote,remoteItems,expected,receipts,nextEntityRevision(remote.updated_at??null));
            if(!syncOwnerStillCurrent(actorUid,get().user?.uid))throw Error('A conta mudou. Reabra a rota.');
            tx.update(ref,sanitizeForFirebase(fields));
            return {...remote,...fields};
          });
        }).catch(error=>recoverRouteDepartureConflict({error,refresh:()=>get().initData(),stillCurrent:()=>syncOwnerStillCurrent(actorUid,get().user?.uid),syncing:()=>get().isSyncing,syncFailed:()=>get().syncError}));
        if(!syncOwnerStillCurrent(actorUid,get().user?.uid))throw Error('A conta mudou após a conferência. Consulte a rota na conta original.');
        set(state=>({routes:state.routes.map(r=>r.id===routeId&&
          (r.updated_at??null)===expected.updated_at&&(r.departure_ready_revision??0)===expected.ready_revision?patch:r)}));
        const projected=get().routes.find(r=>r.id===routeId);
        if(!projected||projected.departure_ready_revision!==patch.departure_ready_revision||
          !sameData(projected.departure_task_receipts,patch.departure_task_receipts))
          throw Error('Conferência gravada, mas a rota recebeu outra atualização. Confira o estado atual antes de repetir.');
      },

      setRouteDepartureReady: async (routeId, ready, expectedSignature) => {
        const current = get().routes.find(r => r.id === routeId);
        if (!current || isSyntheticOperationalRoute(routeId)) throw new Error('Rota operacional inexistente.');
        if (current.status !== 'aberta' || routeStartedAt(current)) {
          throw new Error('Só uma rota em montagem pode ser marcada como pronta para sair.');
        }
        const actorUid=get().user?.uid;
        if (!actorUid) throw new Error('Faça login antes de confirmar a rota.');
        const items = get().deliveries.filter(d => d.route_id === routeId && !isCancelledSiteDelivery(d));
        const active = routeDepartureActiveDeliveries(current, items);
        if (ready && active.some(isSitePixAwaitingAdvance)) throw new Error(SITE_PIX_HOLD_MESSAGE);
        if (ready && (!active.length || active.some(d => isSiteOrderAwaitingConfirmation(d) || isFutureScheduledDelivery(d)))) {
          throw new Error('A rota precisa ter entregas liberadas e confirmadas para sair.');
        }
        if(ready&&pendingPreparationReviews(active).length)throw Error('Confira as revisões de preparo antes de liberar a rota.');
        const signature = ready ? routeDepartureSignature(current, items) : null;
        if (ready && (!signature||expectedSignature!==signature)) throw new Error('A conferência não corresponde aos pedidos atuais. Confira novamente.');
        const expectedUpdate = current.updated_at || null;
        const now = new Date().toISOString();
        const ref = doc(db, 'routes', routeId);
        // Firestore executa esta transação contra o servidor. Sem conexão,
        // NÃO aparece confirmação fictícia, evitando divergência PWA x APK.
        let confirmedMemberRevisions:Delivery[]=[];
        const patch = await queueEntityWrite('routes', routeId, async () => {
          if(!syncOwnerStillCurrent(actorUid,get().user?.uid))throw Error('A conta mudou. Reabra a rota.');
          const memberRefs=ready?(await getDocsFromServer(query(collection(db,'deliveries'),where('route_id','==',routeId)))).docs.map(s=>s.ref):[];
          if(memberRefs.length>250)throw Error('Rota extensa. Revise os pedidos antes de conferir.');
          return runTransaction(db, async tx => {
          const [snapshot,...remoteRows] = await Promise.all([tx.get(ref),...memberRefs.map(r=>tx.get(r))]);
          if (!snapshot.exists()) throw new Error('Rota removida no servidor. Atualize a tela.');
          const remote = {...snapshot.data(),id:snapshot.id} as Route;
          let confirmedSignature=signature;
          let confirmedTaskReceipts:Route["departure_task_receipts"]=null;
          if(ready){
            const remoteItems=remoteRows.filter(s=>s.exists()).map(s=>({...s.data(),id:s.id} as Delivery));
            confirmedSignature=reconcileDepartureSignature(remote,items,remoteItems,signature,isDeliveryRevisionOnlyAdvance,reason=>{throw new RouteDepartureConflict(reason);});
            if(!confirmedSignature)throw new RouteDepartureConflict('manifest');
            if(routeDepartureActiveDeliveries(remote,remoteItems).some(d=>isSiteOrderAwaitingConfirmation(d)||isSitePixAwaitingAdvance(d)||isFutureScheduledDelivery(d)))throw new RouteDepartureConflict('blocked');
            confirmedTaskReceipts=departureTaskFingerprints(remote,remoteItems);
            confirmedMemberRevisions=confirmedSignature===signature?[]:remoteItems.filter(row=>{const before=items.find(d=>d.id===row.id);return before&&(departureRevisionOnly(before,row,isDeliveryRevisionOnlyAdvance));});
          }
          if (remote.status !== 'aberta' || routeStartedAt(remote)) {
            throw new RouteDepartureConflict('route_state');
          }
          if ((remote.updated_at || null) !== expectedUpdate) {
            // Revocation remains strict; unchanged confirmation may reconcile.
            if (!ready || !departureRouteRevisionOnly(current,remote,isRevisionOnlyAdvance)) throw new RouteDepartureConflict('route_revision');
          }
          const revision = nextEntityRevision(remote.updated_at ?? null);
          const fields: Partial<Route> = {
            departure_ready_at: ready ? now : null,
            departure_ready_by_uid: ready ? actorUid : null,
            departure_ready_signature: ready ? confirmedSignature : null,
            departure_task_receipts: confirmedTaskReceipts,
            departure_ready_count: ready ? active.length : 0,
            departure_ready_revision: (remote.departure_ready_revision || 0) + 1,
            departure_ready_revoked_at: ready ? null : revision,
            departure_ready_last_confirmed_at: ready ? now : remote.departure_ready_at || remote.departure_ready_last_confirmed_at || null,
            updated_at: revision,
          };
          if(!syncOwnerStillCurrent(actorUid,get().user?.uid))throw Error('A conta mudou. Reabra a rota.');
          tx.update(ref, sanitizeForFirebase(fields));
          return {...remote,...fields};
          });
        }).catch(error=>recoverRouteDepartureConflict({error,refresh:()=>get().initData(),stillCurrent:()=>syncOwnerStillCurrent(actorUid,get().user?.uid),syncing:()=>get().isSyncing,syncFailed:()=>get().syncError}));
        if(!syncOwnerStillCurrent(actorUid,get().user?.uid))throw Error('A conta mudou após a conferência. Consulte a rota na conta original.');
        const observedById=new Map(items.map(row=>[row.id,row] as const));
        const confirmedById=new Map(confirmedMemberRevisions.map(row=>[row.id,row] as const));
        set(state => ({
          routes: state.routes.map(r => r.id === routeId && (r.updated_at||null)===expectedUpdate ? patch : r),
          deliveries:confirmedById.size?state.deliveries.map(row=>row===observedById.get(row.id)&&confirmedById.has(row.id)?{...confirmedById.get(row.id)!,is_expanded:row.is_expanded}:row):state.deliveries
        }));
        const projected=get().routes.find(r=>r.id===routeId);
        if(!projected||projected.departure_ready_revision!==patch.departure_ready_revision||
          projected.departure_ready_signature!==patch.departure_ready_signature||
          projected.departure_ready_at!==patch.departure_ready_at)
          throw Error('Conferência gravada, mas a rota recebeu outra atualização. Confira o estado atual antes de repetir.');
      },

      startRoute: async (routeId, expectedSignature) => {
        const previousRoutes = get().routes;
        const current = previousRoutes.find((route) => route.id === routeId);
        if (!current) throw new Error('Rota não encontrada.');
        if (isSyntheticOperationalRoute(routeId)) {
          throw new Error('Este agrupador operacional não é uma rota real. Vincule os pedidos a uma rota antes de iniciar.');
        }
        if (current.status === 'fechada') throw new Error('Reabra a rota antes de iniciá-la.');
        const routeDeliveries = routeStartedAt(current)
          ? get().deliveries.filter(delivery=>delivery.route_id===routeId&&!isCancelledSiteDelivery(delivery))
          : routeDepartureActiveDeliveries(current,get().deliveries);
        if (routeDeliveries.length === 0) throw new Error('Adicione pelo menos uma entrega antes de iniciar a rota.');
        if (routeDeliveries.some(isSiteOrderAwaitingConfirmation)) throw new Error('Há pedido do Site aguardando confirmação da loja. Confirme no Admin antes de iniciar a rota.');
        if (!routeStartedAt(current) && routeDeliveries.some(isSitePixAwaitingAdvance)) throw new Error(SITE_PIX_HOLD_MESSAGE);
        if (routeDeliveries.some((delivery) => isFutureScheduledDelivery(delivery))) {
          throw new Error('Há pedido agendado nesta rota que ainda não foi liberado para operação.');
        }
        // A saída exige a conferência da assinatura atual; recuperação de rota já iniciada é separada.
        if (!routeStartedAt(current) && !expectedSignature && current.departure_ready_at &&
            !isRouteDepartureReady(current, routeDeliveries)) {
          throw new Error('A rota mudou após a conferência. Confira os itens atuais antes de iniciar.');
        }
        if (routeStartedAt(current)) {
          if(expectedSignature)throw Error('Esta rota já saiu. Confira o status atualizado.');
          const result = await kickSiteRoute(routeId, {
            reason: 'manual_recovery',
            maxAttempts: 3,
          });

          console.info(
            '[route-kick:recovery] fast lane concluída',
            result,
          );

          return;
        }

        if(pendingPreparationReviews(routeDepartureActiveDeliveries(current,routeDeliveries)).length)throw Error('Confira as revisões de preparo antes de iniciar a rota.');
        const signature=routeDepartureSignature(current,routeDeliveries);
        if(!signature||signature!==expectedSignature)throw Error('Confira os itens da rota antes de iniciar.');
        // F07: autoridade de gravação exige localização confirmada em todo destino ativo antes da saída.
        const activeForGate = routeDepartureActiveDeliveries(current, routeDeliveries);
        const unresolvedStops = activeForGate.filter((d) => {
          const customer = d.customer_id ? get().customers.find((c) => c.id === d.customer_id) : undefined;
          return destinationNeedsCheck(resolveDestination(d, customer).state);
        });
        if (unresolvedStops.length > 0) {
          throw new Error(`Confirme a localização de ${unresolvedStops.length} ${unresolvedStops.length === 1 ? 'destino' : 'destinos'} antes de iniciar a rota.`);
        }
        const actor = get().user;
        if(!actor?.uid)throw Error('Faça login antes de iniciar a rota.');
        const startedByName = actor?.displayName?.trim() || actor?.email?.split('@')[0] || 'Usuário logado';
        const audit = {
          started_by_uid: actor?.uid || undefined,
          started_by_name: startedByName,
          started_by_email: actor?.email || undefined,
        };
        const departureAttempt=newCriticalAttemptId();
        const departureReceipt=beginOperationalWrite('route_departure',actor.uid);
        let departureConfirmed=false;
        try {
          const saved=await queueEntityWrite('routes',routeId,async()=>{
            if(!syncOwnerStillCurrent(actor.uid,get().user?.uid))throw Error('A conta mudou. Reabra a rota.');
            const ref=doc(db,'routes',routeId);
            const memberRefs=(await getDocsFromServer(query(collection(db,'deliveries'),where('route_id','==',routeId)))).docs.map(s=>s.ref);
            if(memberRefs.length>250)throw Error('Rota extensa. Revise os pedidos antes de iniciar.');
            let committedDepartureSignature=signature;
            return confirmCriticalWrite<Route>({
              stillCurrent:()=>syncOwnerStillCurrent(actor.uid,get().user?.uid),
              persist:()=>runTransaction(db,async tx=>{
              const [routeSnap,...rows]=await Promise.all([tx.get(ref),...memberRefs.map(r=>tx.get(r))]);
              if(!routeSnap.exists())throw Error('Rota não encontrada no servidor.');
              const remote={...routeSnap.data(),id:routeSnap.id} as Route;
              if(remote.status!=='aberta'||routeStartedAt(remote))throw new RouteDepartureConflict('route_state');
              try{assertEntityRevision(remote,current.updated_at??null);}catch{
                // Membership revisions and other material changes still conflict.
                if(!departureRouteRevisionOnly(current,remote,isRevisionOnlyAdvance))throw new RouteDepartureConflict('route_revision');
              }
              const remoteItems=rows.filter(s=>s.exists()).map(s=>({...s.data(),id:s.id} as Delivery));
              const confirmedSignature=reconcileDepartureSignature(remote,routeDeliveries,remoteItems,signature,isDeliveryRevisionOnlyAdvance,reason=>{throw new RouteDepartureConflict(reason);});
              if(!confirmedSignature)throw new RouteDepartureConflict('manifest');
              if(routeDepartureActiveDeliveries(remote,remoteItems).some(d=>isSiteOrderAwaitingConfirmation(d)||isSitePixAwaitingAdvance(d)||isFutureScheduledDelivery(d)))throw new RouteDepartureConflict('blocked');
              committedDepartureSignature=confirmedSignature;
              if(!syncOwnerStillCurrent(actor.uid,get().user?.uid))throw Error('A conta mudou. Reabra a rota.');
              const now=new Date().toISOString();
              const fields={started_at:now,departure_time:now,departure_operation_id:departureAttempt,updated_at:nextEntityRevision(remote.updated_at??null),...audit,
                departure_ready_at:now,departure_ready_by_uid:actor.uid,departure_ready_signature:confirmedSignature,departure_ready_count:routeDepartureActiveDeliveries(remote,remoteItems).length,departure_task_receipts:departureTaskFingerprints(remote,remoteItems),
                departure_ready_revision:(remote.departure_ready_revision||0)+1,departure_ready_revoked_at:null,departure_ready_last_confirmed_at:now};
              tx.update(ref,sanitizeForFirebase(fields));
              return {...remote,...fields};
              }),
              readVerified:async()=>{
                const snap=await getDocFromServer(ref);
                if(!snap.exists())return null;
                const remote={...snap.data(),id:snap.id} as Route;
                return confirmsDeparture(remote,{id:routeId,attempt:departureAttempt,uid:actor.uid,signature:committedDepartureSignature})?remote:null;
              },
            });
          });
          departureConfirmed=true;
          finishOperationalWrite(actor.uid,departureReceipt,'confirmed');
          if(!syncOwnerStillCurrent(actor.uid,get().user?.uid))throw Error('A conta mudou após a confirmação. Consulte a rota na conta original.');
          const projectAck=(ack:Route,verifiedRead=false)=>set(state=>({routes:state.routes.map(r=>r.id===routeId?(departureAckProjection(r,ack,verifiedRead?current:undefined,isRevisionOnlyAdvance)??r):r)}));
          projectAck(saved);
          const hasAck=()=>{const r=get().routes.find(row=>row.id===routeId);return Boolean(r&&r.departure_operation_id===departureAttempt&&r.started_at===saved.started_at&&r.departure_time===saved.departure_time&&r.started_by_uid===saved.started_by_uid&&r.departure_ready_signature===saved.departure_ready_signature);};
          if(!hasAck()){
            // A newer local document cannot erase or overwrite an ACK. Read
            // the authoritative document once, never repeat this departure.
            const snap=await getDocFromServer(doc(db,'routes',routeId)).catch(()=>null);
            if(!syncOwnerStillCurrent(actor.uid,get().user?.uid))throw Error('A conta mudou após a confirmação. Consulte a rota na conta original.');
            if(snap?.exists()&&!snap.metadata.hasPendingWrites){
              const latest={...snap.data(),id:snap.id} as Route;
              if(latest.departure_operation_id===departureAttempt&&latest.started_at===saved.started_at&&latest.departure_time===saved.departure_time)projectAck(latest,true);
            }
          }
          // The transaction ACK is authoritative for the departure and its
          // once-only side effects, even if local convergence needs refresh.
          if(saved.status!=='aberta'){
            if(!hasAck())throw Error('Saída confirmada no servidor; atualização local pendente. Sincronize a rota, sem repetir a saída.');
            return;
          }

          void kickSiteRoute(routeId, {
              reason: 'route_started',
              maxAttempts: 3,
            })
            .then((result) => {
            console.info(
              '[route-kick] fast lane concluída',
              result,
            );
            })
            .catch((kickError) => {
            if(!syncOwnerStillCurrent(actor.uid,get().user?.uid))return;
            console.warn(
              '[route-kick] falhou; fallback periódico preservado',
              kickError,
            );
            toast.warning('Rota iniciada; Site aguardando sincronização.', {
              description:
                'A saída foi salva. Se o aviso não aparecer no Site, use Reprocessar integração do Site nas ferramentas da rota.',
              duration: 5000,
            });
            });

          const stops = groupDeliveriesByStop(routeDeliveries).length;
          void notifyRouteStarted(routeId, current.name || 'Rota', current.motoboy_name || '', startedByName, stops, routeDeliveries.length, get().storeSettings.notificationPreferences);
          void scheduleRouteDurationReminder(saved, get().storeSettings.notificationPreferences,get().storeSettings);
          if(!hasAck())throw Error('Saída confirmada no servidor; atualização local pendente. Sincronize a rota, sem repetir a saída.');
        } catch (error) {
          // No optimistic departure to roll back: the real start is only projected after ACK.
          if(!departureConfirmed)finishOperationalWrite(actor.uid,departureReceipt,error instanceof CriticalWriteUnverified?'unverified':'failed');
          console.error(error);
          await recoverRouteDepartureConflict({error,refresh:()=>get().initData(),stillCurrent:()=>syncOwnerStillCurrent(actor.uid,get().user?.uid),syncing:()=>get().isSyncing,syncFailed:()=>get().syncError});
        }
      },

      deleteRoute: async (routeId) => {
        const routeToDelete = get().routes.find((route) => route.id === routeId);
        if (!routeToDelete) throw new Error('Rota não encontrada.');
        if (routeToDelete.status === 'fechada' || routeStartedAt(routeToDelete)) {
          throw new Error(
            'Rotas iniciadas ou finalizadas fazem parte do histórico e não podem ser excluídas.',
          );
        }
        if (get().deliveries.some((delivery) => delivery.route_id === routeId)) {
          throw new Error('Não é possível excluir uma rota que possui entregas.');
        }
        const previousIndex = get().routes.findIndex((route) => route.id === routeId);
        set((state) => ({ routes: state.routes.filter((r) => r.id !== routeId) }));
        try {
          await queueEntityWrite('routes', routeId, () => deleteDoc(doc(db, 'routes', routeId)));
        } catch (error) {
          set((state) => ({ routes: rollbackDeletedEntity(state.routes, routeToDelete, previousIndex) }));
          console.error('Erro ao excluir rota:', error);
          throw error;
        }
      },

      addMotoboy: async (motoboy) => {
        const dataWithTimestamp: Motoboy = { ...motoboy, updated_at: new Date().toISOString() };
        set((state) => ({ motoboys: [...state.motoboys, dataWithTimestamp] }));
        try {
          const safeData = sanitizeForFirebase(dataWithTimestamp);
          await setDoc(doc(db, 'motoboys', motoboy.id), safeData);
        } catch (error) {
          set((state) => ({ motoboys: rollbackAddedEntity(state.motoboys, dataWithTimestamp) }));
          console.error(error);
          throw error;
        }
      },

      updateMotoboy: async (id, updatedData, expectedUpdatedAt) => {
        const previousMotoboy = get().motoboys.find((item) => item.id === id);
        if (!previousMotoboy) throw new Error('Motoboy não encontrado.');
        assertEntityRevision(previousMotoboy, expectedUpdatedAt);
        const dataWithTimestamp: Partial<Motoboy> = { ...updatedData, updated_at: nextEntityRevision(expectedUpdatedAt) };
        const optimisticMotoboy: Motoboy = { ...previousMotoboy, ...dataWithTimestamp };
        set((state) => ({
          motoboys: state.motoboys.map((m) => m.id === id ? optimisticMotoboy : m)
        }));
        try {
          const safeData = patchForFirebase(dataWithTimestamp);
          await queueEntityWrite('motoboys', id, () => expectedUpdatedAt===undefined ? updateDoc(doc(db, 'motoboys', id), safeData) : guardedEntityUpdate(db,'motoboys',id,safeData,expectedUpdatedAt));
        } catch (error) {
          set((state) => ({ motoboys: rollbackUpdatedEntity(state.motoboys, previousMotoboy, optimisticMotoboy) }));
          console.error(error);
          throw error;
        }
      },

      deleteMotoboy: async (id) => {
        const currentMotoboy = get().motoboys.find(
          (motoboy) => motoboy.id === id,
        );

        if (!currentMotoboy) {
          throw new Error('Motoboy não encontrado.');
        }

        const hasHistoricalRoute = get().routes.some(
          (route) =>
            route.motoboy_id === id ||
            (
              !route.motoboy_id &&
              route.motoboy_name
                .trim()
                .toLocaleLowerCase('pt-BR') ===
                currentMotoboy.name
                  .trim()
                  .toLocaleLowerCase('pt-BR')
            ),
        );

        if (hasHistoricalRoute||get().stockSupplies.some(s=>s.freight_motoboy_id===id)) {
          throw new Error(
            'Não é possível excluir um motoboy que possui rotas. Desative o cadastro para preservar o histórico.',
          );
        }

        const previousIndex = get().motoboys.findIndex((item) => item.id === id);
        set((state) => ({ motoboys: state.motoboys.filter((m) => m.id !== id) }));
        try {
          await queueEntityWrite('motoboys', id, () => deleteDoc(doc(db, 'motoboys', id)));
        } catch (error) {
          set((state) => ({ motoboys: rollbackDeletedEntity(state.motoboys, currentMotoboy, previousIndex) }));
          console.error(error);
          throw error;
        }
      },

      addFueling: async (fueling) => {
        const now = new Date().toISOString();
        const dataWithTimestamp: Fueling = {
          ...fueling,
          occurred_at: fueling.occurred_at || now,
          created_at: fueling.created_at || now,
          updated_at: now,
        };
        set((state) => ({ fuelings: [dataWithTimestamp, ...state.fuelings] }));
        try {
          await setDoc(doc(db, 'fuelings', fueling.id), sanitizeForFirebase(dataWithTimestamp));
        } catch (error) {
          set((state) => ({ fuelings: rollbackAddedEntity(state.fuelings, dataWithTimestamp) }));
          console.error('Erro ao adicionar compra de estoque:', error);
          throw error;
        }
      },

      updateFueling: async (id, updatedData) => {
        const previousFueling = get().fuelings.find((item) => item.id === id);
        if (!previousFueling) throw new Error('Compra não encontrada.');
        const dataWithTimestamp: Partial<Fueling> = {
          ...updatedData,
          updated_at: new Date().toISOString(),
        };
        const optimisticFueling: Fueling = { ...previousFueling, ...dataWithTimestamp };
        set((state) => ({
          fuelings: state.fuelings.map((item) =>
            item.id === id ? optimisticFueling : item
          ),
        }));
        try {
          await queueEntityWrite('fuelings', id, () => updateDoc(doc(db, 'fuelings', id), patchForFirebase(dataWithTimestamp)));
        } catch (error) {
          set((state) => ({ fuelings: rollbackUpdatedEntity(state.fuelings, previousFueling, optimisticFueling) }));
          console.error('Erro ao atualizar compra de estoque:', error);
          throw error;
        }
      },

      deleteFueling: async (id) => {
        const previousFuelings = get().fuelings;
        const previousFueling = previousFuelings.find((item) => item.id === id);
        const previousIndex = previousFuelings.findIndex((item) => item.id === id);
        set((state) => ({ fuelings: state.fuelings.filter((item) => item.id !== id) }));
        try {
          await queueEntityWrite('fuelings', id, () => deleteDoc(doc(db, 'fuelings', id)));
        } catch (error) {
          set((state) => ({ fuelings: rollbackDeletedEntity(state.fuelings, previousFueling, previousIndex) }));
          console.error('Erro ao excluir compra de estoque:', error);
          throw error;
        }
      },

      addStockSupply: async (supply) => {
        const actorUid=get().user?.uid;
        if(!actorUid)throw Error('Entre na conta antes de registrar a compra.');
        const stockSupplyStartedMs = Date.now();
        const now = new Date().toISOString();
        const next: StockSupply = {
          ...supply,
          created_at: supply.created_at || now,
          updated_at: now,
        };

        assertReceiptDocumentConsistent(next);
        if(structuredFreight(next)){
          const receipt=beginOperationalWrite('purchase',get().user?.uid);
          const user=get().user;
          const operation=commitPurchaseFreight(next,undefined,{uid:user?.uid,name:user?.displayName||undefined}).then(plan=>{
            if(!syncOwnerStillCurrent(actorUid,get().user?.uid))return;
            set(state=>({stockSupplies:[plan.supply,...state.stockSupplies.filter(x=>x.id!==next.id)],
              motoboyAdjustments:plan.adjustment?[plan.adjustment,...state.motoboyAdjustments.filter(x=>x.id!==plan.adjustment!.id)]:state.motoboyAdjustments,
              operationalExpenses:plan.expense?[plan.expense,...state.operationalExpenses.filter(x=>x.id!==plan.expense!.id)]:state.operationalExpenses}));
          });
          try{await trackStockSupplyWrite(next.id,operation);finishOperationalWrite(actorUid,receipt,'confirmed');recordActionLatency('stock_supply',Date.now()-stockSupplyStartedMs,'confirmed');}
          catch(error){finishOperationalWrite(actorUid,receipt,'failed');recordActionLatency('stock_supply',Date.now()-stockSupplyStartedMs,'failed');throw error;}
          return;
        }
        const r230PurchaseReceipt = beginOperationalWrite('purchase', actorUid);
        const operation=runTransaction(db,async transaction=>{
          const ref=doc(db,'stock_supplies',next.id);
          const snapshot=await transaction.get(ref);
          if(!syncOwnerStillCurrent(actorUid,get().user?.uid))throw Error('A conta mudou. Reabra a compra.');
          if(snapshot.exists()){
            const remote={...snapshot.data(),id:snapshot.id} as StockSupply;
            if(!samePurchaseCreationIntent(remote,next))throw new PurchaseAttemptConflict(remote.id);
            return remote;
          }
          transaction.set(ref,sanitizeForFirebase(next));
          return next;
        }).then(saved=>{
          if(syncOwnerStillCurrent(actorUid,get().user?.uid))set(state=>({stockSupplies:[saved,...state.stockSupplies.filter(item=>item.id!==saved.id)]}));
        });

        try {
          await trackStockSupplyWrite(next.id, operation);
          recordActionLatency('stock_supply', Date.now() - stockSupplyStartedMs, 'confirmed');
          finishOperationalWrite(actorUid, r230PurchaseReceipt, 'confirmed');
        } catch (error) {
          recordActionLatency('stock_supply', Date.now() - stockSupplyStartedMs, 'failed');
          finishOperationalWrite(actorUid, r230PurchaseReceipt, 'failed');
          throw error;
        }
      },

      updateStockSupply: async (id, updatedData, expectedUpdatedAt) => {
        const actorUid=get().user?.uid;
        if(!actorUid)throw Error('Entre na conta antes de atualizar a compra.');
        const r227SupplyStartedAt = Date.now();
        const current = get().stockSupplies.find((item) => item.id === id);

        if (!current) {
          throw new Error('Compra não encontrada.');
        }

        assertEntityRevision(current,expectedUpdatedAt);
        if (current.stock_integrated_at) {
          throw new Error(
            'Compra já integrada ao estoque. Estorne a integração antes de alterar itens ou valores.',
          );
        }

        if (
          updatedData.status === 'conferido' &&
          !current.stock_integrated_at
        ) {
          throw new Error(
            'Conferido é resultado da integração real com o estoque. Marque como recebido e use Conferir e lançar no estoque.',
          );
        }

        const next: Partial<StockSupply> = {
          ...updatedData,
          updated_at: nextEntityRevision(current.updated_at??null),
        };

        assertReceiptDocumentConsistent({...current,...next});
        if(structuredFreight(current)||structuredFreight({...current,...next})||current.freight_posted_at){
          const receipt=beginOperationalWrite('purchase',get().user?.uid);
          const user=get().user;
          const operation=commitPurchaseFreight({...current,...next},current,{uid:user?.uid,name:user?.displayName||undefined}).then(plan=>{
            if(!syncOwnerStillCurrent(actorUid,get().user?.uid))return;
            set(state=>({stockSupplies:state.stockSupplies.map(x=>x.id===id?plan.supply:x),
              motoboyAdjustments:plan.adjustment?[plan.adjustment,...state.motoboyAdjustments.filter(x=>x.id!==plan.adjustment!.id)]:state.motoboyAdjustments,
              operationalExpenses:plan.expense?[plan.expense,...state.operationalExpenses.filter(x=>x.id!==plan.expense!.id)]:state.operationalExpenses}));
            if(plan.supply.status==='recebido'&&current.status!=='recebido')void scheduleStockSupplyCheckReminder(id,plan.supply.supplier,plan.supply.items.length,get().storeSettings.notificationPreferences);
          });
          try{await trackStockSupplyWrite(id,operation);finishOperationalWrite(actorUid,receipt,'confirmed');recordActionLatency('purchase_update',Date.now()-r227SupplyStartedAt,'confirmed');}
          catch(error){finishOperationalWrite(actorUid,receipt,'failed');recordActionLatency('purchase_update',Date.now()-r227SupplyStartedAt,'failed');throw error;}
          return;
        }
        set((state) => ({
          stockSupplies: state.stockSupplies.map((item) =>
            item.id === id ? { ...item, ...next } : item,
          ),
        }));

        const r230PurchaseEditReceipt = beginOperationalWrite('purchase', get().user?.uid);
        const operation = runTransaction(db,async transaction=>{
          const ref=doc(db,'stock_supplies',id);
          const snapshot=await transaction.get(ref);
          if(!snapshot.exists())throw Error('Compra não encontrada.');
          const remote=snapshot.data() as StockSupply;
          if(structuredFreight(remote)||remote.freight_posted_at||remote.stock_integrated_at||remote.updated_at!==current.updated_at)throw Error('Compra alterada em outro aparelho. Atualize a tela.');
          if(!syncOwnerStillCurrent(actorUid,get().user?.uid))throw Error('A conta mudou. Reabra a compra.');
          transaction.update(ref,patchForFirebase(next));
        })
          .then(() => {
            if(!syncOwnerStillCurrent(actorUid,get().user?.uid))return;
            if (
              updatedData.status === 'recebido' &&
              current.status !== 'recebido'
            ) {
              void scheduleStockSupplyCheckReminder(
                id,
                updatedData.supplier || current.supplier,
                updatedData.items?.length || current.items?.length,
                get().storeSettings.notificationPreferences,
              );
            } else if (updatedData.status === 'conferido') {
              void cancelStockSupplyCheckReminder(id);
            }
          })
          .catch((error) => {
            // Rollback localizado: não desfaz outra compra que tenha sido
            // modificada enquanto esta gravação estava em andamento.
            if(syncOwnerStillCurrent(actorUid,get().user?.uid))set((state) => ({
              stockSupplies: state.stockSupplies.map((item) =>
                item.id === id && item.updated_at===next.updated_at ? current : item,
              ),
            }));
            throw error;
          });

        try {
          await trackStockSupplyWrite(id, operation);
          recordActionLatency('purchase_update', Date.now() - r227SupplyStartedAt, 'confirmed');
          finishOperationalWrite(actorUid, r230PurchaseEditReceipt, 'confirmed');
        } catch (error) {
          recordActionLatency('purchase_update', Date.now() - r227SupplyStartedAt, 'failed');
          finishOperationalWrite(actorUid, r230PurchaseEditReceipt, 'failed');
          throw error;
        }
      },

      reviseStockCollection: async(id,input)=>{
        const user=get().user;
        if(!user||!isSuperadminUid(user.uid))throw Error('Acesso não autorizado.');
        const reason=input.reason.trim();
        if(reason.length<3||reason.length>300)throw Error('Informe o motivo da alteração.');
        if(!['unknown','paid','pay_on_pickup'].includes(input.paymentState)||!Number.isSafeInteger(Math.round(input.paymentAmount*100))||input.paymentAmount<0||(!input.remove&&input.paymentState==='pay_on_pickup'&&input.paymentAmount<=0))throw Error('Confira o valor a pagar no fornecedor.');
        if(!input.remove&&(!Number.isFinite(input.amount)||input.amount<0||!Number.isSafeInteger(Math.round(input.amount*100))))throw Error('Informe uma taxa válida.');
        const result=await runTransaction(db,async tx=>{
          const ref=doc(db,'stock_supplies',id),snap=await tx.get(ref);
          if(!snap.exists())throw Error('Compra não encontrada.');
          const current={...snap.data(),id:snap.id} as StockSupply;
          if(current.updated_at!==input.expectedUpdatedAt||current.freight_kind!=='motoboy'||!current.freight_motoboy_id)throw Error('A coleta mudou em outro aparelho. Atualize antes de corrigir.');
          const driverRef=doc(db,'motoboys',current.freight_motoboy_id),driver=await tx.get(driverRef);
          if(!driver.exists())throw Error('Motoboy não encontrado.');
          if(!input.remove&&Math.round(input.amount*100)===0&&!allowsZeroCollectionFee({...driver.data(),id:driver.id} as Motoboy))throw Error('Taxa zero exige motoboy com diária fixa.');
          const date=current.freight_operational_date||dateKey(current.occurred_at);
          const closed=await tx.get(doc(db,'operational_expenses',settlementDocumentId('motoboy:'+current.freight_motoboy_id+':'+date)));
          if(closed.exists())throw Error('Acerto já fechado. Preserve o registro e use a correção financeira do acerto.');
          const adjustmentRef=doc(db,'motoboy_adjustments',freightPostingId(id));
          const adjustmentSnap=await tx.get(adjustmentRef);
          const adjustment=adjustmentSnap.exists()?{...adjustmentSnap.data(),id:adjustmentSnap.id} as MotoboyAdjustment:undefined;
          if(current.freight_posted_at&&(!adjustment||adjustment.stock_supply_id!==id||adjustment.motoboy_id!==current.freight_motoboy_id||adjustment.status!=='pending'||current.freight_posting_id!==adjustment.id||Math.round(adjustment.amount*100)!==Math.round(Number(current.transport_amount||0)*100)))throw Error('Lançamento financeiro já fechado ou divergente.');
          if(!current.freight_posted_at&&adjustment)throw Error('Frete possui lançamento inesperado. Confira o acerto.');
          const now=nextEntityRevision(current.updated_at??null),previousFee=Math.round(Number(current.transport_amount||0)*100)/100,nextFee=input.remove?0:Math.round(input.amount*100)/100;
          const history=current.collection_corrections||[];if(!Array.isArray(history)||history.length>=100)throw Error('Histórico requer revisão.');
          const supply:StockSupply={...current,transport_amount:nextFee,total_amount:Math.round((current.products_amount+(current.other_costs||0)+nextFee)*100)/100,collection_payment_state:input.remove?'unknown':input.paymentState,collection_payment_amount:input.remove||input.paymentState!=='pay_on_pickup'?0:Math.round(input.paymentAmount*100)/100,collection_corrections:[...history,{at:now,actor_uid:user.uid,reason,previous_fee:previousFee,next_fee:nextFee,...(input.remove?{removed:true}:{})}],updated_at:now};
          if(!syncOwnerStillCurrent(user.uid,get().user?.uid))throw Error('A conta mudou. Reabra a coleta.');
          if(input.remove){supply.freight_kind='legacy';delete supply.freight_motoboy_id;delete supply.freight_motoboy_name;delete supply.freight_posted_at;delete supply.freight_posting_id;delete supply.freight_operational_date;const index=freightPendingIndex(driver.data().freight_pending_by_date);releaseFreightReservation(index,date,freightPostingId(id));tx.update(driverRef,{freight_pending_by_date:index,updated_at:now});if(adjustment)tx.delete(adjustmentRef);}
          else if(adjustment&&nextFee!==previousFee)tx.update(adjustmentRef,{amount:nextFee,updated_at:now});
          tx.set(ref,sanitizeForFirebase(supply));
          return {supply,adjustment:adjustment&&!input.remove?{...adjustment,amount:nextFee,updated_at:nextFee!==previousFee?now:adjustment.updated_at}:undefined,removedAdjustment:input.remove?adjustment?.id:undefined};
        });
        if(!syncOwnerStillCurrent(user.uid,get().user?.uid))return;
        set(state=>({stockSupplies:state.stockSupplies.map(x=>x.id===id?result.supply:x),motoboyAdjustments:result.removedAdjustment?state.motoboyAdjustments.filter(x=>x.id!==result.removedAdjustment):result.adjustment?state.motoboyAdjustments.map(x=>x.id===result.adjustment!.id?result.adjustment!:x):state.motoboyAdjustments}));
      },

      deleteStockSupply: async (id) => {
        const before = get().stockSupplies;
        const current = before.find((item) => item.id === id);
        if (current?.stock_integrated_at) throw new Error('Compra já integrada ao estoque e não pode ser excluída.');
        if(current?.freight_posted_at)throw Error('Compra com frete lançado não pode ser excluída.');
        const originalIndex = before.findIndex((item) => item.id === id);
        set((state) => ({ stockSupplies: state.stockSupplies.filter((item) => item.id !== id) }));
        try {
          await deleteUnpostedStockSupply(id);
        } catch (error) {
          set((state) => ({ stockSupplies: rollbackDeletedEntity(state.stockSupplies, current, originalIndex) }));
          throw error;
        }
      },

      addStockSupplier: async (supplier) => {
        const normalize=textIdentityKey;
        if(get().stockSuppliers.some(existing=>existing.id!==supplier.id&&normalize(existing.name)===normalize(supplier.name)&&(!normalize(existing.address)||!normalize(supplier.address)||normalize(existing.address)===normalize(supplier.address))))throw Error('Já existe fornecedor com este nome. Revise o cadastro existente.');
        set((state) => ({ stockSuppliers: [...state.stockSuppliers, supplier].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')) }));
        try { await setDoc(doc(db, 'stock_suppliers', supplier.id), sanitizeForFirebase(supplier)); }
        catch (error) {
          set((state) => ({ stockSuppliers: rollbackAddedEntity(state.stockSuppliers, supplier) }));
          throw error;
        }
      },

      updateStockSupplier: async (id, data) => {
        const current = get().stockSuppliers.find((item) => item.id === id);
        if (!current) throw new Error('Fornecedor não encontrado.');
        const next = { ...data, updated_at: new Date().toISOString() };
        const optimistic = { ...current, ...next };
        set((state) => ({ stockSuppliers: state.stockSuppliers.map((item) => item.id === id ? optimistic : item) }));
        try { await queueEntityWrite('stock_suppliers', id, () => updateDoc(doc(db, 'stock_suppliers', id), patchForFirebase(next))); }
        catch (error) {
          set((state) => ({ stockSuppliers: rollbackUpdatedEntity(state.stockSuppliers, current, optimistic) }));
          throw error;
        }
      },

      seedStockCatalog: async () => {
        const markerRef = doc(db, 'store', 'stock_catalog');
        const result = await runTransaction(db, async (transaction) => {
          const productRefs = INITIAL_STOCK_PRODUCTS.map((item) => doc(db, 'stock_products', item.id));
          const supplierRefs = INITIAL_STOCK_SUPPLIERS.map((item) => doc(db, 'stock_suppliers', item.id));
          const productSnaps = await Promise.all(productRefs.map((ref) => transaction.get(ref)));
          const supplierSnaps = await Promise.all(supplierRefs.map((ref) => transaction.get(ref)));
          let products = 0; let suppliers = 0;
          productSnaps.forEach((snap, index) => { if (!snap.exists()) { transaction.set(productRefs[index], sanitizeForFirebase(INITIAL_STOCK_PRODUCTS[index])); products += 1; } });
          supplierSnaps.forEach((snap, index) => { if (!snap.exists()) { transaction.set(supplierRefs[index], sanitizeForFirebase(INITIAL_STOCK_SUPPLIERS[index])); suppliers += 1; } });
          transaction.set(markerRef, { version: STOCK_CATALOG_VERSION, installed_at: new Date().toISOString() }, { merge: true });
          return { products, suppliers };
        });
        await get().initData();
        return result;
      },

      addTeamMember: async (member) => {
        set((state) => ({ teamMembers: [...state.teamMembers, member].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')) }));
        try { await setDoc(doc(db, 'team_members', member.id), sanitizeForFirebase(member)); }
        catch (error) {
          set((state) => ({ teamMembers: rollbackAddedEntity(state.teamMembers, member) }));
          throw error;
        }
      },

      updateTeamMember: async (id, data) => {
        const current = get().teamMembers.find((item) => item.id === id);
        if (!current) throw new Error('Integrante da equipe não encontrado.');
        const next = { ...data, updated_at: new Date().toISOString() };
        const optimistic = { ...current, ...next };
        set((state) => ({ teamMembers: state.teamMembers.map((item) => item.id === id ? optimistic : item) }));
        try { await queueEntityWrite('team_members', id, () => updateDoc(doc(db, 'team_members', id), patchForFirebase(next))); }
        catch (error) {
          set((state) => ({ teamMembers: rollbackUpdatedEntity(state.teamMembers, current, optimistic) }));
          throw error;
        }
      },

      addStockProduct: async (product) => {
        const initial = product.current_quantity > 0 ? { id: `initial-${product.id}`, product_id: product.id, product_name: product.name, type: 'entrada' as const, quantity: product.current_quantity, balance_before: 0, balance_after: product.current_quantity, unit_cost: product.average_cost, reason: 'Saldo inicial do cadastro', occurred_at: product.created_at, created_at: product.created_at } : null;
        set((state) => ({
          stockProducts: [...state.stockProducts, product].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
          stockMovements: initial ? [initial, ...state.stockMovements] : state.stockMovements,
        }));
        try {
          const batch = writeBatch(db);
          batch.set(doc(db, 'stock_products', product.id), sanitizeForFirebase(product));
          if (initial) batch.set(doc(db, 'stock_movements', initial.id), sanitizeForFirebase(initial));
          await batch.commit();
        } catch (error) {
          set((state) => ({
            stockProducts: rollbackAddedEntity(state.stockProducts, product),
            stockMovements: initial ? rollbackAddedEntity(state.stockMovements, initial) : state.stockMovements,
          }));
          throw error;
        }
      },

      updateStockProduct: async (id, data, expectedUpdatedAt) => {
        const previous = get().stockProducts;
        const current = previous.find((item) => item.id === id);
        if (!current) throw new Error('Produto de estoque não encontrado.');
        assertEntityRevision(current, expectedUpdatedAt);

        const hasHistory = get().stockMovements.some(
          (movement) => movement.product_id === id,
        );

        // Categoria é classificação atual e pode evoluir sem reescrever o histórico.
        // Unidade é contrato quantitativo e fica imutável após a primeira movimentação.
        if (hasHistory && data.unit && data.unit !== current.unit) {
          throw new Error(
            'A unidade de controle não pode ser alterada porque este produto já possui histórico.',
          );
        }

        const next = { ...data, updated_at: nextEntityRevision(expectedUpdatedAt) };
        const optimistic = { ...current, ...next };
        set((state) => ({ stockProducts: state.stockProducts.map((item) => item.id === id ? optimistic : item) }));
        try { await queueEntityWrite('stock_products', id, () => expectedUpdatedAt===undefined ? updateDoc(doc(db, 'stock_products', id), patchForFirebase(next)) : guardedEntityUpdate(db,'stock_products',id,patchForFirebase(next),expectedUpdatedAt)); }
        catch (error) { set((state) => ({ stockProducts: rollbackUpdatedEntity(state.stockProducts, current, optimistic) })); throw error; }
      },

      cleanupDuplicateStockProducts: async () => {
        const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g, ' ').trim();
        const products = get().stockProducts;
        const movements = get().stockMovements;
        const groups = new Map<string, StockProduct[]>();
        for (const product of products) {
          const key = normalize(product.name);
          if (!key) continue;
          const list = groups.get(key) || [];
          list.push(product); groups.set(key, list);
        }
        let deleted = 0, archived = 0, groupCount = 0;
        const deleteIds = new Set<string>();
        const archiveIds = new Set<string>();
        for (const list of groups.values()) {
          if (list.length < 2) continue;
          groupCount++;
          const scored = [...list].sort((a,b) => {
            const ah = movements.some(m=>m.product_id===a.id) ? 1 : 0;
            const bh = movements.some(m=>m.product_id===b.id) ? 1 : 0;
            if (ah !== bh) return bh-ah;
            if (a.active !== b.active) return Number(b.active)-Number(a.active);
            return (new Date(a.created_at||0).getTime()||0)-(new Date(b.created_at||0).getTime()||0);
          });
          const keep = scored[0];
          for (const duplicate of scored.slice(1)) {
            const hasHistory = movements.some(m=>m.product_id===duplicate.id);
            if (hasHistory) archiveIds.add(duplicate.id);
            else deleteIds.add(duplicate.id);
          }
          deleteIds.delete(keep.id); archiveIds.delete(keep.id);
        }
        if (!deleteIds.size && !archiveIds.size) return { deleted:0, archived:0, groups:groupCount };
        const previous = get().stockProducts;
        set({ stockProducts: previous.filter(p=>!deleteIds.has(p.id)).map(p=>archiveIds.has(p.id)?{...p,active:false,updated_at:new Date().toISOString()}:p) });
        try {
          const ops = [...deleteIds].map(id=>deleteDoc(doc(db,'stock_products',id)));
          const now = new Date().toISOString();
          ops.push(...[...archiveIds].map(id=>updateDoc(doc(db,'stock_products',id),{active:false,updated_at:now})));
          await Promise.all(ops);
          deleted=deleteIds.size; archived=archiveIds.size;
          return {deleted,archived,groups:groupCount};
        } catch(error) {
          set({stockProducts:previous});
          throw error;
        }
      },

      addStockMovement: async (movement) => {
         const stockMovementStartedMs = Date.now();
         // A origem de verdade é o saldo confirmado pelo servidor. Uma cópia local
        // antiga NUNCA deve escrever um novo saldo baseado nela.
        if (get().stockMovements.some((item) => item.id === movement.id)) return;
        const r230MovementReceipt = beginOperationalWrite('stock_movement', get().user?.uid);
        let result: ReturnType<typeof planStockMovement> & { alreadyExisted: boolean };
        const lastServerRead: { current: StockProduct | null } = { current: null };
        try {
          result = await runTransaction(db, async (transaction) => {
            const productRef = doc(db, 'stock_products', movement.product_id);
            const movementRef = doc(db, 'stock_movements', movement.id);
            // Todas as leituras ocorrem antes das escritas, como exige Firestore.
            const [productSnap, priorMovement] = await Promise.all([
              transaction.get(productRef), transaction.get(movementRef),
            ]);
            if (!productSnap.exists()) throw new Error('Produto de estoque não encontrado no servidor.');
            const currentProduct = productSnap.data() as StockProduct;
            lastServerRead.current = currentProduct;
            if (priorMovement.exists()) {
              // O ID já foi gravado em outro aparelho. Hidratar a store local
              // para não continuar sugerindo a mesma baixa; nunca duplicar o lançamento.
              const recorded = priorMovement.data() as StockMovement;
              if (recorded.product_id !== movement.product_id) throw new Error('Identificador de movimentação já utilizado por outro produto.');
              return { before: currentProduct, changed: currentProduct, record: recorded, alreadyExisted: true };
            }
            const now = new Date().toISOString();
            const plan = planStockMovement(currentProduct, movement, now);
            transaction.update(productRef, sanitizeForFirebase(plan.changed));
            transaction.set(movementRef, sanitizeForFirebase(plan.record));
            return { ...plan, alreadyExisted: false };
          });
          finishOperationalWrite(get().user?.uid, r230MovementReceipt, 'confirmed');
         } catch (error) {
           recordActionLatency('stock_movement', Date.now() - stockMovementStartedMs, 'failed');
           finishOperationalWrite(get().user?.uid, r230MovementReceipt, 'failed');
           const fresh = lastServerRead.current;
          if (fresh && error instanceof Error && /mudou em outro aparelho|Saldo insuficiente/.test(error.message)) {
            set((state) => ({
              stockProducts: state.stockProducts.map((item) => item.id === fresh.id ? fresh : item),
            }));
          }
          if (stockWriteConnectionError(error)) {
            throw new Error('Não foi possível confirmar o saldo no servidor. Confira a conexão e tente novamente; a movimentação não foi confirmada.');
          }
          throw error;
        }
         // Só refletir na interface depois da confirmação transacional.
         recordActionLatency('stock_movement', Date.now() - stockMovementStartedMs, 'confirmed');
         set((state) => ({
          stockProducts: state.stockProducts.map((item) => item.id === result.changed.id ? result.changed : item),
          stockMovements: [result.record, ...state.stockMovements.filter((item) => item.id !== result.record.id)],
        }));
        if (result.alreadyExisted) return; // não disparar notificações novamente
        const reviewActive = typeof window !== 'undefined' && Boolean(sessionStorage.getItem('dfl-stock-review-queue'));
        const thresholdChange = { before: result.before, after: result.changed };
        if (reviewActive) {
          try {
            const current = JSON.parse(sessionStorage.getItem('dfl-stock-review-changes') || '[]');
            sessionStorage.setItem('dfl-stock-review-changes', JSON.stringify([...current, thresholdChange]));
          } catch { sessionStorage.setItem('dfl-stock-review-changes', JSON.stringify([thresholdChange])); }
        } else {
          void notifyStockThresholdChanges([thresholdChange], get().storeSettings.notificationPreferences);
        }
      },

      integrateStockSupply: async (id,expectedUpdatedAt) => {
        const actorUid=get().user?.uid;
        if(!actorUid)throw Error('Entre na conta antes de integrar a compra.');
        const r227IntegrateStartedAt = Date.now();
        await waitForStockSupplyWrite(id);
        if(!syncOwnerStillCurrent(actorUid,get().user?.uid))throw Error('A conta mudou. Reabra a compra.');
        const r230IntegrationReceipt = beginOperationalWrite('stock_integration', get().user?.uid);
        const result = await runTransaction(db, async (transaction) => {
          const supplyRef = doc(db, 'stock_supplies', id);
          const supplySnap = await transaction.get(supplyRef);
          if (!supplySnap.exists()) throw new Error('Compra não encontrada.');
          const supply = supplySnap.data() as StockSupply;
          if (supply.stock_integrated_at) return null;
          assertEntityRevision(supply,expectedUpdatedAt);
          assertReceiptDocumentConsistent(supply);
          if(!syncOwnerStillCurrent(actorUid,get().user?.uid))throw Error('A conta mudou. Reabra a compra.');
          if(structuredFreight(supply)&&!supply.freight_posted_at)throw Error('Confirme o frete da compra antes da integração.');
          if (supply.status !== 'recebido') {
            throw new Error(supply.status === 'conferido'
              ? 'Compra legada conferida sem integração. Volte para Recebido antes de lançar no estoque.'
              : 'Marque a compra como recebida antes de conferir.');
          }
          // Uma leitura por produto distinto; evita snapshot desatualizado quando
          // a mesma compra inclui múltiplas linhas do mesmo insumo.
          const groups = groupStockSupplyItems(supply);
          const keys = [...groups.keys()];
          const refs = keys.map((productId) => doc(db, 'stock_products', productId));
          const snaps = await Promise.all(refs.map((ref) => transaction.get(ref)));
          const products = new Map<string, StockProduct>();
          snaps.forEach((snap, index) => {
            if (snap.exists()) products.set(keys[index], snap.data() as StockProduct);
          });
          const now = new Date().toISOString();
          const plan = planStockSupplyLedger(supply, products, 'integrate', now);
          if(!syncOwnerStillCurrent(actorUid,get().user?.uid))throw Error('A conta mudou. Reabra a compra.');
          plan.changed.forEach((product) => {
            transaction.update(doc(db, 'stock_products', product.id), sanitizeForFirebase(product));
          });
          plan.records.forEach((record) => {
            transaction.set(doc(db, 'stock_movements', record.id), sanitizeForFirebase(record));
          });
          const supplyPatch: Partial<StockSupply> = {
            status: 'conferido', checked_at: supply.checked_at || now,
            stock_integrated_at: now, updated_at: now,
          };
          transaction.update(supplyRef, sanitizeForFirebase(supplyPatch));
          return { ...plan, supplyPatch };
        }).then(value => {
          finishOperationalWrite(actorUid, r230IntegrationReceipt, 'confirmed');
          return value;
        }, error => {
          finishOperationalWrite(actorUid, r230IntegrationReceipt, 'failed');
          throw error;
        });
        recordActionLatency('stock_integrate', Date.now() - r227IntegrateStartedAt, 'confirmed');
        if (!result||!syncOwnerStillCurrent(actorUid,get().user?.uid)) return;
        const changedMap = new Map(result.changed.map((item) => [item.id, item]));
        const recordIds = new Set(result.records.map((item) => item.id));
        // A transação já confirmou no servidor: não substituir outras mudanças
        // recebidas na store durante a espera.
        set((state) => ({
          stockProducts: state.stockProducts.map((item) => changedMap.get(item.id) || item),
          stockMovements: [...result.records, ...state.stockMovements.filter((item) => !recordIds.has(item.id))],
          stockSupplies: state.stockSupplies.map((item) => item.id === id ? { ...item, ...result.supplyPatch } : item),
        }));
        void cancelStockSupplyCheckReminder(id);
      },

      reverseStockSupply: async (id) => {
        await waitForStockSupplyWrite(id);
        const beforeLocal = get().stockProducts;
        const result = await runTransaction(db, async (transaction) => {
          const supplyRef = doc(db, 'stock_supplies', id);
          const supplySnap = await transaction.get(supplyRef);
          if (!supplySnap.exists()) throw new Error('Compra não encontrada.');
          const supply = supplySnap.data() as StockSupply;
          if (!supply.stock_integrated_at) throw new Error('Esta compra ainda não foi integrada.');
          if (supply.stock_reversed_at) return null;
          const groups = groupStockSupplyItems(supply);
          const keys = [...groups.keys()];
          const refs = keys.map((productId) => doc(db, 'stock_products', productId));
          const snaps = await Promise.all(refs.map((ref) => transaction.get(ref)));
          const products = new Map<string, StockProduct>();
          snaps.forEach((snap, index) => {
            if (snap.exists()) products.set(keys[index], snap.data() as StockProduct);
          });
          const now = new Date().toISOString();
          const plan = planStockSupplyLedger(supply, products, 'reverse', now);
          plan.changed.forEach((product) => {
            transaction.update(doc(db, 'stock_products', product.id), sanitizeForFirebase({
              ...product, average_cost: product.average_cost ?? deleteField(),
            }));
          });
          plan.records.forEach((record) => {
            transaction.set(doc(db, 'stock_movements', record.id), sanitizeForFirebase(record));
          });
          const supplyPatch: Partial<StockSupply> = { stock_reversed_at: now, updated_at: now };
          transaction.update(supplyRef, sanitizeForFirebase(supplyPatch));
          return { ...plan, supplyPatch };
        });
        if (!result) return;
        const changedMap = new Map(result.changed.map((item) => [item.id, item]));
        const recordIds = new Set(result.records.map((item) => item.id));
        set((state) => ({
          stockProducts: state.stockProducts.map((item) => changedMap.get(item.id) || item),
          stockMovements: [...result.records, ...state.stockMovements.filter((item) => !recordIds.has(item.id))],
          stockSupplies: state.stockSupplies.map((item) => item.id === id ? { ...item, ...result.supplyPatch } : item),
        }));
        void notifyStockThresholdChanges(
          result.changed.map((after) => ({
            before: beforeLocal.find((item) => item.id === after.id) || after,
            after,
          })),
          get().storeSettings.notificationPreferences,
        );
      },

      countStockProducts: async (counts, responsible) => {
        if (!counts.length) return;
        const actorUid=get().user?.uid;
        if(!actorUid)throw Error('Entre na conta antes de salvar a contagem.');
        // 2 escritas por item (produto + movimento); limite conservador
        // para preservar atomicidade e evitar lotes acima do limite Firestore.
        if (counts.length > 200) throw new Error('Confira até 200 produtos por vez. Divida a contagem para manter cada lote atômico.');
        // Validar antes de abrir a transação, incluindo referências duplicadas.
        const ids = new Set<string>();
        for (const row of counts) {
          if (!row.product_id || ids.has(row.product_id)) throw new Error('Produto duplicado na contagem física. Revise os itens antes de salvar.');
          if (!Number.isFinite(row.quantity) || row.quantity < 0) throw new Error('Quantidade de contagem inválida.');
          if (!Number.isFinite(row.expected_quantity) || row.expected_quantity < 0) {
            throw new Error('Saldo original da contagem ausente. Reabra a conferência para evitar sobrescrever outra movimentação.');
          }
          if(row.quantity!==row.expected_quantity&&!validCountReason(row.reason))throw Error('Justifique cada divergência da contagem física.');
          ids.add(row.product_id);
        }
        // Identificador único por tentativa, criado FORA do callback que o SDK pode repetir.
        const operationId = `count-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
        let result: ReturnType<typeof planStockCount>;
        const latestProducts = new Map<string, StockProduct>();
        try {
          result = await runTransaction(db, async (transaction) => {
            const refs = counts.map((row) => doc(db, 'stock_products', row.product_id));
            const snaps = await Promise.all(refs.map((ref) => transaction.get(ref)));
            const products = new Map<string, StockProduct>();
            snaps.forEach((snap, index) => {
              if (snap.exists()) {
                const remoteProduct = snap.data() as StockProduct;
                products.set(counts[index].product_id, remoteProduct);
                latestProducts.set(remoteProduct.id, remoteProduct);
              }
            });
            const now = new Date().toISOString();
            const plan = planStockCount(counts, products, operationId, now, responsible);
            if(!syncOwnerStillCurrent(actorUid,get().user?.uid))throw Error('A conta mudou. Reabra a contagem.');
            // Se algum produto mudou desde que a contagem foi iniciada,
            // o planejador lança erro e NENHUMA escrita é feita.
            plan.changed.forEach((product) => {
              transaction.update(doc(db, 'stock_products', product.id), sanitizeForFirebase(product));
            });
            plan.records.forEach((record) => {
              transaction.set(doc(db, 'stock_movements', record.id), sanitizeForFirebase(record));
            });
            return plan;
          });
        } catch (error) {
          if (syncOwnerStillCurrent(actorUid,get().user?.uid)&&latestProducts.size && error instanceof Error && /mudou em outro aparelho/.test(error.message)) {
            set((state) => ({
              stockProducts: state.stockProducts.map((item) => latestProducts.get(item.id) || item),
            }));
          }
          if (stockWriteConnectionError(error)) {
            throw new Error('Sem confirmação do servidor para a contagem. Mantenha o rascunho e tente novamente com internet.');
          }
          throw error;
        }
        if(!syncOwnerStillCurrent(actorUid,get().user?.uid))return;
        const changed = new Map(result.changed.map((item) => [item.id, item]));
        const records = new Set(result.records.map((item) => item.id));
        set((state) => ({
          stockProducts: state.stockProducts.map((item) => changed.get(item.id) || item),
          stockMovements: [...result.records, ...state.stockMovements.filter((item) => !records.has(item.id))],
        }));
        void notifyStockThresholdChanges(
          result.changed.map((after) => ({ before: result.before.get(after.id) || after, after })),
          get().storeSettings.notificationPreferences,
        );
      },

      addDelivery: async (delivery) => {
        const r227DeliveryStartedAt = Date.now();
        if(newFinancialEncoding(delivery))await assertNewFinancialEncodingAuthorized();
        if (isCancelledSiteDelivery(delivery)) throw new Error('Pedido cancelado não pode ser importado como entrega ativa.');
        // R201: todos os aparelhos calculam o MESMO documento para um pedido de plataforma.
        // Site integrado nao passa aqui; registros da loja sem ID comercial preservam IDs atuais.
        const canonicalId = deliveryImportDocumentId(delivery);
        if (delivery.origin === 'food99' && delivery.source_system !== 'dfl_site' && !canonicalId) {
          throw new Error('99Food precisa de numero comercial de seis digitos e data valida.');
        }
        if (delivery.origin === 'keeta' && delivery.source_system !== 'dfl_site' && !canonicalId) {
          throw new Error('Keeta precisa de numero comercial valido e data de criacao.');
        }
        if (canonicalId) delivery = { ...delivery, id: canonicalId };
        const mutationKey = `delivery:add:${delivery.id}`;
        if (deliveryMutationLocks.has(mutationKey)) throw new Error('Este pedido ja esta sendo registrado. Aguarde a confirmacao.');
        if(!get().user?.uid)throw Error('Entre na conta antes de registrar o pedido.');
        if(delivery.selected_place&&!isSuperadminUid(get().user?.uid))throw Error('Acesso ao vínculo de local não autorizado.');
        if (get().deliveries.some((current) => sameExternalDelivery(current, delivery))) {
          throw new Error('Este pedido já foi importado. Abra a entrega existente.');
        }
        // Autoridade única do número de pedido manual: o Entregas gera na criação; mensageria só propaga.
        // Só depois das validações síncronas, para tentativas recusadas não consumirem números da sequência.
        // Reenvio do mesmo pedido (mesmo id) reutiliza o número já reservado no ledger.
        delivery = withManualOrderNumber(delivery, get().deliveries, new Date(), [], manualNumberTag(), manualNumberLedger());
        deliveryMutationLocks.add(mutationKey);
        const now = new Date().toISOString();
        const actorUid=get().user?.uid;
        const observedShift=delivery.source_system!=='dfl_site'?shiftForNewRecord(get().storeSettings,delivery.created_at||delivery.createdAt||now,new Date(now)):undefined;
        const siblings = get().deliveries.filter((item) => item.route_id === delivery.route_id && !item.completed && !isCancelledSiteDelivery(item));
        const siblingIndexes = siblings.map(routeSequenceValue);
        const minIndex = siblingIndexes.length ? Math.min(...siblingIndexes) : 0;
        const maxIndex = siblingIndexes.length ? Math.max(...siblingIndexes) : -1;
        const automaticIndex = nextRouteInsertionIndex(delivery.is_urgent?minIndex:maxIndex,Boolean(delivery.is_urgent));
        const deliveryWithTimestamp = {
          ...delivery,
          ...(observedShift?{operational_shift_date:observedShift.date,operational_shift_opened_at:observedShift.openedAt}:{}),
          // Urgência entra no topo e fica fixada até destravamento explícito.
          order_index: delivery.route_id||delivery.is_urgent ? automaticIndex : delivery.order_index ?? automaticIndex,
          order_locked: delivery.order_locked === true && !delivery.is_urgent,
          order_source: delivery.is_urgent ? 'manual' : delivery.order_source || 'smart',
          order_updated_at: delivery.order_updated_at || now,
          createdAt: delivery.createdAt || delivery.created_at || now,
          created_at: delivery.created_at || delivery.createdAt || now,
          updated_at: now
        } as Delivery;

        // O recibo de tentativa durável é a autoridade local até o ACK. Não
        // colocar uma venda não confirmada no cache operacional persistente.
        const confirmOnly=requiresConfirmedCreation(delivery);
        if(!confirmOnly)set((state) => ({ deliveries: [deliveryWithTimestamp, ...state.deliveries] }));
        const r230DeliveryReceipt = beginOperationalWrite('delivery', actorUid);

        try {
          const safeData = sanitizeForFirebase(deliveryWithTimestamp);
          const realRouteId=isDeliveryFulfillment(deliveryWithTimestamp)&&deliveryWithTimestamp.route_id&&!isSyntheticOperationalRoute(deliveryWithTimestamp.route_id)?deliveryWithTimestamp.route_id:'';
          const membership=membershipReceipt();
        const observedRoute=get().routes.find(r=>r.id===realRouteId);
          if (canonicalId || delivery.customer_id || observedShift || realRouteId || delivery.drinks_catalog_links?.length || confirmOnly) {
            // ID do pedido e vínculo do cliente são conferidos no mesmo commit.
            // A incorporação concorrente do cliente força retry ou rejeição, nunca recriação.
            await queueEntityWrite('deliveries', delivery.id, () => runTransaction(db, async (transaction) => {
              const ref = doc(db, 'deliveries', delivery.id);
              const [prior] = await Promise.all([
                transaction.get(ref),
                assertActiveCustomerLinks([delivery.customer_id], async id => {
                  const snap = await transaction.get(doc(db, 'customers', id));
                  return snap.exists() ? {...snap.data(), id: snap.id} as Customer : undefined;
                }),
              ]);
              assertFreshRemoteImportIds([delivery.id], prior.exists() ? [prior.id] : []);
              if(delivery.drinks_catalog_links?.length)await assertBeverageCatalogLinks([{raw:delivery.drinks||'',links:delivery.drinks_catalog_links}],async id=>{
                const snap=await transaction.get(doc(db,'stock_products',id));return snap.exists()?{...snap.data(),id:snap.id} as StockProduct:undefined;
              });
              membership.reset();
            const routeRef=realRouteId?doc(db,'routes',realRouteId):null;
              const remoteRoute=routeRef?await transaction.get(routeRef):null;
              if(routeRef&&(!remoteRoute?.exists()||remoteRoute.data()?.status!=='aberta'))throw Error('A rota não está mais aberta. Atualize e selecione outra rota.');
              const route=remoteRoute?.exists()?{...remoteRoute.data(),id:remoteRoute.id} as Route:null;
              if(route)assertAssociationStartState(observedRoute,route);
              if(observedShift){
                const settings=await transaction.get(doc(db,'store','store_settings'));
                assertSameOpenShift(observedShift,settings.data()||{},new Date(now));
              }
              const selectedPlace=delivery.selected_place?await prepareSelectedPlaceOrder(db,transaction,deliveryWithTimestamp):null;
              if(!syncOwnerStillCurrent(actorUid,get().user?.uid))throw Error('A conta mudou. Reabra o pedido.');
              if(selectedPlace)transaction.set(selectedPlace.ref,selectedPlace.link);
              if(routeRef&&route)transaction.update(routeRef,sanitizeForFirebase(membership.stage(route,nextEntityRevision(route.updated_at??null))));
              transaction.set(ref, safeData);
            }));
          if(realRouteId&&syncOwnerStillCurrent(actorUid,get().user?.uid)){
            try { set(state=>({routes:membership.apply(state.routes)})); }
            catch { void get().initData().catch(()=>undefined); }
          }
          } else {
            // Fluxos historicos da loja e sem identificador forte continuam intactos.
            await queueEntityWrite('deliveries', delivery.id, () => {
              if(!syncOwnerStillCurrent(actorUid,get().user?.uid))throw Error('A conta mudou. Reabra o pedido.');
              return setDoc(doc(db, 'deliveries', delivery.id), safeData);
            });
          }
          recordActionLatency('delivery_write', Date.now() - r227DeliveryStartedAt, 'confirmed');
          finishOperationalWrite(actorUid, r230DeliveryReceipt, 'confirmed');
          if(confirmOnly&&syncOwnerStillCurrent(actorUid,get().user?.uid)){
            const current=get().deliveries;
            const confirmed=appendConfirmedCreations(current,[deliveryWithTimestamp]);
            // Zustand pode falhar ao persistir o cache depois do ACK. O documento
            // remoto continua confirmado; jamais reclassificar como escrita falha.
            try{if(confirmed!==current)set({deliveries:confirmed});}
            catch{toast.warning('Pedido confirmado no servidor; confira o cache deste aparelho.');}
          }
          if (syncOwnerStillCurrent(actorUid,get().user?.uid) && deliveryWithTimestamp.route_id && !deliveryWithTimestamp.is_urgent) {
            // R228: a entrega JA foi salva. Reorganizar a rota nao bloqueia
             // a liberacao do formulario; falha continua isolada e registrada.
             void (async () => {
             try {
               const r227ArrangeStartedAt = Date.now();
              try {
                 if(!syncOwnerStillCurrent(actorUid,get().user?.uid))return;
                 await autoOrganizeLoadedRouteAfterInsert(deliveryWithTimestamp.route_id, get().deliveries, get().customers, {...get().storeSettings, routeOrderingMode: get().routes.find((r) => r.id === deliveryWithTimestamp.route_id)?.ordering_mode ?? get().storeSettings.routeOrderingMode});
                 recordActionLatency('route_auto_order', Date.now() - r227ArrangeStartedAt, 'confirmed');
               } catch (arrangeError) {
                 recordActionLatency('route_auto_order', Date.now() - r227ArrangeStartedAt, 'failed');
                 throw arrangeError;
               }
            } catch (organizeError) {
              console.warn('Auto-organização incremental não aplicada:', organizeError);
            }
            })();
          }
        } catch (error) {
          recordActionLatency('delivery_write', Date.now() - r227DeliveryStartedAt, 'failed');
          finishOperationalWrite(actorUid, r230DeliveryReceipt, 'failed');
          if(!confirmOnly&&syncOwnerStillCurrent(actorUid,get().user?.uid))set((state) => ({ deliveries: rollbackAddedEntity(state.deliveries, deliveryWithTimestamp) }));
          console.error(error);
          throw error;
        } finally {
          deliveryMutationLocks.delete(mutationKey);
        }
      },

      addDeliveries: async (items) => {
        if (!items.length) return;
        const r227BatchStartedAt = Date.now();
        if(items.some(newFinancialEncoding))await assertNewFinancialEncodingAuthorized();
        if (items.some(isCancelledSiteDelivery)) throw new Error('O lote contém pedido cancelado. Revise antes de importar.');
        // R201: normalizar IDs ANTES de deduplicacao local, optimistic UI e fila de escrita.
        items = items.map((item) => {
          const canonical = deliveryImportDocumentId(item);
          if (item.origin === 'food99' && item.source_system !== 'dfl_site' && !canonical) {
            throw new Error('99Food exige ID comercial de seis digitos e data valida.');
          }
          if (item.origin === 'keeta' && item.source_system !== 'dfl_site' && !canonical) {
            throw new Error('Keeta exige numero comercial valido e data de criacao.');
          }
          return canonical ? { ...item, id: canonical } : item;
        });
        const existing = get().deliveries;
        const duplicated = items.find((item, index) =>
          existing.some((current) => sameExternalDelivery(current, item)) ||
          items.slice(0, index).some((current) => sameExternalDelivery(current, item))
        );
        if (duplicated) {
          throw new Error('Um dos pedidos deste lote já foi importado. Revise os IDs antes de salvar.');
        }
        const now = new Date().toISOString();
        const batchActorUid=get().user?.uid;
        if(!batchActorUid)throw Error('Entre na conta antes de importar o lote.');
        if(items.some(item=>item.selected_place)&&!isSuperadminUid(batchActorUid))throw Error('Acesso ao vínculo de local não autorizado.');
        const shiftSettings=get().storeSettings;
        const batchShift=currentOpenShift(shiftSettings,new Date(now));
        const routeTail = new Map<string, number>();
        const routeHead = new Map<string, number>();
        get().deliveries.filter((item)=>!item.completed && !isCancelledSiteDelivery(item)).forEach((item)=>{
          const index = routeSequenceValue(item);
          routeTail.set(item.route_id, Math.max(routeTail.get(item.route_id) ?? -1, index));
          routeHead.set(item.route_id, Math.min(routeHead.get(item.route_id) ?? 0, index));
        });
        const reservedManualNumbers: string[] = [];
        const prepared = items.map((rawDelivery) => {
          const delivery = withManualOrderNumber(rawDelivery, get().deliveries, new Date(now), reservedManualNumbers, manualNumberTag(), manualNumberLedger());
          if (delivery.order_id && delivery.order_id !== rawDelivery.order_id) reservedManualNumbers.push(delivery.order_id);
          const tail = routeTail.get(delivery.route_id) ?? -1;
          const head = routeHead.get(delivery.route_id) ?? 0;
          const nextIndex = nextRouteInsertionIndex(delivery.is_urgent?head:tail,Boolean(delivery.is_urgent));
          if (delivery.is_urgent) routeHead.set(delivery.route_id, nextIndex);
          else routeTail.set(delivery.route_id, nextIndex);
          const observedShift=delivery.source_system!=='dfl_site'?shiftForNewRecord(shiftSettings,delivery.created_at||delivery.createdAt||now,new Date(now)):undefined;
          return {
            ...delivery,
            ...(observedShift?{operational_shift_date:observedShift.date,operational_shift_opened_at:observedShift.openedAt}:{}),
            order_index: delivery.route_id||delivery.is_urgent ? nextIndex : delivery.order_index ?? nextIndex,
            order_locked: delivery.order_locked === true && !delivery.is_urgent,
            order_source: delivery.is_urgent ? 'manual' : delivery.order_source || 'smart',
            order_updated_at: delivery.order_updated_at || now,
            createdAt: delivery.createdAt || delivery.created_at || now,
            created_at: delivery.created_at || delivery.createdAt || now,
            updated_at: now,
          } as Delivery;
        });
        const confirmOnly=prepared.some(requiresConfirmedCreation);
        if(!confirmOnly)set((state) => ({ deliveries: [...prepared, ...state.deliveries] }));
        const batchReceipt = beginOperationalWrite('delivery', batchActorUid);
        try {
          const realRouteIds=[...new Set(prepared.filter(d=>isDeliveryFulfillment(d)&&d.route_id&&!isSyntheticOperationalRoute(d.route_id)).map(d=>d.route_id))];
          const membership=membershipReceipt();
        const observedRoutes=new Map(get().routes.map(r=>[r.id,r]));
          if (confirmOnly || realRouteIds.length || prepared.some((delivery) => Boolean(deliveryImportDocumentId(delivery) || delivery.customer_id || delivery.operational_shift_opened_at || delivery.drinks_catalog_links?.length))) {
            // Nenhum slot pode ser sobrescrito. A verificacao e o commit sao atomicos no Firestore.
            // A transacao le todos os docs ANTES de criar qualquer um.
            if (prepared.length > 250||prepared.length+prepared.filter(d=>d.selected_place).length+realRouteIds.length>500) throw new Error('Lote muito grande; separe em grupos menores.');
            await queueDeliveryDocuments(queueEntityWrite, prepared.map((delivery) => delivery.id), () => runTransaction(db, async (transaction) => {
              const refs = prepared.map((item) => doc(db, 'deliveries', item.id));
              const [previous] = await Promise.all([
                Promise.all(refs.map((ref) => transaction.get(ref))),
                assertActiveCustomerLinks(prepared.map(item => item.customer_id), async id => {
                  const snap = await transaction.get(doc(db, 'customers', id));
                  return snap.exists() ? {...snap.data(), id: snap.id} as Customer : undefined;
                }),
              ]);
              assertFreshRemoteImportIds(prepared.map((item) => item.id), previous.filter((snapshot) => snapshot.exists()).map((snapshot) => snapshot.id));
              if(prepared.some(d=>d.drinks_catalog_links?.length))await assertBeverageCatalogLinks(prepared.filter(d=>d.drinks_catalog_links?.length).map(d=>({raw:d.drinks||'',links:d.drinks_catalog_links!})),async id=>{
                const snap=await transaction.get(doc(db,'stock_products',id));return snap.exists()?{...snap.data(),id:snap.id} as StockProduct:undefined;
              });
              const remoteRoutes=await Promise.all(realRouteIds.map(id=>transaction.get(doc(db,'routes',id))));
              if(remoteRoutes.some(route=>!route.exists()||route.data()?.status!=='aberta'))throw Error('Uma rota do lote não está mais aberta. Atualize e revise os pedidos.');
              membership.reset();
            const memberRoutes=remoteRoutes.map(snap=>({...snap.data(),id:snap.id}) as Route);
              for(const route of memberRoutes)assertAssociationStartState(observedRoutes.get(route.id),route);
              if(batchShift&&prepared.some(d=>d.operational_shift_opened_at===batchShift.openedAt)){
                const settings=await transaction.get(doc(db,'store','store_settings'));
                assertSameOpenShift(batchShift,settings.data()||{},new Date(now));
              }
              const selectedPlaces=await Promise.all(prepared.filter(d=>d.selected_place).map(d=>prepareSelectedPlaceOrder(db,transaction,d)));
              if(!syncOwnerStillCurrent(batchActorUid,get().user?.uid))throw Error('A conta mudou. Reabra o lote.');
              for(const relation of selectedPlaces)if(relation)transaction.set(relation.ref,relation.link);
              for(const route of memberRoutes)transaction.update(doc(db,'routes',route.id),sanitizeForFirebase(membership.stage(route,nextEntityRevision(route.updated_at??null))));
              prepared.forEach((item, index) => transaction.set(refs[index], sanitizeForFirebase(item)));
            }));
          if(realRouteIds.length&&syncOwnerStillCurrent(batchActorUid,get().user?.uid)){
            try { set(state=>({routes:membership.apply(state.routes)})); }
            catch { void get().initData().catch(()=>undefined); }
          }
          } else {
            // Lotes comuns continuam usando batch + fila existentes.
            const batch = writeBatch(db);
            prepared.forEach((delivery) => batch.set(
              doc(db, 'deliveries', delivery.id),
              sanitizeForFirebase(delivery),
            ));
            await queueDeliveryDocuments(queueEntityWrite, prepared.map((delivery) => delivery.id), () => {
              if(!syncOwnerStillCurrent(batchActorUid,get().user?.uid))throw Error('A conta mudou. Reabra o lote.');
              return batch.commit();
            });
          }
          finishOperationalWrite(batchActorUid, batchReceipt, 'confirmed');
          recordActionLatency('delivery_write', Date.now() - r227BatchStartedAt, 'confirmed', prepared.length);
          if(confirmOnly&&syncOwnerStillCurrent(batchActorUid,get().user?.uid)){
            const current=get().deliveries;
            const confirmed=appendConfirmedCreations(current,prepared);
            // Zustand pode falhar ao persistir o cache depois do ACK. O documento
            // remoto continua confirmado; jamais reclassificar como escrita falha.
            try{if(confirmed!==current)set({deliveries:confirmed});}
            catch{toast.warning('Pedido confirmado no servidor; confira o cache deste aparelho.');}
          }
          const touchedRoutes = syncOwnerStillCurrent(batchActorUid,get().user?.uid)?Array.from(new Set(prepared.map((delivery) => delivery.route_id).filter(Boolean))):[];
          for (const touchedRouteId of touchedRoutes) {
            if(!syncOwnerStillCurrent(batchActorUid,get().user?.uid))break;
            // Não desfazer, no mesmo cadastro, a prioridade fixada de uma urgência.
            if (prepared.some((delivery) => delivery.route_id === touchedRouteId && delivery.is_urgent)) continue;
            try {
              await autoOrganizeLoadedRouteAfterInsert(
                touchedRouteId,
                get().deliveries,
                get().customers,
                get().storeSettings,
              );
            } catch (organizeError) {
              console.warn('Auto-organização do lote não aplicada:', organizeError);
            }
          }
        } catch (error) {
          finishOperationalWrite(batchActorUid, batchReceipt, 'failed');
          recordActionLatency('delivery_write', Date.now() - r227BatchStartedAt, 'failed', prepared.length);
          if(syncOwnerStillCurrent(batchActorUid,get().user?.uid))set((state) => ({ deliveries: confirmOnly?state.deliveries:rollbackAddedEntities(state.deliveries, prepared), syncError: true }));
          console.error('Erro ao adicionar pedidos em lote:', error);
          throw error;
        }
      },

      // R66: Firestore e a autoridade final. Nenhuma Delivery/Route duplicada e criada
      // pela Caixa. Em cancelamento ou confirmacao tardia a transacao e reavaliada.
      allocateSiteDelivery: async (deliveryId, target) => {
        if (deliveryMutationLocks.has(`site-allocate:${deliveryId}`)) throw new Error('Ja existe uma alocacao em andamento para este pedido.');
        deliveryMutationLocks.add(`site-allocate:${deliveryId}`);
        try {
          const initial = get();
          // A UI e o Store precisam negar uma identidade externa em colisao.
          // O Firestore continua sendo revalidado na transacao abaixo.
          const localCandidate = siteInboxProjection(initial.deliveries).rows.find(row => row.delivery.id === deliveryId);
          if (!localCandidate || localCandidate.state !== 'pronto' || localCandidate.duplicate) {
            throw new Error('Pedido ainda não liberado ou identidade duplicada. Sincronize e revise na Caixa.');
          }
          const chosenMotoboy = 'newRoute' in target ? initial.motoboys.find(item => item.id === target.newRoute.motoboyId && item.active) : null;
          if ('newRoute' in target && (!chosenMotoboy || !target.newRoute.name.trim())) throw new Error('Informe o nome da rota e um motoboy ativo.');
          const now = new Date();
          const nowIso = now.toISOString();
          const observedShift=currentOpenShift(initial.storeSettings,now);
          const operationDay=observedShift?.date||dateKey(now);
          const routeId = 'newRoute' in target
            ? `site-route-${now.getTime()}-${Math.random().toString(36).slice(2, 11)}`
            : target.routeId;
          if (!routeId || isSyntheticOperationalRoute(routeId)) throw new Error('Rota de destino invalida.');
          const deliveryRef = doc(db, 'deliveries', deliveryId);
          const routeRef = doc(db, 'routes', routeId);
          const membership=membershipReceipt();
      const saved = await runTransaction(db, async (transaction) => {
        membership.reset();
            const deliverySnap = await transaction.get(deliveryRef);
            const routeSnap = await transaction.get(routeRef);
            if(observedShift){
              const settings=await transaction.get(doc(db,'store','store_settings'));
              assertSameOpenShift(observedShift,settings.data()||{},now);
            }
            if (!deliverySnap.exists()) throw new Error('Pedido não encontrado no Firestore. Sincronize a Caixa.');
            const remoteDelivery = { ...deliverySnap.data(), id: deliverySnap.id } as Delivery;
            const onScreen=get().deliveries.find(d=>d.id===remoteDelivery.id);
            if(target.expectedUpdatedAt!==undefined)assertEntityRevision(remoteDelivery,revisionAfterSiteNotices(onScreen,remoteDelivery,target.expectedUpdatedAt));
            let route: Route;
            if ('newRoute' in target) {
              if (routeSnap.exists()) throw new Error('Identificador de rota já utilizado. Tente novamente.');
              route = { id: routeId, name: target.newRoute.name.trim(), status: 'aberta',
                motoboy_id: chosenMotoboy!.id, motoboy_name: chosenMotoboy!.name,
                change_money: 0, drinks_summary: '', created_at: nowIso,
                operational_date: operationDay, updated_at: nowIso };
            } else {
              if (!routeSnap.exists()) throw new Error('A rota selecionada não existe mais.');
              route = { ...routeSnap.data(), id: routeSnap.id } as Route;
            }
            // R171: conversao de reserva exige CAS remoto no mesmo transaction.
            // Alocacoes comuns (sem expectedPlannedRouteId) preservam o fluxo atual.
            if (target.expectedPlannedRouteId !== undefined) {
              const expected = target.expectedPlannedRouteId.trim();
              if (!expected || expected !== routeId || remoteDelivery.planned_route_id?.trim() !== expected) {
                throw new Error('A reserva mudou no servidor. Sincronize e confira antes de confirmar.');
              }
            }
            // Endereco revisado no mesmo ato de alocacao tambem pode
            // corrigir pedido recebido sem rua completa, sem criar clone.
            assertSiteRouteAllocation({
              ...remoteDelivery,
              address_string: target.operational?.address_string?.trim() || remoteDelivery.address_string,
            }, route, now.getTime(),operationDay);
            // Uma única transação conserva o ID, status e autoridade comercial.
            // Alterações operacionais explícitas não criam outro pedido.
            const draft = target.operational;
            const targetPending=initial.deliveries.filter(d=>d.route_id===routeId&&d.id!==deliveryId&&!d.completed&&!isCancelledSiteDelivery(d));
            const targetTail=targetPending.reduce((tail,d)=>Math.max(tail,routeSequenceValue(d)),-1);
            const patch: Record<string, unknown> = {};
            Object.assign(patch,{order_index:nextRouteInsertionIndex(targetTail),order_locked:false,order_source:'smart',order_updated_at:nowIso});
            if (draft) {
              if (typeof draft.address_string === 'string') {
                if (!draft.address_string.trim()) throw new Error('Informe o endereço antes da alocação.');
                patch.address_string = draft.address_string.trim();
              }
              if (typeof draft.phone === 'string') patch.phone = draft.phone.trim();
              if (typeof draft.observation === 'string') patch.observation = draft.observation.trim();
              if (draft.payment_method !== undefined) {
                if(remoteDelivery.site_payment_confirmed_at&&draft.payment_method!==remoteDelivery.payment_method)throw Error('Pagamento confirmado no Site. Confira a conciliação antes de alterar.');
                if (!['dinheiro','pix','cartao','cartao_credito','cartao_debito'].includes(draft.payment_method||'')) throw new Error('Pagamento operacional inválido.');
                patch.payment_method = draft.payment_method;
                patch.payment_state = paymentStateForInput(draft.payment_method, Boolean(remoteDelivery.is_paid));
                patch.site_operational_payment_override = true;
              }
            }
            if (target.expectedPlannedRouteId !== undefined) Object.assign(patch, { planned_route_id: null, planned_route_at: null });
            transaction.update(deliveryRef, { route_id: routeId, ...patch, updated_at: nowIso });
            if ('newRoute' in target) transaction.set(routeRef, sanitizeForFirebase(route));
            else transaction.update(routeRef,sanitizeForFirebase(membership.stage(route,nextEntityRevision(route.updated_at??null))));
            return { remoteDelivery, route, operational: patch };
          });
          set(state => ({
            routes: initial.user?.uid!==state.user?.uid?state.routes:'newRoute' in target && !state.routes.some(item => item.id === routeId)
              ? [saved.route, ...state.routes] : membership.apply(state.routes),
            deliveries: state.deliveries.map(item => item.id === deliveryId
              ? { ...item, ...saved.operational, route_id: routeId, ...(target.expectedPlannedRouteId !== undefined ? { planned_route_id: null, planned_route_at: null } : {}), updated_at: nowIso } as Delivery : item),
          }));
          return routeId;
        } finally {
          deliveryMutationLocks.delete(`site-allocate:${deliveryId}`);
        }
      },

      // P12 — atômico por parada e documento, sem sucesso otimista e sem alterar pagamentos dos irmãos.
      moveRouteStop: async (deliveryId, destinationId, memberIds, selectedPatch,expectedUpdatedAt) => {
        const actorUid = get().user?.uid;
        if (!isSuperadminUid(actorUid)) throw new Error('Somente o proprietário pode reatribuir paradas entre rotas.');
        const ids = [...new Set(memberIds)].sort();
        if (!ids.length || ids.length > 30 || !ids.includes(deliveryId)) throw new Error('Seleção inválida da parada física.');
        const state = get();
        const locals = ids.map(id => state.deliveries.find(d => d.id === id));
        if (locals.some(d => !d)) throw new Error('Pedidos não carregados. Sincronize e confira a parada.');
        const selected = locals.find(d => d?.id === deliveryId)!;
        assertEntityRevision(selected,expectedUpdatedAt);
        const sourceId = selected.route_id;
        if (!sourceId || isSyntheticOperationalRoute(sourceId)) throw new Error('Selecione uma rota operacional real.');
        const from = state.routes.find(r => r.id === sourceId);
        const to = destinationId ? state.routes.find(r => r.id === destinationId) : null;
        if (!from) throw new Error('Rota de origem ausente. Sincronize.');
        assertRouteStopTransfer({
          selectedId: deliveryId, members: locals as Delivery[],
          allSource: state.deliveries.filter(d => d.route_id === sourceId),
          from, to: to || null, destinationId, selectedPatch,
        });
        if (to && routeStartedAt(to) && (locals as Delivery[]).some(isSitePixAwaitingAdvance)) throw new Error(SITE_PIX_HOLD_MESSAGE);
        const lockKey = `p12:stop:${sourceId}:${deliveryStopKey(selected)}`;
        if (deliveryMutationLocks.has(lockKey)) throw new Error('Essa parada já está sendo transferida.');
        deliveryMutationLocks.add(lockKey);
        const nowIso = new Date().toISOString();
        const operationId = `route-transfer:${deliveryId}:${nowIso}:${Math.random().toString(36).slice(2,10)}`;
        const event: StopTransferAudit = {
          operation_id: operationId, at: nowIso, actor_uid: actorUid!,
          from_route_id: sourceId, to_route_id: destinationId, group_size: ids.length,
        };
        try {
          const membership=membershipReceipt();
        const changed = await queueDeliveryDocuments(queueEntityWrite, ids, () =>
            runTransaction(db, async transaction => {
              membership.reset();
            const fromRef = doc(db, 'routes', sourceId);
              const toRef = destinationId ? doc(db, 'routes', destinationId) : null;
              const refs = ids.map(id => doc(db, 'deliveries', id));
              // Todas as leituras antes de qualquer gravação: CAS entre aparelhos.
              const [[fromSnap, toSnap], snapshots] = await Promise.all([
                Promise.all([transaction.get(fromRef), toRef ? transaction.get(toRef) : Promise.resolve(null)]),
                Promise.all(refs.map(ref => transaction.get(ref))),
                assertActiveCustomerLinks([selectedPatch?.customer_id !== selected.customer_id ? selectedPatch?.customer_id : undefined], async id => {
                  const snap = await transaction.get(doc(db, 'customers', id));
                  return snap.exists() ? {...snap.data(), id: snap.id} as Customer : undefined;
                }),
              ]);
              const remoteFrom = fromSnap.exists() ? { ...fromSnap.data(), id: sourceId } as Route : null;
              const remoteTo = toSnap?.exists() ? { ...toSnap.data(), id: destinationId } as Route : null;
              if (!remoteFrom) throw new Error('A rota de origem foi removida. Sincronize.');
              if (destinationId && !remoteTo) throw new Error('Rota de destino removida. Sincronize.');
              assertAssociationStartState(from,remoteFrom);if(remoteTo)assertAssociationStartState(to,remoteTo);
              const remotes = snapshots.map(s => s.exists() ? { ...s.data(), id: s.id } as Delivery : null);
              if (remotes.some(d => !d)) throw new Error('Um pedido desapareceu do servidor. Sincronize.');
              if (transferAlreadyApplied(remotes as Delivery[], operationId, destinationId)) return new Map((remotes as Delivery[]).map(d => [d.id, d]));
              assertRouteStopTransfer({
                selectedId: deliveryId, members: remotes as Delivery[],
                allSource: remotes as Delivery[], from: remoteFrom, to: remoteTo,
                destinationId, selectedPatch,
              });
              const remoteSelected=remotes.find(d=>d?.id===deliveryId)!;
              if(selectedPatch?.drinks_catalog_links!==undefined)await assertBeverageCatalogLinks([{raw:selectedPatch.drinks??remoteSelected.drinks??'',links:selectedPatch.drinks_catalog_links,previous:remoteSelected.drinks_catalog_links}],async id=>{
                const snap=await transaction.get(doc(db,'stock_products',id));return snap.exists()?{...snap.data(),id:snap.id} as StockProduct:undefined;
              });
              const savedById = new Map<string,Delivery>();
              const targetPending = state.deliveries.filter(d => d.route_id === destinationId && !d.completed&&!isCancelledSiteDelivery(d));
              const indices = targetPending.map(routeSequenceValue);
              const baseIndex = nextRouteInsertionIndex(indices.length?Math.max(...indices):-1);
              for (let index = 0; index < ids.length; index++) {
                const remote = remotes[index] as Delivery;
                const local = locals[index] as Delivery;
                if(local.id===deliveryId)assertEntityRevision(remote,revisionAfterSiteNotices(local,remote,expectedUpdatedAt));
                assertRemoteDeliveryTransition(local, remote, { route_id: destinationId }, remoteTo, Boolean(destinationId));
                const patch = {
                  ...(remote.id === deliveryId ? selectedPatch : {}),
                  route_id: destinationId,
                  // Apenas dados logísticos nas entregas irmãs.
                  order_index: destinationId ? baseIndex + index : remote.order_index,
                  order_source: 'manual' as const,
                  order_locked: false,
                  order_updated_at: nowIso,
                  updated_at: nowIso,
                  route_transfer_audit: appendRouteTransferAudit(remote.route_transfer_audit, event),
                };
                transaction.update(refs[index], sanitizeForFirebase(patch));
                savedById.set(remote.id, { ...remote, ...patch } as Delivery);
              }
              // Every membership change contends on the route, even before readiness exists.
              for (const [ref, route] of ([[fromRef, remoteFrom],[toRef, remoteTo]] as const)) {
                if (!ref || !route) continue;
                transaction.update(ref,sanitizeForFirebase(membership.stage(route,nextEntityRevision(route.updated_at??null))));
              }
              return savedById;
            }));
          // UI só muda após confirmação do servidor. Sem estados fantasmas offline.
          set(prev => ({
            deliveries: prev.deliveries.map(d => changed.get(d.id) || d),
            routes: syncOwnerStillCurrent(actorUid,prev.user?.uid)?membership.apply(prev.routes):prev.routes,
          }));
          // Reconciliar cada rota ativa uma vez; não é envio automático de WhatsApp.
          for (const routeId of [...new Set([sourceId, destinationId].filter(Boolean))]) {
            const route = get().routes.find(r => r.id === routeId);
            if (!route || !routeStartedAt(route)) continue;
            void kickSiteRoute(routeId, { reason: 'manual_recovery', maxAttempts: 2 })
              .catch(err => { console.warn('P12: rota salva, reconciliação Site pendente:', routeId, err);
                set({ syncError: true });
                toast.warning('Parada salva. Sincronização do Site pendente — confira na rota.');
              });
          }
          return changed.size;
        } catch (error) {
          set({ syncError: true });
          throw error;
        } finally {
          deliveryMutationLocks.delete(lockKey);
        }
      },

      updateDelivery: async (id, updatedData, linkedContactPatch,expectedUpdatedAt) => {
        const state = get();
        const deliveryToUpdate = state.deliveries.find((d) => d.id === id);
        if (!deliveryToUpdate) throw new Error('Entrega não encontrada.');
        assertPreparationReviewTransition(deliveryToUpdate,updatedData);
        if(updatedData.completion_operation_id!==undefined)throw Error('A identidade da conclusão é gerenciada pela operação.');
        // Pedido de plataforma convertido para Loja recebe número manual próprio (nunca o código da plataforma).
        // Pedidos Loja já existentes nunca são renumerados.
        if(updatedData.origin==='loja'&&deliveryToUpdate.origin!=='loja'){
          const converted={...deliveryToUpdate,...updatedData,order_id:updatedData.order_id};
          if(needsManualOrderNumber(converted))updatedData={...updatedData,order_id:withManualOrderNumber(converted,state.deliveries.filter(item=>item.id!==id),new Date(),[],manualNumberTag(),manualNumberLedger()).order_id};
        }
        const simpleSiteCompletion=deliveryToUpdate.source_system==='dfl_site'&&updatedData.completed===true&&
          expectedUpdatedAt===undefined&&!linkedContactPatch&&Object.keys(updatedData).every(k=>k==='completed'||k==='confirmation_code');
        if(simpleSiteCompletion&&deliveryToUpdate.completed===true)throw Error('Pedido já consta concluído. Confira o histórico; nenhuma nova baixa foi enviada.');
        assertEntityRevision(deliveryToUpdate,expectedUpdatedAt);
        const correcting=updatedData.classification_correction!==undefined&&updatedData.classification_correction!==deliveryToUpdate.classification_correction;
        if(correcting)assertClassificationPatch(deliveryToUpdate,updatedData);
        // Quem entrega não autoriza nem impede recebimento direto: manda a autoridade registrada.
        // Preserve historical evidence when editing an already platform order, including old imports.
        const wasPlatform=isPlatformManagedPayment(deliveryToUpdate);
        const nextPlatform=isPlatformManagedPayment({...deliveryToUpdate,...updatedData});
        if(!newFinancialEncoding(deliveryToUpdate)&&newFinancialEncoding({...deliveryToUpdate,...updatedData}))await assertNewFinancialEncodingAuthorized();
        if(correcting){
          // Já conferida acima: quem recebeu e a situação permanecem, só muda a forma de registrar.
        }else if(nextPlatform){
          if(wasPlatform){
            for(const field of ['is_paid','payment_method','payment_state','payment_splits','change_for','pix_confirmation_notify_requested'] as const){
              if(updatedData[field]!==undefined&&!sameData(updatedData[field],deliveryToUpdate[field])&&
                !isCanonicalPlatformEncoding(deliveryToUpdate,{...deliveryToUpdate,...updatedData}))throw Error('O recebimento deste pedido pertence à plataforma.');
            }
          }else if(!isCanonicalPlatformEncoding(deliveryToUpdate,{...deliveryToUpdate,...updatedData})||updatedData.payment_method!==null||updatedData.payment_splits?.length||Number(updatedData.change_for)>0||
            !canMoveReceiptToPlatform(deliveryToUpdate,updatedData.receipt_correction)){
            throw Error('Concilie os dados financeiros antes de alterar a responsabilidade.');
          }
        }else if(wasPlatform&&(updatedData.payment_method==null||updatedData.payment_state==='platform_managed')){
          throw Error('Informe uma forma de pagamento real para o recebimento pela loja.');
        }

        // Cancelado é somente leitura; a única mudança aceita é registrar o estorno que ficou pendente (DS23).
        const settlesCancellation = Boolean(deliveryToUpdate.order_cancellation) && Object.keys(updatedData).join() === 'order_cancellation';
        if (isCancelledSiteDelivery(deliveryToUpdate) && !settlesCancellation) {
          throw new Error(
            'Pedido cancelado: alterações operacionais bloqueadas. O histórico comercial deve ser preservado.',
          );
        }
        // Divisão de pagamento sempre fecha com o valor cobrado: uma divisão divergente some do caixa da rota e do acerto.
        if(updatedData.customer_charge!==undefined||updatedData.value!==undefined||updatedData.payment_splits!==undefined){
          const merged={...deliveryToUpdate,...updatedData};
          const nextSplit=deliverySplitStatus(merged),previousSplit=deliverySplitStatus(deliveryToUpdate);
          if(nextSplit&&!nextSplit.valid&&(!previousSplit||previousSplit.valid))throw Error('A divisão do pagamento não fecha com o valor cobrado. Ajuste as parcelas antes de salvar.');
        }

        const nextRouteId =
          updatedData.route_id !== undefined
            ? updatedData.route_id
            : deliveryToUpdate.route_id;
        const routeChanged = nextRouteId !== deliveryToUpdate.route_id;
        const isReturning = Boolean(updatedData.return_to_store && !deliveryToUpdate.return_to_store);
        if (isReturning) {
          const currentRoute = state.routes.find(r => r.id === deliveryToUpdate.route_id);
          const returning = updatedData.return_to_store!;
          if (deliveryToUpdate.completed || isAwaitingRedelivery(deliveryToUpdate) || !currentRoute || currentRoute.status !== 'aberta' || !routeStartedAt(currentRoute) ||
              returning.route_id !== deliveryToUpdate.route_id || !updatedData.delivery_attempts?.some(a => a.id === returning.attempt_id)) {
            throw new Error('Retorno exige tentativa fisica na rota iniciada e ainda pendente.');
          }
        }

        if (routeChanged && deliveryToUpdate.completed === true && !correcting) {
          throw new Error(
            'Desfaça a baixa antes de mover uma entrega concluída para outra rota.',
          );
        }

        if (routeChanged && updatedData.completed === true) {
          throw new Error(
            'Mova a entrega primeiro e dê baixa somente depois, já na rota correta.',
          );
        }

        if (routeChanged && nextRouteId) {
          const targetRoute = state.routes.find((route) => route.id === nextRouteId);
          if (!targetRoute) {
            throw new Error('A rota de destino não existe.');
          }
          if (routeStartedAt(targetRoute) && !correcting && isSitePixAwaitingAdvance({ ...deliveryToUpdate, ...updatedData })) {
            throw new Error(SITE_PIX_HOLD_MESSAGE);
          }
          if (targetRoute.status !== 'aberta' && !correcting) {
            throw new Error('A rota de destino precisa estar aberta.');
          }

          const deliveryKey = deliveryOperationalDateKey(deliveryToUpdate);
          const targetRouteKey = routeOperationalDateKey(targetRoute);
          if (
            !targetRouteKey ||
            (!isAwaitingRedelivery(deliveryToUpdate) && (!deliveryKey || deliveryKey !== targetRouteKey))
          ) {
            throw new Error(
              'A rota de destino precisa ser do mesmo dia operacional da entrega.',
            );
          }
        }

        const previousRouteId = deliveryToUpdate.route_id;

        // Retirada e balcão: entregar ao cliente é a saída; Pix antecipado precisa estar confirmado.
        if (updatedData.completed === true && deliveryToUpdate.completed !== true && updatedData.is_paid !== true &&
            (deliveryToUpdate.fulfillment_mode === 'pickup' || deliveryToUpdate.fulfillment_mode === 'counter') &&
            isSitePixAwaitingAdvance({ ...deliveryToUpdate, ...updatedData, completed: false })) {
          throw new Error(SITE_PIX_HOLD_MESSAGE);
        }

        const now = new Date().toISOString();
        let confirmingSitePix=deliveryToUpdate.source_system==='dfl_site'&&updatedData.is_paid===true&&
          deliveryToUpdate.is_paid!==true&&(updatedData.payment_method??deliveryToUpdate.payment_method)==='pix'&&
          !(updatedData.payment_splits??deliveryToUpdate.payment_splits)?.length;
        const confirmingManualPix=isManualPixConfirmationTransition(deliveryToUpdate,updatedData);
        if(updatedData.site_cash_pix_conversion_v1!==undefined||updatedData.site_cash_pix_ack_event_id!==undefined)throw Error('A prova financeira é gerenciada pelo contrato de integração.');
        const convertingSiteCashToPix=confirmingSitePix&&!sitePixCommerciallyCompatible(deliveryToUpdate)&&updatedData.payment_method==='pix'&&siteCashPixConversionEligible(deliveryToUpdate);
        if(confirmingSitePix&&!sitePixCommerciallyCompatible(deliveryToUpdate)&&!convertingSiteCashToPix)throw Error('O pedido do Site precisa ter a mudança para Pix conciliada na origem antes da confirmação.');
        const siteCashProof=convertingSiteCashToPix?buildSiteCashPixProof(deliveryToUpdate,now):undefined;
        if(siteCashProof){
          if(process.env.NEXT_PUBLIC_DFL_SITE_CASH_PIX_V1_ENABLED!=='true'||!await import('@/lib/integration/client/r76KitchenKick').then(m=>m.canConvertSiteCashPix()))throw Error('A conversão financeira integrada ainda não está habilitada.');
          if(Math.round(Number(updatedData.customer_charge??deliveryToUpdate.customer_charge??deliveryToUpdate.value)*100)!==siteCashProof.amount_cents||Math.round(Number(updatedData.value??deliveryToUpdate.value)*100)!==siteCashProof.amount_cents||
            (updatedData.fulfillment_mode??deliveryToUpdate.fulfillment_mode)!==deliveryToUpdate.fulfillment_mode)throw Error('Concilie o valor e a modalidade antes da conversão Pix.');
        }
        if(deliveryToUpdate.site_cash_pix_conversion_v1&&(
           Math.round(Number(updatedData.customer_charge??deliveryToUpdate.customer_charge??deliveryToUpdate.value)*100)!==deliveryToUpdate.site_cash_pix_conversion_v1.amount_cents||
           Math.round(Number(updatedData.value??deliveryToUpdate.value)*100)!==deliveryToUpdate.site_cash_pix_conversion_v1.amount_cents||
           (updatedData.fulfillment_mode??deliveryToUpdate.fulfillment_mode)!==deliveryToUpdate.fulfillment_mode))throw Error('O valor de um Pix convertido exige conciliação financeira.');
        const convertingCashToPix=deliveryToUpdate.payment_method==='dinheiro'&&updatedData.payment_method==='pix'&&updatedData.is_paid===true;
        // A baixa automática da conclusão não é confirmação explícita: a forma ainda pode ser corrigida.
        if(convertingCashToPix&&((deliveryToUpdate.is_paid===true&&!deliveryToUpdate.completion_receipt_at)||(deliveryToUpdate.payment_state==='paid'&&!deliveryToUpdate.completion_receipt_at)||deliveryToUpdate.payment_splits?.length||deliveryToUpdate.manual_pix_confirmed_at||deliveryToUpdate.site_payment_confirmed_at))throw Error('Pagamento anterior registrado. Concilie antes de alterar a forma.');
        // EF02: concluir registra o recebimento direto (abaixo); avisos de Pix continuam só por confirmação explícita.
        if(deliveryToUpdate.site_payment_confirmed_at&&(updatedData.is_paid===false||
          (updatedData.payment_method!==undefined&&updatedData.payment_method!=='pix')))
          throw new Error('Pix confirmado pelo contrato de integração. Reversão exige conciliação financeira.');
        const isCompleting = updatedData.completed === true && deliveryToUpdate.completed !== true;
        const completionAttempt=simpleSiteCompletion&&isCompleting?newCriticalAttemptId():null;
        const isReopening = updatedData.completed === false && deliveryToUpdate.completed === true;
        const urgencyChanged =
          updatedData.is_urgent !== undefined &&
          updatedData.is_urgent !== deliveryToUpdate.is_urgent;
        const targetRoutePending = routeChanged && nextRouteId
          ? state.deliveries.filter((item) => item.id !== id && item.route_id === nextRouteId && !item.completed)
          : [];
        const targetIndexes = targetRoutePending
           .filter(item=>!isCancelledSiteDelivery(item)).map(routeSequenceValue);
        const movedOrderIndex = routeChanged && nextRouteId
          ? updatedData.is_urgent
            ? nextRouteInsertionIndex(targetIndexes.length?Math.min(...targetIndexes):0,true)
            : nextRouteInsertionIndex(targetIndexes.length?Math.max(...targetIndexes):-1)
          : undefined;

        if (isCompleting && isDeliveryFulfillment(deliveryToUpdate) &&
            (Boolean(deliveryToUpdate.redispatch) || !(!routeChanged && concludesOnSiteDeparture(deliveryToUpdate, state.routes.find(route => route.id === deliveryToUpdate.route_id))))) {
          const operationalRouteId = nextRouteId?.trim();

          if (!operationalRouteId || isSyntheticOperationalRoute(operationalRouteId)) {
            throw new Error(
              'Vincule esta entrega a uma rota real antes de dar baixa.',
            );
          }

          const operationalRoute = state.routes.find(
            (route) => route.id === operationalRouteId,
          );

          if (!operationalRoute) {
            throw new Error(
              'A rota desta entrega não existe mais. Corrija o vínculo antes de dar baixa.',
            );
          }

          if (operationalRoute.status !== 'aberta') {
            throw new Error(
              'A baixa só pode ser feita enquanto a rota operacional estiver aberta.',
            );
          }

          if (!routeStartedAt(operationalRoute)) {
            throw new Error(
              'Inicie a rota antes de dar baixa nesta entrega.',
            );
          }
          // F06: segunda tentativa (após retorno) exige checklist confirmado para esta saída.
          if (deliveryToUpdate.redispatch && (!operationalRoute.departure_ready_at || !operationalRoute.departure_ready_signature)) {
            throw new Error(
              'Confira o checklist da rota antes de concluir esta segunda tentativa.',
            );
          }
        }

        const urgentPlacementNeeded = Boolean(
          nextRouteId && !deliveryToUpdate.completed &&
          (routeChanged || urgencyChanged) &&
          (updatedData.is_urgent ?? deliveryToUpdate.is_urgent),
        );
        const urgentIndices = urgentPlacementNeeded
          ? state.deliveries
              .filter((item) => item.id !== id && item.route_id === nextRouteId && !item.completed)
              .map((item) => item.order_index)
              .filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
          : [];
        const urgentTopIndex = urgentIndices.length ? Math.min(...urgentIndices) - 1 : -1;
        // Reopening or editing an already projected native order must request
        // a fresh projection, not replay an old snapshot. Preserve route-close timing.
        const nativeAnalyticsRelevantEdit=(['value','customer_charge','payment_method','origin','fulfillment_mode'] as const)
          .some(key=>updatedData[key]!==undefined&&updatedData[key]!==deliveryToUpdate[key]);
        const nativeAnalyticsRefresh=deliveryToUpdate.source_system!=='dfl_site'&&(
          isReopening||(isCompleting&&!isDeliveryFulfillment(deliveryToUpdate))||
          (!isCompleting&&deliveryToUpdate.completed===true&&nativeAnalyticsRelevantEdit&&
            (deliveryToUpdate.analytics_sync_pending===true||!!deliveryToUpdate.analytics_synced_at||
              !isDeliveryFulfillment(deliveryToUpdate)||state.routes.some(route=>route.id===deliveryToUpdate.route_id&&route.status==='fechada')))
        );
        if (completionBlockedByReturn(deliveryToUpdate, updatedData)) {
          throw new Error(RETURN_BLOCK_MESSAGE);
        }
        if (deliveryToUpdate.redelivery_closure && (routeChanged || updatedData.return_to_store === null || updatedData.completed === true)) {
          throw new Error('Este retorno foi encerrado. Crie um novo pedido se houver outra entrega.');
        }
        if (deliveryToUpdate.return_to_store && redispatchNeedsAcceptance(deliveryToUpdate) &&
            (updatedData.return_to_store === null || (routeChanged && isAwaitingRedelivery(deliveryToUpdate)))) {
          throw new Error('O cliente ainda não aceitou a taxa da nova tentativa. Aguarde o aceite ou dispense a taxa.');
        }
        // Recebimento posterior: só na conclusão, para o cliente autorizado; depois, só recebimentos o alteram.
        const agreeingLater=Boolean(updatedData.deferred_payment)&&!deliveryToUpdate.deferred_payment;
        if(deliveryToUpdate.deferred_payment){
          const open=balanceCents(deliveryToUpdate);
          if(updatedData.customer_id!==undefined&&updatedData.customer_id!==deliveryToUpdate.customer_id&&updatedData.classification_correction===undefined)throw Error('Este pedido tem valor combinado com o cliente. Registre o recebimento antes de trocar o cadastro.');
          const charge=updatedData.customer_charge??updatedData.value;
          if(charge!==undefined&&Math.round(Number(charge)*100)<receivedCents(deliveryToUpdate))throw Error('O valor ficaria menor que o já recebido deste pedido.');
          if(updatedData.is_paid===false&&!open)throw Error('Este pedido já teve o recebimento registrado na ficha do cliente.');
          if(updatedData.deferred_payment&&updatedData.deferred_payment.receipts.length<deliveryToUpdate.deferred_payment.receipts.length)throw Error('Recebimentos registrados não podem ser apagados.');
        }
        const exceptionalLimit=agreeingLater&&Boolean(updatedData.deferred_payment?.limit_override);
        if(agreeingLater){
          const owner=state.customers.find(item=>item.id===deliveryToUpdate.customer_id);
          if(!isSuperadminUid(state.user?.uid)||!(updatedData.completed===true&&deliveryToUpdate.completed!==true)||!canReceiveLater(owner,deliveryToUpdate))
            throw Error('Receber depois não está liberado para este pedido.');
          updatedData={...updatedData,is_paid:false,payment_state:'pending',deferred_payment:newDeferredPayment(owner!.id,state.user!.uid,now)};
        }
        const completingNow=updatedData.completed===true&&deliveryToUpdate.completed!==true;
        const autoReceipt=completingNow?completionReceiptPatch({...deliveryToUpdate,...updatedData},now):null;
        // Regra soberana do Pix: na entrega, a própria baixa confirma o recebimento e o Site é avisado.
        if(autoReceipt&&sitePixConfirmedByCompletion({...deliveryToUpdate,...updatedData}))confirmingSitePix=true;
        const undoingAutoReceipt=updatedData.completed===false&&deliveryToUpdate.completed===true&&Boolean(deliveryToUpdate.completion_receipt_at)&&
          !deliveryToUpdate.manual_pix_confirmed_at&&!deliveryToUpdate.site_payment_confirmed_at;
        const clearingAutoReceipt=undoingAutoReceipt||(updatedData.is_paid===false&&Boolean(deliveryToUpdate.completion_receipt_at));
        const dataWithTimestamp: Partial<Delivery> = {
          ...updatedData,
          ...(autoReceipt??{}),
          ...(undoingAutoReceipt?{is_paid:false,payment_state:paymentStateForInput(deliveryToUpdate.payment_method||'pix',false,deliveryToUpdate.fulfillment_mode==='external_delivery')}:{}),
          ...(clearingAutoReceipt?{completion_receipt_at:undefined}:{}),
          // Confirmar o recebimento por outro caminho quita o saldo com registro, nunca em silêncio.
          ...(deliveryToUpdate.deferred_payment&&updatedData.is_paid===true&&updatedData.deferred_payment===undefined&&balanceCents(deliveryToUpdate)>0
            ? applyReceipt(deliveryToUpdate,{id:'full-'+deliveryToUpdate.id+'-'+deliveryToUpdate.deferred_payment.receipts.length,cents:balanceCents(deliveryToUpdate),at:now,actor_uid:state.user?.uid||''})??{}
            : {}),
          // Reaberto sem nenhum recebimento: o combinado é desfeito junto com a conclusão.
          ...(updatedData.completed===false&&deliveryToUpdate.deferred_payment&&!deliveryToUpdate.deferred_payment.receipts.length?{deferred_payment:undefined,is_paid:false}:{}),
          ...(confirmingSitePix?{site_payment_confirmed_at:now,payment_state:'paid' as const}:{}),
          ...(confirmingManualPix?{manual_pix_confirmed_at:now,payment_state:'paid' as const}:{}),
          ...(siteCashProof?{site_cash_pix_conversion_v1:siteCashProof}:{}),
          ...(convertingCashToPix?{change_for:undefined}:{}),
          ...(routeChanged && isAwaitingRedelivery(deliveryToUpdate) ? {return_to_store:null} : {}),
          ...(deliveryToUpdate.return_to_store && (updatedData.return_to_store === null || (routeChanged && isAwaitingRedelivery(deliveryToUpdate)))
            ? {redispatch:{after_attempt_id:deliveryToUpdate.return_to_store.attempt_id,at:now}} : {}),
          ...(routeChanged && nextRouteId
            ? {
                order_index: movedOrderIndex,
                order_locked: false,
                order_source: 'smart' as const,
                order_updated_at: now,
              }
            : {}),
          ...(urgentPlacementNeeded
            ? {
                order_index: urgentTopIndex,
                order_locked: false,
                order_source: 'manual' as const,
                order_updated_at: now,
              }
            : {}),
          // Ao retirar urgencia, retirar tambem a fixacao herdada da prioridade.
          ...(urgencyChanged && updatedData.is_urgent === false
            ? { order_locked: false, order_updated_at: now }
            : {}),
          ...(isCompleting ? { completed_at: now } : {}),
          ...(completionAttempt ? {completion_operation_id:completionAttempt} : {}),
          ...(isCompleting && deliveryToUpdate.source_system === 'dfl_site' && deliveryToUpdate.external_order_id
            ? {operational_completion_source:'dfl_entregas' as const,site_completion_sync_pending:true}
            : {}),
          ...(isReopening && deliveryToUpdate.source_system === 'dfl_site' ? {site_completion_sync_pending:false} : {}),
          ...(nativeAnalyticsRefresh
            ? { analytics_sync_pending: true, analytics_sync_requested_at: now }
            : {}),
          updated_at: now,
        };
        const customer = deliveryToUpdate.customer_id
          ? state.customers.find((item) => item.id === deliveryToUpdate.customer_id)
          : undefined;

        const nextDelivery = { ...deliveryToUpdate, ...dataWithTimestamp } as Delivery;
        if (isReopening) {
          delete nextDelivery.completed_at;
          delete nextDelivery.completion_operation_id;
          if(nextDelivery.source_system==='dfl_site')delete nextDelivery.operational_completion_source;
        }

        if(linkedContactPatch&&(!customer||customer.id!==linkedContactPatch.id||nextDelivery.customer_id!==customer.id))throw Error('Contato não pertence ao cliente vinculado.');
        const contactChanged=updatedData.manual_contact_revision!==undefined&&updatedData.manual_contact_revision!==deliveryToUpdate.manual_contact_revision;
        const pixRecord=confirmingSitePix?await buildAtomicSitePixRecord(nextDelivery,now):confirmingManualPix?buildAtomicManualPixRecord(nextDelivery,now):null;
        let updatedCustomerData: Partial<Customer> | undefined=linkedContactPatch?{...linkedContactPatch.next,updated_at:now}:undefined;
        if ((isCompleting || isReopening) && customer) {
          const completedForCustomer = state.deliveries
            .map((item) => item.id === id ? nextDelivery : item)
            .filter((item) => item.customer_id === customer.id && item.completed === true);
          updatedCustomerData = {
            ...updatedCustomerData,
            orderCount: completedForCustomer.length,
            totalSpent: completedForCustomer.reduce(
              (total, item) => total + deliveryCustomerCharge(item),
              0,
            ),
            updated_at: now,
          };
        }
        if (customer && updatedData.confirmation_code) {
          updatedCustomerData = {
            ...updatedCustomerData,
            last_confirmation_code: updatedData.confirmation_code,
            updated_at: now,
          };
        }

        const optimisticCustomer: Customer | undefined = updatedCustomerData && customer
          ? { ...customer, ...updatedCustomerData }
          : undefined;
        // Decisão sobre retorno só aparece como feita depois da resposta do servidor:
        // outro aparelho pode ter decidido antes e a conexão pode falhar.
        const awaitsServer = updatedData.redelivery_request !== undefined || updatedData.redelivery_closure !== undefined ||
          (updatedData.return_to_store === null && Boolean(deliveryToUpdate.return_to_store));
        if (!awaitsServer) set((current) => ({
          deliveries: current.deliveries.map((d) => d.id === id ? nextDelivery : d),
          customers: optimisticCustomer
            ? current.customers.map((item) => item.id === optimisticCustomer.id ? optimisticCustomer : item)
            : current.customers,
        }));

        let deliveryCommitCompleted = false;
        let customerProjectionApplied=true;
        let recoveredCompletion:Delivery|undefined;
        let recoveredCustomer:Customer|null|undefined;
        const completionReceipt=completionAttempt?beginOperationalWrite('delivery_completion',state.user?.uid):null;
        const conflictSnapshot:{delivery?:Delivery;notices?:Partial<Delivery>}={};
        const customerLinkChanged = updatedData.customer_id !== undefined && updatedData.customer_id !== deliveryToUpdate.customer_id;
        const criticalOperation = (deliveryToUpdate.source_system==='dfl_site'&&!isLocalSafeSitePatch(updatedData)) || isCompleting || isReopening || routeChanged || isReturning || contactChanged || Boolean(linkedContactPatch) || confirmingSitePix || confirmingManualPix || convertingCashToPix || expectedUpdatedAt!==undefined || customerLinkChanged || updatedData.drinks_catalog_links!==undefined || updatedData.selected_place!==undefined;
        const criticalQueuedAt = Date.now();
        let criticalRemoteStartedAt = 0;
        try {
          const batch = writeBatch(db);
          const safeData: Record<string, unknown> = sanitizeForFirebase(dataWithTimestamp);
          if(convertingCashToPix)safeData.change_for=deleteField();
          for(const field of ['completion_receipt_at','deferred_payment'] as const)
            if(field in dataWithTimestamp&&dataWithTimestamp[field]===undefined)safeData[field]=deleteField();
          if (isReopening) {
            safeData.completed_at = deleteField();
            if(nextDelivery.source_system==='dfl_site')safeData.completion_operation_id=deleteField();
            if(nextDelivery.source_system==='dfl_site')safeData.operational_completion_source=deleteField();
          }
          batch.update(doc(db, 'deliveries', id), safeData);
          if (updatedCustomerData && customer) {
            batch.update(doc(db, 'customers', customer.id), sanitizeForFirebase(updatedCustomerData));
          }
          if (criticalOperation) {
            // R95 + FORM GOLD: transições críticas e edição com revisão explícita
            // usam CAS remoto; demais chamadas internas preservam o batch.
            const membership=membershipReceipt();
          const commitCritical = () => runTransaction(db, async (transaction) => {
            membership.reset();
               if(!syncOwnerStillCurrent(state.user?.uid,get().user?.uid))throw Error('A conta mudou. Reabra o pedido.');
              if (!criticalRemoteStartedAt) criticalRemoteStartedAt = Date.now();
              const deliveryRef = doc(db, 'deliveries', id);
              const needsRoute = Boolean(nextRouteId && (routeChanged || ((isCompleting||isReopening||isReturning)&&isDeliveryFulfillment(deliveryToUpdate))));
              // Leituras independentes do mesmo snapshot transacional: evitar dois RTTs em serie.
              // Mantem assertRemoteDeliveryTransition e todas as leituras antes das escritas.
              const pixRef=pixRecord?doc(db,'integration_outbox',encodeURIComponent(pixRecord.event_id)):null;
              // Resumo derivado não é autoridade da baixa. Um vínculo antigo pode
              // apontar para cliente removido/mesclado em outro dispositivo.
              const customerRef=updatedCustomerData&&customer?doc(db,'customers',customer.id):null;
              const [currentSnap, routeSnap,contactSnap,pixSnap] = await Promise.all([
                transaction.get(deliveryRef),
                needsRoute ? transaction.get(doc(db, 'routes', nextRouteId)) : Promise.resolve(null),
                customerRef?transaction.get(customerRef):Promise.resolve(null),
                pixRef?transaction.get(pixRef):Promise.resolve(null),
                assertActiveCustomerLinks([customerLinkChanged ? nextDelivery.customer_id : undefined], async id => {
                  const snap = await transaction.get(doc(db, 'customers', id));
                  return snap.exists() ? {...snap.data(), id: snap.id} as Customer : undefined;
                }),
              ]);
              if(linkedContactPatch){
                const remote=contactSnap?.data();
                assertActiveCustomerRecord(contactSnap?.exists() ? {...remote, id: contactSnap.id} as Customer : undefined, linkedContactPatch.id);
                const expected=linkedContactPatch.expected;
                if(!contactSnap?.exists()||!sameData(remote?.phone,expected.phone)||
                  !sameData(remote?.phones??[],expected.phones??[])||(remote?.updated_at||'')!==(expected.updated_at||''))
                  throw Error('Contato atualizado em outro aparelho. Sincronize antes de salvar.');
              }
              if(pixSnap?.exists())throw Error('Confirmação Pix já registrada. Sincronize antes de salvar.');
              const remoteDelivery = currentSnap.exists() ? { ...currentSnap.data(), id: currentSnap.id } as Delivery : null;
              if(remoteDelivery?.site_commercial_revision_fence)throw Error('Revisão comercial em andamento. Aguarde a conciliação do Site.');
              const remoteRoute = routeSnap?.exists() ? { ...routeSnap.data(), id: nextRouteId } as Route : null;
              const previousRef=routeChanged&&previousRouteId&&!isSyntheticOperationalRoute(previousRouteId)?doc(db,'routes',previousRouteId):null;
              const previousSnap=previousRef?await transaction.get(previousRef):null;
              const previousRemote=previousSnap?.exists()?{...previousSnap.data(),id:previousSnap.id} as Route:null;
              if(routeChanged&&remoteRoute)assertAssociationStartState(state.routes.find(r=>r.id===nextRouteId),remoteRoute);
              if(previousRemote)assertAssociationStartState(state.routes.find(r=>r.id===previousRouteId),previousRemote);
              // A autorização vale pelo que está no servidor, não pela tela.
              let grantRevision:number|null=null;
              if(agreeingLater){
                const customerId=dataWithTimestamp.deferred_payment!.customer_id;
                const snap=await transaction.get(doc(db,'customers',customerId));
                const authority=snap.data() as Customer|undefined;
                if(authority?.receivable_authority?.allowed!==true||authority?.merged_into)throw Error('Receber depois não está mais liberado para este cliente.');
                // Saldo lido do servidor a cada tentativa; a revisão no cadastro faz duas concessões simultâneas se verem.
                const owed=(await getDocsFromServer(query(collection(db,'deliveries'),where('customer_id','==',customerId)))).docs
                  .map(item=>({...item.data(),id:item.id}) as Delivery);
                const check=limitCheck({...authority,id:customerId},nextDelivery,owed);
                dataWithTimestamp.deferred_payment={...dataWithTimestamp.deferred_payment!};
                delete dataWithTimestamp.deferred_payment.limit_override;
                if(check&&check.overCents>0){
                  if(!exceptionalLimit)throw Error('O limite deste cliente foi ultrapassado. Autorize este pedido ou receba normalmente.');
                  const override={at:dataWithTimestamp.deferred_payment!.at,actor_uid:dataWithTimestamp.deferred_payment!.actor_uid,limit_cents:check.limitCents,balance_before_cents:check.balanceCents,order_cents:check.orderCents};
                  dataWithTimestamp.deferred_payment.limit_override=override;
                }
                nextDelivery.deferred_payment=dataWithTimestamp.deferred_payment;
                safeData.deferred_payment=sanitizeForFirebase(dataWithTimestamp.deferred_payment);
                grantRevision=(authority.receivable_authority.revision||0)+1;
              }
              delete conflictSnapshot.delivery;
              try {
                 // No second write. Reconcile only a plain Site completion with
                 // identical remote content, not explicit edits or financial changes.
                 if(remoteDelivery && expectedUpdatedAt===undefined && !linkedContactPatch &&
                    isCompleting && deliveryToUpdate.source_system==='dfl_site' &&
                    updatedData.completed===true && Object.keys(updatedData).every(key=>key==='completed'||key==='confirmation_code') &&
                    (isDeliveryRevisionOnlyAdvance(deliveryToUpdate,remoteDelivery)||isSiteNoticeOnlyAdvance(deliveryToUpdate,remoteDelivery)) &&
                    Date.parse(remoteDelivery.updated_at||'')<Date.parse(now)){
                   assertRemoteDeliveryTransition({...deliveryToUpdate,updated_at:remoteDelivery.updated_at},remoteDelivery,dataWithTimestamp,remoteRoute,needsRoute);
                   assertEntityRevision(remoteDelivery,remoteDelivery.updated_at??null);
                 }else{
                   assertRemoteDeliveryTransition(deliveryToUpdate, remoteDelivery, dataWithTimestamp, remoteRoute, needsRoute); if(remoteDelivery)assertEntityRevision(remoteDelivery,revisionAfterSiteNotices(deliveryToUpdate,remoteDelivery,expectedUpdatedAt));
                   const observed=remoteDelivery?observedWithSiteNotices(deliveryToUpdate,remoteDelivery):deliveryToUpdate;
                   conflictSnapshot.notices=observed!==deliveryToUpdate?siteNoticeFields(observed):undefined;
                 }
               }
              catch (error) {
                // Guard remains strict. Keep the already-read server revision so
                // an incremental sync gap cannot trap this one order forever.
                if(remoteDelivery&&remoteDelivery.id===id&&(remoteDelivery.updated_at!==deliveryToUpdate.updated_at||remoteDelivery.route_id!==deliveryToUpdate.route_id||Boolean(remoteDelivery.completed)!==Boolean(deliveryToUpdate.completed)||!sameData(remoteDelivery.return_to_store??null,deliveryToUpdate.return_to_store??null)||isCancelledSiteDelivery(remoteDelivery)))conflictSnapshot.delivery=remoteDelivery;
                throw error;
              }
              const persistedCashProof=dataWithTimestamp.site_cash_pix_conversion_v1;
              if(persistedCashProof&&(!remoteDelivery||!sameData(buildSiteCashPixProof(remoteDelivery,persistedCashProof.confirmed_at),persistedCashProof)))throw Error('A prova do pedido em dinheiro mudou. Sincronize antes de confirmar.');
              if(dataWithTimestamp.drinks_catalog_links!==undefined&&remoteDelivery)await assertBeverageCatalogLinks([{raw:nextDelivery.drinks||'',links:dataWithTimestamp.drinks_catalog_links,previous:remoteDelivery.drinks_catalog_links}],async id=>{
                const snap=await transaction.get(doc(db,'stock_products',id));return snap.exists()?{...snap.data(),id:snap.id} as StockProduct:undefined;
              });
              if(dataWithTimestamp.selected_place){
                if(!isSuperadminUid(state.user?.uid))throw Error('Acesso ao vínculo de local não autorizado.');
                const selectedPlace=await prepareSelectedPlaceOrder(db,transaction,nextDelivery);
                if(!syncOwnerStillCurrent(state.user?.uid,get().user?.uid))throw Error('A conta mudou. Reabra o pedido.');
                if(selectedPlace)transaction.set(selectedPlace.ref,selectedPlace.link);
              }
              if(!syncOwnerStillCurrent(state.user?.uid,get().user?.uid))throw Error('A conta mudou. Reabra o pedido.');
               if(routeChanged&&remoteRoute)transaction.update(doc(db,'routes',remoteRoute.id),sanitizeForFirebase(membership.stage(remoteRoute,nextEntityRevision(remoteRoute.updated_at??null))));
              if(previousRef&&previousRemote)transaction.update(previousRef,sanitizeForFirebase(membership.stage(previousRemote,nextEntityRevision(previousRemote.updated_at??null))));
              transaction.update(deliveryRef, safeData);
              if(grantRevision!==null)transaction.update(doc(db,'customers',dataWithTimestamp.deferred_payment!.customer_id),{'receivable_authority.revision':grantRevision});
              if(pixRef&&pixRecord)transaction.set(pixRef,pixRecord);
              const projectionCustomerActive = Boolean(contactSnap?.exists() && !contactSnap.data()?.merged_into && remoteDelivery?.customer_id === customer?.id);
              if (customerRef && updatedCustomerData && projectionCustomerActive) {
                transaction.update(customerRef, sanitizeForFirebase(updatedCustomerData));
              }
              // Alteração explícita de contato já passou pela guarda acima.
              // Métricas nunca escrevem em aliases ou recriam cadastros removidos.
              return !customerRef||projectionCustomerActive;
            }).then(applied=>{customerProjectionApplied=applied;});
            const commitWithConfirmation=()=>completionAttempt?confirmCriticalWrite<void>({
              persist:commitCritical,
              stillCurrent:()=>syncOwnerStillCurrent(state.user?.uid,get().user?.uid),
              readVerified:async()=>{
                const snap=await getDocFromServer(doc(db,'deliveries',id));
                if(!snap.exists())return null;
                const remote={...snap.data(),id:snap.id} as Delivery;
                if(!confirmsSiteCompletion(remote,{id,attempt:completionAttempt,at:now})||isCancelledSiteDelivery(remote))return null;
                recoveredCompletion=remote;
                if(customer&&updatedCustomerData&&syncOwnerStillCurrent(state.user?.uid,get().user?.uid)){
                  try{
                    const linked=await getDocFromServer(doc(db,'customers',customer.id));
                    recoveredCustomer=linked.exists()&&!linked.data().merged_into?{...linked.data(),id:linked.id} as Customer:null;
                  }catch{/* Do not infer the customer's derived metrics from a lost response. */}
                }
                return undefined;
              },
            }):commitCritical();
            await queueDeliveryDocuments(queueEntityWrite, [id], () =>
              updatedCustomerData && customer
                ? queueEntityWrite('customers', customer.id, commitWithConfirmation)
                : commitWithConfirmation()
            );
          // R19: o andamento que o Site gravou e a transação aceitou passa a valer também no aparelho.
          if(conflictSnapshot.notices&&syncOwnerStillCurrent(state.user?.uid,get().user?.uid))
            set(current=>({deliveries:current.deliveries.map(d=>d.id===id?{...d,...conflictSnapshot.notices}:d)}));
          if(routeChanged&&syncOwnerStillCurrent(state.user?.uid,get().user?.uid)){
            try { set(current=>({routes:membership.apply(current.routes)})); }
            catch { void get().initData().catch(()=>undefined); }
          }
          } else {
            await queueDeliveryDocuments(queueEntityWrite, [id], () => batch.commit());
          }
          deliveryCommitCompleted = true;
          finishOperationalWrite(state.user?.uid,completionReceipt,'confirmed');
          if(criticalOperation&&!syncOwnerStillCurrent(state.user?.uid,get().user?.uid))throw Error('A conta mudou após a confirmação. Consulte o pedido na conta original.');
          // Confirmado: aplica agora, sem passar por cima de uma revisão mais nova já recebida.
          if(awaitsServer)set(current=>({deliveries:current.deliveries.map(d=>d.id===id&&d.updated_at===deliveryToUpdate.updated_at?{...nextDelivery,...conflictSnapshot.notices}:d)}));
          if(recoveredCompletion){
            const authoritative=mergeDeliveriesPreservingExpansion([recoveredCompletion],[deliveryToUpdate])[0];
            set(current=>({
              deliveries:rollbackUpdatedEntity(current.deliveries,authoritative,nextDelivery),
              customers:customer&&optimisticCustomer
                ? recoveredCustomer===null?current.customers.filter(item=>item!==optimisticCustomer)
                  :rollbackUpdatedEntity(current.customers,recoveredCustomer??customer,optimisticCustomer)
                :current.customers,
              ...(customer&&optimisticCustomer&&recoveredCustomer===undefined?{syncError:true}:{})
            }));
            if(customer&&optimisticCustomer&&!recoveredCustomer)toast.warning('Baixa confirmada. Cadastro vinculado requer conferência.',{id:'delivery-customer-link:'+id});
          }
          if(!recoveredCompletion&&!customerProjectionApplied&&customer&&optimisticCustomer){
            // The server proved the customer document absent; evict only the
            // same optimistic cache object, never a newer local edit or remote row.
            set(current=>({customers:current.customers.filter(item=>item.id!==customer.id||item!==optimisticCustomer)}));
            toast.warning('Pedido salvo. Cadastro vinculado indisponível.',{id:'delivery-customer-link:'+id,description:'Confira o vínculo do cliente. A alteração do pedido foi preservada.'});
          }
          if(confirmingManualPix&&pixRecord){
            void import('@/lib/integration/client/r76KitchenKick').then(({kickManualPixConfirmation})=>kickManualPixConfirmation(id)).then(result=>{
              if(result.ok)toast.info('Confirmação Pix encaminhada. Recebimento do WhatsApp ainda não verificado.');
              else toast.warning('Pix registrado. Aviso pendente de conferência; não repita o pagamento.');
            }).catch(()=>toast.warning('Pix registrado. Aviso pendente de conferência.'));
          }else if(confirmingManualPix&&!pixRecord){
            toast.warning('Pix registrado. Este pedido não é elegível ao aviso automático.');
          }
          // Homologação: sem agendador, falha, retorno e nova tentativa também precisam chegar ao Site. Inerte fora da conta de teste.
          if (nextDelivery.source_system === 'dfl_site' && !confirmingSitePix) void hmlRelayKick();
          if(confirmingSitePix){
            void import('@/lib/integration/client/r76KitchenKick').then(({kickSitePixConfirmation})=>kickSitePixConfirmation(id)).then(result=>{
              if(!result.ok)toast.warning('Pix registrado. Sincronização financeira do Site ainda não confirmada.');
            }).catch(()=>toast.warning('Pix registrado. Sincronização financeira do Site pendente.'));
          }
          if (criticalOperation) {
            const total = Date.now() - criticalQueuedAt;
            recordActionLatency('delivery_critical', total, 'confirmed');
            if (criticalRemoteStartedAt) recordActionLatency('delivery_queue', Math.max(0, criticalRemoteStartedAt - criticalQueuedAt), 'confirmed');
          }

          // Urgência pertence à parada física. Todos os pedidos do mesmo
          // endereço recebem o mesmo estado e, ao ativar, a parada inteira vai
          // para o topo por meio da mesma autoridade usada por setas e drag.
          if (urgencyChanged && nextDelivery.route_id && !nextDelivery.completed) {
            const currentState = get();
            const routeItems = currentState.deliveries.filter(
              (item) => item.route_id === nextDelivery.route_id && !item.completed,
            );
            const groupedIds = stopDeliveryIds(routeItems, nextDelivery.id);
            const siblingIds = groupedIds.filter((groupedId) => groupedId !== nextDelivery.id);
            if (siblingIds.length) {
              const urgencyBatch = writeBatch(db);
              siblingIds.forEach((groupedId) => urgencyBatch.update(
                doc(db, 'deliveries', groupedId),
                { is_urgent: updatedData.is_urgent === true, updated_at: now },
              ));
              set((current) => ({
                deliveries: current.deliveries.map((item) =>
                  siblingIds.includes(item.id)
                    ? { ...item, is_urgent: updatedData.is_urgent === true, updated_at: now }
                    : item
                ),
              }));
              await urgencyBatch.commit();
            }
            if (updatedData.is_urgent === true) {
              await get().setDeliveryOrder(
                nextDelivery.route_id,
                moveStopToIndex(get().deliveries.filter(
                  (item) => item.route_id === nextDelivery.route_id && !item.completed,
                ), nextDelivery.id, 0),
                { metadata: { order_source: 'manual', order_updated_at: now } },
              );
            }
          }

          /*
           * Mudança logística real:
           * após persistir a conclusão, acordamos SOMENTE a rota dessa
           * delivery. O mesmo kick materializa delivery.completed e a nova
           * posição/next_stop das demais paradas.
           *
           * O retry é curto e dirigido; não existe listener nem polling.
           * Se ainda falhar, a baixa permanece válida e o operador recebe
           * feedback em vez de um erro silencioso de console.
           */
          if (
            isCompleting &&
            isDeliveryFulfillment(nextDelivery) &&
            nextDelivery.route_id
          ) {
            /*
             * A baixa já está persistida neste ponto. A ponte com o Site é
             * pós-processamento resiliente e não pode manter o botão/modal
             * esperando até três tentativas de rede.
             */
            void kickSiteRoute(nextDelivery.route_id, {
                reason: 'delivery_completed',
                maxAttempts: 3,
              })
              .then((result) => console.info(
                '[route-kick:delivery] fast lane concluída',
                result,
              ))
              .catch((kickError) => {
                if(!syncOwnerStillCurrent(state.user?.uid,get().user?.uid))return;
                console.warn(
                '[route-kick:delivery] falhou; fallback periódico preservado',
                kickError,
                );
                toast.warning(
                  'Entrega concluída; Site aguardando sincronização.',
                  {
                    description:
                      'A baixa foi salva. Se o Site não atualizar, use Reprocessar integração do Site nas ferramentas da rota.',
                    duration: 5000,
                  },
                );
              });
          }

          if (routeChanged) {
            for (const affectedId of [...new Set([previousRouteId, nextRouteId].filter(Boolean))]) {
              const affectedRoute = get().routes.find(r => r.id === affectedId);
              if (!affectedRoute || !routeStartedAt(affectedRoute)) continue;
              void kickSiteRoute(affectedId, { reason: 'manual_recovery', maxAttempts: 2 })
                .catch(err => {
                  if(!syncOwnerStillCurrent(state.user?.uid,get().user?.uid))return;
                  console.warn('P12: vinculo alterado, Site pendente:',err);
                  set({syncError:true}); toast.warning('Entrega salva; Site ainda precisa sincronizar a rota.');
                });
            }
          }
          if (routeChanged && previousRouteId) {
            const currentState = get();
            const previousRoute = currentState.routes.find(
              (route) => route.id === previousRouteId,
            );
            const remainingPreviousRouteDeliveries =
              currentState.deliveries.filter(
                (delivery) => delivery.route_id === previousRouteId,
              );
            const previousRouteReadyToClose =
              currentState.storeSettings.autoCloseCompletedRoutes !== false &&
              canAutoCloseRoute(previousRoute, remainingPreviousRouteDeliveries);

            if (previousRouteReadyToClose && previousRoute) {
              void currentState.closeRoute(previousRoute.id).catch((closeError) => {
                console.warn('Baixa salva; fechamento da rota anterior ficou pendente:', closeError);
                toast.warning('Entrega movida; fechamento da rota anterior ficou pendente.');
              });
            }
          }

          if (
            (updatedData.completed === true || isReturning) &&
            isDeliveryFulfillment(nextDelivery) &&
            nextDelivery.route_id
          ) {
            const currentState = get();
            const routeDeliveries = currentState.deliveries.filter(
              (delivery) => delivery.route_id === nextDelivery.route_id,
            );
            const route = currentState.routes.find((item) => item.id === nextDelivery.route_id);
            const allDone =
              currentState.storeSettings.autoCloseCompletedRoutes !== false &&
              canAutoCloseRoute(route, routeDeliveries);

            if (allDone) {
              if (route) {
                // O fechamento começa otimista, mas fila iFood/notificações e
                // integrações posteriores continuam fora do caminho crítico.
                void currentState.closeRoute(route.id).catch((closeError) => {
                  console.warn('Baixa salva; fechamento automático ficou pendente:', closeError);
                  toast.warning('Entregas concluídas; finalize a rota novamente.', {
                    description: 'A baixa foi preservada e nenhuma confirmação do iFood foi perdida.',
                  });
                });
              }
            }
          }
        } catch (error) {
          if (criticalOperation && !deliveryCommitCompleted) {
            finishOperationalWrite(state.user?.uid,completionReceipt,error instanceof CriticalWriteUnverified?'unverified':'failed');
            recordActionLatency('delivery_critical', Date.now() - criticalQueuedAt, error instanceof CriticalWriteUnverified?'partial':'failed');
          }
          if(!syncOwnerStillCurrent(state.user?.uid,get().user?.uid))throw error;
          if (deliveryCommitCompleted) {
            set({ syncError: true });
            console.error('Entrega salva, mas não foi possível fechar a rota automaticamente:', error);
            return;
          }
          const remoteRecovery=conflictSnapshot.delivery;
          set((current) => {
            const rolledBack=rollbackUpdatedEntity(current.deliveries, deliveryToUpdate, nextDelivery);
            return {
              deliveries:remoteRecovery?rollbackUpdatedEntity(rolledBack,mergeDeliveriesPreservingExpansion([remoteRecovery],[deliveryToUpdate])[0],deliveryToUpdate):rolledBack,
              customers: customer && optimisticCustomer
                ? rollbackUpdatedEntity(current.customers, customer, optimisticCustomer)
                : current.customers,
              syncError: true,
            };
          });
          console.error(error);
          if(remoteRecovery&&error instanceof Error)throw new Error(error.message+' A versão do servidor foi recuperada; confira o pedido antes de tentar novamente.');
          throw error;
        }
      },

      // R164: transacao dedicada. Nunca chamar deleteDoc nem converter em entrega concluida.
      archiveSiteDelivery: async (id, reason) => {
        const normalizedReason = reason.trim().slice(0, 240);
        if (normalizedReason.length < 8) throw new Error('Informe um motivo com ao menos 8 caracteres.');
        const key = `site-archive:${id}`;
        if (deliveryMutationLocks.has(key)) throw new Error('Este pedido ja esta sendo arquivado.');
        deliveryMutationLocks.add(key);
        try {
          const ref = doc(db, 'deliveries', id);
          const archived = await runTransaction(db, async (transaction) => {
            const snapshot = await transaction.get(ref);
            if (!snapshot.exists()) throw new Error('Pedido nao encontrado no servidor. Sincronize.');
            const remote = { ...snapshot.data(), id: snapshot.id } as Delivery;
            if (remote.source_system !== 'dfl_site') throw new Error('Apenas pedidos do Site aceitam este arquivamento.');
            if (isCancelledSiteDelivery(remote)) throw new Error('Pedido cancelado: preservar o historico comercial.');
            if (remote.completed || remote.operational_completion_pending_route) throw new Error('Pedido concluido: arquivamento bloqueado.');
            if (remote.route_id?.trim()) throw new Error('Pedido ja vinculado: revise a rota antes de arquivar.');
            if (remote.operational_dismissed_at) return remote;
            const now = new Date().toISOString();
            transaction.update(ref, {
              operational_dismissed_at: now,
              operational_dismissal_reason: normalizedReason,
              operational_dismissal_source: 'manual',
              updated_at: now,
            });
            return { ...remote, operational_dismissed_at: now,
              operational_dismissal_reason: normalizedReason,
              operational_dismissal_source: 'manual' as const, updated_at: now };
          });
          set((state) => ({ deliveries: state.deliveries.map((item) =>
            item.id === id ? { ...item, ...archived } : item), }));
        } catch (error) {
          set({ syncError: true });
          throw error;
        } finally {
          deliveryMutationLocks.delete(key);
        }
      },

      // R169: reserva de planejamento nao altera route_id, horario nem status comercial.
      reserveFutureSiteRoute: async (deliveryId, routeId) => {
        const lockKey = `site-future-plan:${deliveryId}`;
        if (deliveryMutationLocks.has(lockKey)) throw new Error('Planejamento em andamento neste pedido.');
        deliveryMutationLocks.add(lockKey);
        try {
          const local = get().deliveries.find(item => item.id === deliveryId);
          if (!local || local.source_system !== 'dfl_site') throw new Error('Pedido do Site nao encontrado.');
          const duplicate = local.external_order_id?.trim() && get().deliveries.filter(item => item.source_system === 'dfl_site' && item.external_order_id?.trim() === local.external_order_id?.trim()).length > 1;
          if (duplicate) throw new Error('Identidade duplicada: confira o Site antes de planejar.');
          if (routeId && !get().routes.some(route => route.id === routeId)) throw new Error('Rota nao encontrada. Sincronize.');
          const now = Date.now();
          const expectedReservation = local.planned_route_id?.trim() || null;
          const deliveryRef = doc(db, 'deliveries', deliveryId);
          const result = await runTransaction(db, async transaction => {
            const remoteSnap = await transaction.get(deliveryRef);
            if (!remoteSnap.exists()) throw new Error('Pedido nao existe no servidor.');
            const remote = { ...remoteSnap.data(), id: remoteSnap.id } as Delivery;
            const routeSnap = routeId ? await transaction.get(doc(db, 'routes', routeId)) : null;
            if (remote.source_system !== 'dfl_site' || isCancelledSiteDelivery(remote) || remote.completed || remote.operational_dismissed_at || remote.route_id?.trim()) throw new Error('Pedido cancelado, encerrado ou ja vinculado. Revise no Site.');
            const remoteReservation = remote.planned_route_id?.trim() || null;
            if (remoteReservation !== expectedReservation) throw new Error('A reserva mudou em outro aparelho. Sincronize antes de continuar.');
            if (routeId === remoteReservation) return { planned_route_id: remote.planned_route_id || null, planned_route_at: remote.planned_route_at || null };
            if (routeId) {
              const approved = futureRoutePlan([remote], routeSnap?.exists() ? [{ ...routeSnap.data(), id: routeSnap.id } as Route] : [], now);
              if (!approved.length || approved[0].issue || !approved[0].candidates.some(route => route.id === routeId)) throw new Error('Pedido ou rota nao esta elegivel para reserva futura.');
              if (!remote.address_string?.trim()) throw new Error('Endereco ausente. Revise no Site.');
            }
            const update = { planned_route_id: routeId || null, planned_route_at: routeId ? new Date(now).toISOString() : null };
            transaction.update(deliveryRef, update);
            return update;
          });
          set(state => ({ deliveries: state.deliveries.map(item => item.id === deliveryId ? { ...item, ...result } : item) }));
        } catch (error) { set({ syncError: true }); throw error; }
        finally { deliveryMutationLocks.delete(lockKey); }
      },

      deleteDelivery: async (id) => {
        const state = get();
        const deliveryToDelete = state.deliveries.find((delivery) => delivery.id === id);
        if (!deliveryToDelete) throw new Error('Entrega não encontrada.');
        if (deliveryToDelete.deferred_payment) throw new Error('Este pedido tem recebimento combinado com o cliente. Ele permanece no histórico.');

        if (isCancelledSiteDelivery(deliveryToDelete)) {
          throw new Error(
            'Pedido cancelado: exclusão bloqueada para preservar o histórico.',
          );
        }

        // R163_SITE_HISTORY_GUARD: pedidos integrados pertencem ao histórico
        // comercial do Site. A exclusão física aqui não possui tombstone nem
        // reconciliação de replay; bloquear até existir arquivamento auditável.
        if (deliveryToDelete.source_system === 'dfl_site') {
          throw new Error(
            'Pedido do Site: exclusão definitiva bloqueada para preservar o histórico. Consulte o pedido e seu status comercial antes de encerrar a operação.',
          );
        }


        if (deliveryToDelete.completed === true) {
          throw new Error(
            'Desfaça a baixa antes de excluir uma entrega concluída.',
          );
        }

        const previousIndex = state.deliveries.findIndex((delivery) => delivery.id === id);
        const linkedRouteId = deliveryToDelete.route_id;

        set((current) => ({
          deliveries: current.deliveries.filter((delivery) => delivery.id !== id),
        }));

        let deletionCommitted = false;
        try {
          await queueEntityWrite('deliveries', id, () => deleteDoc(doc(db, 'deliveries', id)));
          deletionCommitted = true;

          if (linkedRouteId) {
            const currentState = get();
            const linkedRoute = currentState.routes.find(
              (route) => route.id === linkedRouteId,
            );
            const remainingDeliveries = currentState.deliveries.filter(
              (delivery) => delivery.route_id === linkedRouteId,
            );
            const routeReadyToClose =
              currentState.storeSettings.autoCloseCompletedRoutes !== false &&
              canAutoCloseRoute(linkedRoute, remainingDeliveries);

            if (routeReadyToClose && linkedRoute) {
              await currentState.closeRoute(linkedRoute.id);
            }
          }
        } catch (error) {
          if (deletionCommitted) {
            set({ syncError: true });
            console.error(
              'Entrega excluída, mas não foi possível reconciliar a rota:',
              error,
            );
            return;
          }

          set((state) => ({ deliveries: rollbackDeletedEntity(state.deliveries, deliveryToDelete, previousIndex), syncError: true }));
          console.error(error);
          throw error;
        }
      },

      closeRoute: async (routeId, options) => {
        if (isSyntheticOperationalRoute(routeId)) {
          throw new Error(
            'Este agrupador operacional não pode ser finalizado como rota.',
          );
        }
        const previousRoutes = get().routes;
        const routeBeforeClose = previousRoutes.find((route) => route.id === routeId);

        if (!routeBeforeClose) throw new Error('Rota não encontrada.');
        if (routeBeforeClose.status === 'fechada') return;
        if (!routeStartedAt(routeBeforeClose)) {
          throw new Error('Inicie a rota antes de finalizá-la.');
        }

        const routeDeliveries = get().deliveries.filter(
          (delivery) => delivery.route_id === routeId,
        );

        if (activeRouteDeliveries(routeDeliveries).some((delivery) => !delivery.completed && !isAwaitingRedelivery(delivery))) {
          throw new Error('Conclua todas as entregas ativas antes de finalizar a rota.');
        }

        // Estado transitório imediato, sem anunciar fechamento antes da confirmação do servidor.
        if (get().closingRouteIds.includes(routeId)) return;
        set((state) => ({ closingRouteIds: [...state.closingRouteIds, routeId] }));
        try {
        // Autoridade remota: não fechar uma rota com lista de entregas desatualizada.
        // Esta consulta acontece SOMENTE na ação explícita de fechamento.
        const remoteRouteDeliveries = await getDocs(query(
          collection(db, 'deliveries'),
          where('route_id', '==', routeId),
        ));
        const localById = new Map(routeDeliveries.map((delivery) => [delivery.id, delivery] as const));
        const localIds = new Set(localById.keys());
        const remoteIds = new Set(remoteRouteDeliveries.docs.map((snapshot) => snapshot.id));
        if (localIds.size !== remoteIds.size || [...remoteIds].some((id) => !localIds.has(id))) {
          throw new Error('As entregas desta rota mudaram em outro aparelho. Atualize antes de fechar.');
        }

        if (routeDeliveries.length > 400) {
          throw new Error('Rota grande demais para finalizar com segurança de uma vez. Solicite conferência.');
        }

        const now = new Date().toISOString();
        const endTime = options?.effectiveEndTime || now;
        const routeRef = doc(db, 'routes', routeId);
        const deliveryRefs = routeDeliveries.map((delivery) => doc(db, 'deliveries', delivery.id));
        const closure = await runTransaction(db, async (transaction) => {
          // Todas as leituras vêm ANTES das atualizações, conforme contrato do Firestore.
          const persistedRoute = await transaction.get(routeRef);
          if (!persistedRoute.exists()) throw new Error('Rota não encontrada no servidor. Atualize a tela.');
          const remoteRoute = persistedRoute.data() as Route;
          if (remoteRoute.status === 'fechada') return {closedAt:remoteRoute.end_time || endTime,firstClosure:false};
          if (!routeStartedAt({ ...remoteRoute, id: routeId })) {
            throw new Error('Esta rota ainda não foi iniciada no servidor. Atualize antes de fechar.');
          }
          const remoteDeliveries = await Promise.all(deliveryRefs.map((ref) => transaction.get(ref)));
          for (const snapshot of remoteDeliveries) {
            if (!snapshot.exists()) throw new Error('Uma entrega foi excluída em outro aparelho. Atualize a rota.');
            const remote = snapshot.data() as Delivery;
            const local = localById.get(snapshot.id);
            if (
              remote.route_id !== routeId ||
              isCancelledSiteDelivery(remote) !== (local ? isCancelledSiteDelivery(local) : false) ||
              (!isCancelledSiteDelivery(remote) && remote.completed !== true && !isAwaitingRedelivery(remote))
            ) {
              throw new Error('Uma entrega foi alterada, cancelada ou ainda está pendente em outro aparelho. Atualize a rota.');
            }
          }
          // R95: conferir novamente a fotografia operacional antes das gravações.
          assertRouteClosureStable(routeId, routeBeforeClose, routeDeliveries, get().routes, get().deliveries);
          const closedAt = remoteRoute.end_time || endTime;
          transaction.update(routeRef, {
            status: 'fechada',
            end_time: closedAt,
            updated_at: now,
            ...(options?.autoClosedAt ? { auto_closed_at: options.autoClosedAt } : {}),
          });
          routeDeliveries.forEach((delivery, index) => {
            if (delivery.source_system !== 'dfl_site') {
              transaction.update(deliveryRefs[index], {
                analytics_sync_pending: true,
                // Registro de fila corresponde à gravação real, não ao horário histórico da rota.
                analytics_sync_requested_at: now,
              });
            }
          });
          return {closedAt,firstClosure:!remoteRoute.end_time};
        });
        const finalEndTime=closure.closedAt;

        // UI só anuncia conclusão depois da transação confirmada.
        set((state) => ({
          routes: state.routes.map((route) => route.id === routeId
            ? { ...route, status: 'fechada', end_time: finalEndTime, updated_at: now,
                ...(options?.autoClosedAt ? { auto_closed_at: options.autoClosedAt } : {}) }
            : route),
        }));
        void cancelRouteDurationReminder(routeId);

        // Encerrar a rota não significa que os pedidos já foram confirmados
        // no portal do iFood. Criamos uma fila externa, idempotente.
        try {
          const current = get();
          const now = new Date().toISOString();

          const motoboyConfirmsIfood = current.motoboys.some((item) =>
            item.id === routeBeforeClose.motoboy_id && item.ifood_confirmation_mode === 'motoboy');
          const confirmationItems: IfoodPendingConfirmation[] = routeDeliveries
            .filter((delivery) => delivery.origin === 'ifood' && delivery.completed === true && !isCancelledSiteDelivery(delivery) && !motoboyConfirmsIfood)
            .map((delivery) => {
              const customer = current.customers.find(
                (item) => item.id === delivery.customer_id,
              );

              // A memória do cliente não pertence a esta entrega.
              const code = orderConfirmationCode(delivery.confirmation_code);

              const ifoodId = (delivery.ifood_id || '')
                .replace(/\D/g, '')
                .slice(0, 8);

              return {
                id: `ifood-route-${delivery.id}`,
                delivery_id: delivery.id,
                route_id: routeId,
                route_name: routeBeforeClose.name,
                source_kind: 'route',
                order_id: delivery.order_id || undefined,
                ifood_id: ifoodId || undefined,
                confirmation_code: code || undefined,
                customer_name:
                  delivery.customer_name || customer?.name || 'Cliente',
                value: deliveryCustomerCharge(delivery),
                note: 'Entrega concluída; confirmação externa do iFood ainda pendente.',
                status: 'pending',
                created_at: now,
                updated_at: now,
              } satisfies IfoodPendingConfirmation;
            });

          const pendingBefore = current.ifoodPendingConfirmations.length;
          await current.addIfoodPendingConfirmations(confirmationItems);
          const pendingAfter = get().ifoodPendingConfirmations;
          const routePendingCount = pendingAfter.filter(
            (item) => item.route_id === routeId && item.status === 'pending',
          ).length;

          if (closure.firstClosure && routePendingCount > 0 && !motoboyConfirmsIfood) {
            void notifyIfoodRoutePending(
              routeId,
              routeBeforeClose.name || 'a rota',
              routePendingCount,
              get().storeSettings.notificationPreferences,
            );
          } else if (closure.firstClosure && pendingAfter.length >= pendingBefore) {
            void notifyRouteFinished(
              routeId,
              routeBeforeClose.name || 'Rota',
              get().storeSettings.notificationPreferences,
              {
                startedAt: routeStartedAt(routeBeforeClose) || undefined,
                endedAt: finalEndTime,
                motoboyName: routeBeforeClose.motoboy_name,
                stops: groupDeliveriesByStop(routeDeliveries).length,
                orders: routeDeliveries.length,
              },
            );
          }
        } catch (error) {
          // A rota já foi encerrada com sucesso. Falha da fila não deve
          // reabrir a operação nem corromper a duração da rota.
          set({ syncError: true });
          console.error(
            'Rota finalizada, mas houve falha ao preparar confirmações do iFood:',
            error,
          );
        }
        } finally {
          set((state) => ({ closingRouteIds: state.closingRouteIds.filter((id) => id !== routeId) }));
        }
      },

      reopenRoute: async (routeId) => {
        if (isSyntheticOperationalRoute(routeId)) {
          throw new Error('Agrupador operacional não é rota real.');
        }
        const current = get().routes.find((route) => route.id === routeId);
        if (!current) throw new Error('Rota não encontrada.');
        if (current.status !== 'fechada') return;

        const now = new Date().toISOString();
        const ref = doc(db, 'routes', routeId);
        const remote = await queueEntityWrite('routes', routeId, () => runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Rota excluída no servidor. Atualize a tela.');
          const saved = snapshot.data() as Route;
          if (saved.status !== 'fechada') {
            throw new Error('Esta rota foi alterada em outro aparelho. Atualize a tela.');
          }
          transaction.update(ref, {
            status: 'aberta',
            reopened_at: now,
            updated_at: now,
          });
          return saved;
        }));
        // Não apagar o encerramento histórico nem afirmar sucesso antes do servidor.
        set((state) => ({
          routes: state.routes.map((route) => route.id === routeId
            ? { ...route, status: 'aberta', end_time: remote.end_time, reopened_at: now, updated_at: now }
            : route),
        }));
      },

      reorderDelivery: async (routeId, deliveryId, direction) => {
        const pending = get().deliveries
          .filter((delivery) => delivery.route_id === routeId && !delivery.completed && !isCancelledSiteDelivery(delivery))
          .map((delivery) => ({ ...delivery }));
        const selected = pending.find((delivery) => delivery.id === deliveryId);
        if (!selected) return;
        const groups = groupDeliveriesByStop(pending);
        const currentIndex = groups.findIndex((group) => group.key === deliveryStopKey(selected));
        if (currentIndex < 0) return;
        const targetIndex = currentIndex + (direction === 'up' ? -1 : 1);
        if (targetIndex < 0 || targetIndex >= groups.length) return;
        if (groups[currentIndex].locked || groups[targetIndex].locked)
          throw new Error('Desfixe a parada para alterar essa posição.');
        const orderedIds = moveStopToIndex(pending, deliveryId, targetIndex);

        await get().setDeliveryOrder(
          routeId,
          orderedIds,
          { metadata: { order_source: 'manual', order_updated_at: new Date().toISOString() } },
        );
      },

      setStopPinned: async (routeId, deliveryId, pinned) => withRouteOrderWriteLock(routeId, async () => {
        const before = get();
        const route = before.routes.find((item) => item.id === routeId);
        if (!route || route.status !== 'aberta') throw new Error('A rota precisa estar aberta para alterar a fixação.');
        const candidates = before.deliveries.filter((item) =>
          item.route_id === routeId && !item.completed && !isCancelledSiteDelivery(item),
        );
        const selected = candidates.find((item) => item.id === deliveryId);
        if (!selected) throw new Error('Parada indisponível para fixação. Atualize a rota.');
        const key = deliveryStopKey(selected);
        const members = candidates.filter((item) => deliveryStopKey(item) === key);
        if (!members.length || members.length > 400) throw new Error('Grupo de parada inválido para gravação conjunta.');
        const ids = new Set(members.map((item) => item.id));
        const refs = members.map((item) => doc(db, 'deliveries', item.id));
        const routeRef = doc(db, 'routes', routeId);
        const now = new Date().toISOString();
        const startedAt = Date.now();
        try {
          // Firestore pode repetir o callback. Nenhuma atualizacao local ocorre antes do commit.
          await queueDeliveryDocuments(queueEntityWrite, members.map((item) => item.id), () =>
            runTransaction(db, async (transaction) => {
              const snapshots = await Promise.all([transaction.get(routeRef), ...refs.map((ref) => transaction.get(ref))]);
              const remoteRoute = snapshots[0];
              if (!remoteRoute.exists() || (remoteRoute.data() as Route).status !== 'aberta')
                throw new Error('A rota foi encerrada em outro aparelho. Atualize para continuar.');
              snapshots.slice(1).forEach((snap, index) => {
                if (!snap.exists()) throw new Error('Pedido excluído em outro aparelho. Atualize a rota.');
                const remote = snap.data() as Delivery;
                if (remote.route_id !== routeId || remote.completed || isCancelledSiteDelivery(remote))
                  throw new Error('A parada mudou de rota ou situação. Atualize antes de fixar.');
                if (remote.order_index !== members[index].order_index)
                  throw new Error('A ordem foi alterada em outro aparelho. Atualize antes de fixar.');
              });
              refs.forEach((ref) => transaction.update(ref, {
                order_locked: pinned, order_source: 'manual', order_updated_at: now, updated_at: now,
              }));
            }),
          );
          set((state) => ({ deliveries: state.deliveries.map((item) =>
            ids.has(item.id) && item.route_id === routeId
              ? { ...item, order_locked: pinned, order_source: 'manual', order_updated_at: now, updated_at: now }
              : item),
          }));
          recordActionLatency('stop_pin_commit', Date.now() - startedAt, 'confirmed', members.length);
        } catch (error) {
          recordActionLatency('stop_pin_commit', Date.now() - startedAt, 'failed', members.length);
          throw error;
        }
      }),

      moveDeliveryToIndex: async (routeId, deliveryId, targetIndex) => {
        const pending = get().deliveries
          .filter((delivery) => delivery.route_id === routeId && !delivery.completed && !isCancelledSiteDelivery(delivery))
          .map((delivery) => ({ ...delivery }));
        const selected = pending.find((delivery) => delivery.id === deliveryId);
        if (!selected || pending.length < 2) return;
        const groups = groupDeliveriesByStop(pending);
        const currentIndex = groups.findIndex((group) => group.key === deliveryStopKey(selected));
        if (currentIndex < 0) return;
        if (groups[currentIndex].locked) throw new Error('Desfixe a parada antes de movê-la.');
        const rawTarget = Math.max(0, Math.min(targetIndex, groups.length - 1));
        if (groups[rawTarget].locked) throw new Error('A posição de destino está fixada. Escolha outra.');
        if (rawTarget === currentIndex) return;
        const orderedIds = moveStopToIndex(pending, deliveryId, rawTarget);

        await get().setDeliveryOrder(
          routeId,
          orderedIds,
          { manualMoveOverride: true, metadata: { order_source: 'manual', order_updated_at: new Date().toISOString() } },
        );
      },

      setDeliveryOrder: async (routeId, orderedPendingIds, options) => withRouteOrderWriteLock(routeId, async () => {
        const state = get();
        const routeDeliveries = state.deliveries
          .filter((delivery) => delivery.route_id === routeId)
          .map((delivery) => ({ ...delivery }));

        const pending = routeDeliveries.filter((delivery) => !delivery.completed && !isCancelledSiteDelivery(delivery));
        const completed = routeDeliveries.filter((delivery) => delivery.completed || isCancelledSiteDelivery(delivery));
        const pendingById = new Map(pending.map((delivery) => [delivery.id, delivery]));

        const uniqueIds = Array.from(new Set(orderedPendingIds));
        const validIds = uniqueIds.filter((id) => pendingById.has(id));
        const selectedIds = new Set(validIds);
        const missingIds = pending
          .map((delivery) => delivery.id)
          .filter((id) => !selectedIds.has(id));

        const finalPendingIds = expandStopOrder(
          [...validIds, ...missingIds],
          pending,
        );

        if (finalPendingIds.length !== pending.length) {
          throw new Error('A ordem recebida não corresponde às entregas pendentes da rota.');
        }

        // Fixações são aplicadas na autoridade de escrita, para que arraste,
        // setas e otimizador não movam a primeira parada travada.
        // O operador decide a ordem explicita. Apenas os automatismos respeitam pins.
        // Isso tambem recupera paradas legadas fixadas indevidamente por urgencia.
        // Mesmo movimento MANUAL respeita as posicoes fixadas. A escolha de liberar
        // a trava pertence exclusivamente a setStopPinned, com commit atomico.
        const protectPositions = options?.manualMoveOverride === true || pending.some((item) => item.order_locked === true);
        const protectedIds = protectPositions
          ? keepPinnedStopPositions(pending, finalPendingIds)
          : finalPendingIds;
        const orderedPending = protectedIds.map((id) => pendingById.get(id)!);
        if (new Set(protectedIds).size !== pending.length) {
          throw new Error('A sequência contém IDs repetidos ou pedidos ausentes.');
        }
        const completedSorted = [...completed].sort((a, b) => {
          const aOrder = a.order_index ?? Number.MAX_SAFE_INTEGER;
          const bOrder = b.order_index ?? Number.MAX_SAFE_INTEGER;
          if (aOrder !== bOrder) return aOrder - bOrder;
          return a.id.localeCompare(b.id);
        });

        const normalized = [...orderedPending, ...completedSorted].map((delivery, index) => ({
          ...delivery,
          order_index: index,
        }));

        // Firestore permite até 500 escritas por lote; falhar antes do estado otimista.
        if (normalized.length > 500) {
          throw new Error('Esta rota excede o limite de 500 registros por reorganização. Divida a operação.');
        }

        const now = new Date().toISOString();
        // Nunca redefinir order_locked num lote de ordenacao. Somente a
        // transacao explicita de fixacao pode alterar este campo.
        const metadata: {
          order_locked?: boolean;
          order_source?: 'manual' | 'smart';
          order_updated_at?: string;
        order_smart_route_id?: string;
        } | undefined = options?.metadata
          ? { order_source: options.metadata.order_source, order_updated_at: options.metadata.order_updated_at, order_smart_route_id: options.metadata.order_smart_route_id }
          : undefined;
        const orderUpdatedAt =
          metadata?.order_updated_at || now;

        // Apenas posições / travas que mudaram geram escrita e rerender.
        // A fila por rota/documento permanece íntegra e continua protegendo
        // as ações simultâneas de outros aparelhos.
        const changed = changedRouteOrderDocuments(routeDeliveries, normalized, metadata);
        if (changed.length === 0) return;
        const indexById = new Map(
          changed.map(
            (delivery) =>
              [delivery.id, delivery.order_index] as const,
          ),
        );

        set((prev) => ({
          deliveries: prev.deliveries.map((delivery) => {
            const nextIndex = indexById.get(delivery.id);
            return nextIndex === undefined
              ? delivery
              : {
                  ...delivery,
                  order_index: nextIndex,
                  ...(metadata
                    ? {
                        ...(metadata.order_locked !== undefined
                          ? { order_locked: metadata.order_locked }
                          : {}),
                        ...(metadata.order_source !== undefined
                          ? { order_source: metadata.order_source }
                          : {}),
                        ...(metadata.order_smart_route_id && !delivery.completed && !isCancelledSiteDelivery(delivery) ? { order_smart_route_id: metadata.order_smart_route_id } : {}),
                        order_updated_at: orderUpdatedAt,
                      }
                    : {}),
                  updated_at: now,
                };
          }),
        }));

        const r229CommitStarted = Date.now();
        const r230Receipt = beginOperationalWrite('route_order', get().user?.uid);
        try {
          const batch = writeBatch(db);
          changed.forEach((delivery) => {
            batch.update(doc(db, 'deliveries', delivery.id), {
              order_index: delivery.order_index,
              ...(metadata
                ? {
                    ...(metadata.order_locked !== undefined
                      ? { order_locked: metadata.order_locked }
                      : {}),
                    ...(metadata.order_source !== undefined
                      ? { order_source: metadata.order_source }
                      : {}),
                    ...(metadata.order_smart_route_id && !delivery.completed && !isCancelledSiteDelivery(delivery) ? { order_smart_route_id: metadata.order_smart_route_id } : {}),
                        order_updated_at: orderUpdatedAt,
                  }
                : {}),
              updated_at: now,
            });
          });
          // Compatibilidade com R94: bloquear os mesmos IDs enquanto o lote
          // grava somente os alterados. Nenhuma escrita antiga ultrapassa o lote.
          await queueDeliveryDocuments(queueEntityWrite, normalized.map((delivery) => delivery.id), () => batch.commit());
          recordActionLatency('route_order_commit', Date.now() - r229CommitStarted, 'confirmed', changed.length);
          finishOperationalWrite(get().user?.uid, r230Receipt, 'confirmed');
        } catch (error) {
          recordActionLatency('route_order_commit', Date.now() - r229CommitStarted, 'failed', changed.length);
          finishOperationalWrite(get().user?.uid, r230Receipt, 'failed');
          const touched = new Set(changed.map((delivery) => delivery.id));
          set((current) => ({
            deliveries: rollbackRouteOrderFields(
              current.deliveries, state.deliveries, touched, now,
            ),
          }));
          console.error('Erro ao aplicar ordem da rota:', error);
          throw error;
        }
      }),


      toggleDeliveryExpansion: (id, isExpanded) => {
        set((state) => ({
          deliveries: state.deliveries.map(d => d.id === id ? { ...d, is_expanded: isExpanded } : d)
        }));
      },

      addMotoboyAdjustment: async (adjustment) => {
        const actorUid=get().user?.uid;
        if(!actorUid)throw Error('Entre na conta antes de registrar o ajuste.');
        if(adjustment.kind==='advance'&&adjustment.direction!=='deduction')throw Error('Adiantamento deve ser um abatimento.');
        if(adjustment.stock_supply_id||adjustment.id.startsWith('purchase-freight-'))throw Error('Taxa de coleta exige registro pela compra de origem.');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(adjustment.operational_date)) {
          throw new Error('Data operacional do ajuste inválida.');
        }
        if (!Number.isFinite(adjustment.amount) || adjustment.amount <= 0) {
          throw new Error('Informe um valor válido para o ajuste.');
        }
        // R194: IDs determinísticos evitam dois lançamentos simultâneos para uma visita.
        // O registro remoto da entrega e a tarifa são verificados na mesma transação.
        const returnLinked = Boolean(adjustment.return_visit_id || adjustment.return_delivery_id || adjustment.return_attempt_id);
        if (/\[retorno:/i.test(adjustment.description) && !returnLinked) {
          throw new Error('Remuneração por retorno exige vínculo com visita física confirmada.');
        }
        if (returnLinked && (!adjustment.return_visit_id || !adjustment.return_delivery_id || !adjustment.return_attempt_id ||
          adjustment.id !== redeliveryAdjustmentDocumentId(adjustment.return_delivery_id, adjustment.return_attempt_id))) {
          throw new Error('Identificador financeiro do retorno inconsistente.');
        }
        const adjustmentRef = doc(db, 'motoboy_adjustments', adjustment.id);
        const dailySettlementRef = doc(db, 'operational_expenses', settlementDocumentId(
          `motoboy:${adjustment.motoboy_id}:${adjustment.operational_date}`,
        ));
        const saved=await runTransaction(db, async (transaction) => {
          const closed = await transaction.get(dailySettlementRef);
          const existing = await transaction.get(adjustmentRef);
          if (closed.exists()) throw new Error('O acerto deste dia já foi fechado. Não é possível lançar ajustes.');
          if(existing.exists()){
            const recorded={...existing.data(),id:existing.id} as MotoboyAdjustment;
            if(samePendingAdjustmentIntent(recorded,adjustment))return recorded;
            throw new Error('Este retorno/ajuste já foi registrado, inclusive se cancelado. Revise o histórico.');
          }
          const driverRef=doc(db,'motoboys',adjustment.motoboy_id),driverSnap=await transaction.get(driverRef);
          if(!driverSnap.exists())throw Error('Motoboy não encontrado.');
          const pendingIndex=freightPendingIndex(driverSnap.data().settlement_pending_by_date);
          pendingIndex[adjustment.operational_date]=[...new Set([...(pendingIndex[adjustment.operational_date]||[]),adjustment.id])];
          if (returnLinked) {
            const deliveryRef = doc(db, 'deliveries', adjustment.return_delivery_id!);
            const deliverySnap = await transaction.get(deliveryRef);
            if (!deliverySnap.exists()) throw new Error('Pedido original não encontrado no servidor.');
            const remoteDelivery = {...deliverySnap.data(),id:deliverySnap.id} as Delivery;
            if (!remoteDelivery.route_id) throw new Error('Retorno sem rota vinculada.');
            const routeSnap = await transaction.get(doc(db, 'routes', remoteDelivery.route_id));
            const motoboySnap = await transaction.get(doc(db, 'motoboys', adjustment.motoboy_id));
            if (!routeSnap.exists() || !motoboySnap.exists()) throw new Error('Rota ou motoboy não encontrado no servidor.');
            assertAuthorizedReturnPayment({adjustment, delivery:remoteDelivery,
              route:{...routeSnap.data(),id:routeSnap.id} as Route,
              motoboy:{...motoboySnap.data(),id:motoboySnap.id} as Motoboy});
          }
          if(!syncOwnerStillCurrent(actorUid,get().user?.uid))throw Error('A conta mudou. Reabra o acerto.');
          transaction.update(driverRef,{settlement_pending_by_date:pendingIndex});
          transaction.set(adjustmentRef, sanitizeForFirebase(adjustment));
          return adjustment;
        });
        if(!syncOwnerStillCurrent(actorUid,get().user?.uid))return;
        set((state) => ({
          motoboyAdjustments: [
            saved,
            ...state.motoboyAdjustments.filter((item) => item.id !== adjustment.id),
          ],
        }));
      },

      cancelMotoboyAdjustment: async (id) => {
        const current = get().motoboyAdjustments.find((item) => item.id === id);
        if (!current) throw new Error('Ajuste não encontrado.');
        const now = new Date().toISOString();
        const actor = get().user;
        const adjustmentRef = doc(db, 'motoboy_adjustments', id);
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(adjustmentRef);
          if (!snapshot.exists()) throw new Error('Ajuste não encontrado no servidor.');
          const remote = snapshot.data() as MotoboyAdjustment;
          if(remote.stock_supply_id)throw Error('Ajuste vinculado à coleta. Corrija pela origem da compra.');
          if (remote.status !== 'pending') {
            throw new Error(remote.status === 'incorporated' ? 'Ajuste já incorporado a um acerto.' : 'Ajuste já cancelado.');
          }
          const driverRef=doc(db,'motoboys',remote.motoboy_id),driver=await transaction.get(driverRef);
          if(driver.exists()){
            const index=freightPendingIndex(driver.data().settlement_pending_by_date);
            releaseFreightReservation(index,remote.operational_date,id);
            transaction.update(driverRef,{settlement_pending_by_date:index});
          }
          transaction.update(adjustmentRef, sanitizeForFirebase({
            status: 'cancelled',
            cancelled_at: now,
            cancelled_by_uid: actor?.uid || undefined,
            updated_at: now,
          }));
        });
        set((state) => ({
          motoboyAdjustments: state.motoboyAdjustments.map((item) => item.id === id ? {
            ...item,
            status: 'cancelled',
            cancelled_at: now,
            cancelled_by_uid: actor?.uid,
            updated_at: now,
          } : item),
        }));
      },

      closeMotoboySettlement: async (expense, adjustmentIds) => {
        if (expense.source_kind !== 'motoboy_settlement' || !expense.source_id) {
          throw new Error('Contrato de fechamento inválido.');
        }
        if (!/^motoboy:[^:]+:\d{4}-\d{2}-\d{2}$/.test(expense.source_id)) {
          throw new Error('Identidade do acerto inválida.');
        }
        const historical = await getDocs(query(
          collection(db, 'operational_expenses'),
          where('source_id', '==', expense.source_id),
        ));
        if (!historical.empty) throw new Error('Já existe um acerto para este motoboy e dia.');
        assertExplicitSettlementDisposition(expense);
        if(!expense.motoboy_id||!expense.operational_date)throw Error('Identidade do acerto inválida.');
        const pendingRemote=await getDocsFromServer(query(collection(db,'motoboy_adjustments'),where('motoboy_id','==',expense.motoboy_id),where('operational_date','==',expense.operational_date),where('status','==','pending')));
        assertCompleteSettlementAdjustments(pendingRemote.docs.map(s=>s.id),new Set(adjustmentIds),true);
        const settlementRef = doc(db, 'operational_expenses', settlementDocumentId(expense.source_id));
        const adjustmentRefs = [...new Set(adjustmentIds)].map((id) => doc(db, 'motoboy_adjustments', id));
        const includedIds = new Set(adjustmentIds);
        const localAdjustmentsAtStart = new Map(get().motoboyAdjustments
          .filter((item) => includedIds.has(item.id))
          .map((item) => [item.id, { ...item }] as const));
        if (localAdjustmentsAtStart.size !== adjustmentRefs.length) {
          throw new Error('Existem ajustes não carregados no acerto. Sincronize antes de fechar.');
        }
        const now = new Date().toISOString();
        await runTransaction(db, async (transaction) => {
          const settlementSnapshot = await transaction.get(settlementRef);
          if (settlementSnapshot.exists()) throw new Error('Acerto já confirmado em outro aparelho. Atualize a tela.');
          if(!expense.motoboy_id||!expense.operational_date||expense.source_id!==`motoboy:${expense.motoboy_id}:${expense.operational_date}`)throw Error('Identidade do acerto inválida.');
          const freightDriverRef=doc(db,'motoboys',expense.motoboy_id);
          const freightDriverSnap=await transaction.get(freightDriverRef);
          if(!freightDriverSnap.exists())throw Error('Motoboy do acerto não encontrado.');
          const pendingFreights=freightPendingIndex(freightDriverSnap.data().freight_pending_by_date);
          assertFreightIncluded(pendingFreights[expense.operational_date]||[],includedIds);
          const pendingAdjustments=freightPendingIndex(freightDriverSnap.data().settlement_pending_by_date);
          assertCompleteSettlementAdjustments(pendingAdjustments[expense.operational_date]||[],includedIds);
          const adjustmentSnapshots = [];
          for (const adjustmentRef of adjustmentRefs) adjustmentSnapshots.push(await transaction.get(adjustmentRef));
          const remoteAdjustmentRows:MotoboyAdjustment[]=[];
          for (const snapshot of adjustmentSnapshots) {
            if (!snapshot.exists()) throw new Error('Um ajuste pendente não existe mais. Atualize a tela.');
            const adjustment = { ...snapshot.data(), id: snapshot.id } as MotoboyAdjustment;
            assertRemoteSettlementAdjustment(adjustment, localAdjustmentsAtStart.get(snapshot.id));
            remoteAdjustmentRows.push(adjustment);
            if (adjustment.status !== 'pending' || adjustment.motoboy_id !== expense.motoboy_id || adjustment.operational_date !== expense.operational_date) {
              throw new Error('Um ajuste foi alterado em outro aparelho. Atualize antes de fechar.');
            }
          }
          assertSettlementQuotaSnapshot(expense,{...freightDriverSnap.data(),id:freightDriverSnap.id} as Motoboy,remoteAdjustmentRows);
          transaction.set(settlementRef, sanitizeForFirebase({ ...expense, id: settlementRef.id }));
          if(pendingFreights[expense.operational_date]||pendingAdjustments[expense.operational_date]){delete pendingFreights[expense.operational_date];delete pendingAdjustments[expense.operational_date];transaction.update(freightDriverRef,{freight_pending_by_date:pendingFreights,settlement_pending_by_date:pendingAdjustments,updated_at:now});}
          adjustmentRefs.forEach((adjustmentRef) => transaction.update(adjustmentRef, sanitizeForFirebase({
            status: 'incorporated',
            settlement_source_id: expense.source_id,
            incorporated_at: now,
            updated_at: now,
          })));
        });
        const saved = { ...expense, id: settlementRef.id };
        set((state) => ({
          operationalExpenses: [saved, ...state.operationalExpenses.filter((item) => item.source_id !== expense.source_id)],
          motoboyAdjustments: state.motoboyAdjustments.map((item) => adjustmentIds.includes(item.id) ? {
            ...item,
            status: 'incorporated',
            settlement_source_id: expense.source_id,
            incorporated_at: now,
            updated_at: now,
          } : item),
        }));
      },

      addOperationalExpense: async (expense) => {
        const previous = get().operationalExpenses;
        if (expense.source_id && previous.some((item) => item.source_id === expense.source_id)) {
          throw new Error('Esta despesa já foi lançada.');
        }
        // Acertos usam o mesmo documento por motoboy/competência em todos os aparelhos.
        // Nenhuma coleção nova e nenhum efeito financeiro antes da confirmação remota.
        if (expense.source_kind === 'motoboy_settlement') {
          if (!expense.source_id || !/^motoboy:[^:]+:\d{4}-\d{2}-\d{2}$/.test(expense.source_id)) {
            throw new Error('Identidade do acerto inválida.');
          }
          const historical = await getDocs(query(
            collection(db, 'operational_expenses'),
            where('source_id', '==', expense.source_id),
          ));
          if (!historical.empty) throw new Error('Já existe um acerto para este motoboy e dia.');
          assertExplicitSettlementDisposition(expense);
          const [,driverId,date]=expense.source_id.split(':');
          const pendingRemote=await getDocsFromServer(query(collection(db,'motoboy_adjustments'),where('motoboy_id','==',driverId),where('operational_date','==',date),where('status','==','pending')));
          assertCompleteSettlementAdjustments(pendingRemote.docs.map(s=>s.id),new Set(),true);
          const settlementRef = doc(db, 'operational_expenses', `settlement-${expense.source_id}`);
          await runTransaction(db, async (transaction) => {
            const existing = await transaction.get(settlementRef);
            if (existing.exists()) throw new Error('Acerto já confirmado em outro aparelho. Atualize a tela.');
            const [,driverId,date]=expense.source_id!.split(':');
            const driverSnap=await transaction.get(doc(db,'motoboys',driverId));
            if(!driverSnap.exists())throw Error('Motoboy do acerto não encontrado.');
            assertFreightIncluded(freightPendingIndex(driverSnap.data().freight_pending_by_date)[date]||[],new Set());
            assertCompleteSettlementAdjustments(freightPendingIndex(driverSnap.data().settlement_pending_by_date)[date]||[],new Set());
            transaction.set(settlementRef, sanitizeForFirebase({ ...expense, id: settlementRef.id }));
          });
          set((state) => ({ operationalExpenses: [
            { ...expense, id: settlementRef.id },
            ...state.operationalExpenses.filter((item) => item.source_id !== expense.source_id),
          ] }));
          return;
        }
        set((state) => ({ operationalExpenses: [expense, ...state.operationalExpenses] }));
        try {
          await setDoc(doc(db, 'operational_expenses', expense.id), sanitizeForFirebase(expense));
        } catch (error) {
          set((state) => ({ operationalExpenses: rollbackAddedEntity(state.operationalExpenses, expense) }));
          console.error(error);
          throw error;
        }
      },

      updateOperationalExpense: async (id, data, expectedUpdatedAt) => {
        const current = get().operationalExpenses.find((item) => item.id === id);
        if (!current) throw new Error('Despesa não encontrada.');
        assertEntityRevision(current, expectedUpdatedAt);
        if(current.source_id?.startsWith('purchase-freight:'))throw Error('Despesa vinculada a compra. Corrija pela origem.');
        if (isClosedSettlement(current) || data.source_kind === 'motoboy_settlement') {
          throw new Error('Acerto fechado é imutável. Use uma correção auditável.');
        }
        const ref = doc(db, 'operational_expenses', id);
        const next = { ...data, updated_at: nextEntityRevision(expectedUpdatedAt) };
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Despesa excluída em outro aparelho. Atualize a tela.');
          const remote = snapshot.data() as OperationalExpense;
          assertEntityRevision(remote,expectedUpdatedAt);
          if(remote.source_id?.startsWith('purchase-freight:'))throw Error('Despesa vinculada a compra. Corrija pela origem.');
          if (isClosedSettlement(remote)) throw new Error('Acerto fechado em outro aparelho não pode ser editado.');
          transaction.update(ref, patchForFirebase(next));
        });
        set((state) => ({ operationalExpenses: state.operationalExpenses.map((item) =>
          item.id === id ? { ...item, ...next } : item),
        }));
      },

      correctLinkedUberExpense: async (id,input) => {
        const actor=get().user;
        if(!actor||!isSuperadminUid(actor.uid))throw Error('Somente o proprietário pode corrigir um frete lançado.');
        const receipt=beginOperationalWrite('purchase',actor.uid);
        try{
          const plan=await commitLinkedUberCorrection(id,input,{uid:actor.uid,name:actor.displayName||undefined});
          if(get().user?.uid===actor.uid){
            set(state=>({
              stockSupplies:state.stockSupplies.map(s=>s.id===plan.supply.id&&Date.parse(s.updated_at)<=Date.parse(plan.supply.updated_at)?{...s,...plan.supplyPatch}:s),
              operationalExpenses:state.operationalExpenses.map(e=>e.id===id&&Date.parse(e.updated_at)<=Date.parse(plan.expense.updated_at)?{...e,...plan.expensePatch}:e)
            }));
          }
          finishOperationalWrite(actor.uid,receipt,'confirmed');
        }catch(error){finishOperationalWrite(actor.uid,receipt,'failed');throw error;}
      },

      deleteOperationalExpense: async (id) => {
        const current = get().operationalExpenses.find((item) => item.id === id);
        if (isClosedSettlement(current)) throw new Error('Acerto fechado não pode ser excluído.');
        const ref = doc(db, 'operational_expenses', id);
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Despesa já excluída em outro aparelho. Atualize a tela.');
          const remote = snapshot.data() as OperationalExpense;
          if(remote.source_id?.startsWith('purchase-freight:'))throw Error('Despesa vinculada a compra. Corrija pela origem.');
          if (isClosedSettlement(remote)) throw new Error('Acerto fechado em outro aparelho não pode ser excluído.');
          transaction.delete(ref);
        });
        set((state) => ({ operationalExpenses: state.operationalExpenses.filter((item) => item.id !== id) }));
      },

      addIfoodPendingConfirmations: async (items) => {
        if (!items.length) return;

        const previous = get().ifoodPendingConfirmations;
        const normalizeDigits = (value?: string) =>
          (value || '').replace(/\D/g, '');

        const samePendingIdentity = (
          left: IfoodPendingConfirmation,
          right: IfoodPendingConfirmation,
        ) => {
          const leftDelivery = left.delivery_id?.trim();
          const rightDelivery = right.delivery_id?.trim();

          if (
            leftDelivery &&
            rightDelivery &&
            leftDelivery === rightDelivery
          ) {
            return true;
          }

          const leftIfood = normalizeDigits(left.ifood_id);
          const rightIfood = normalizeDigits(right.ifood_id);

          if (
            leftIfood &&
            rightIfood &&
            leftIfood === rightIfood
          ) {
            return true;
          }

          const leftOrder = normalizeDigits(left.order_id);
          const rightOrder = normalizeDigits(right.order_id);

          if (
            !leftIfood &&
            !rightIfood &&
            leftOrder &&
            rightOrder &&
            leftOrder === rightOrder
          ) {
            if (
              left.route_id &&
              right.route_id &&
              left.route_id !== right.route_id
            ) {
              return false;
            }

            return true;
          }

          return false;
        };

        const working = [...previous];
        const changed = new Map<
          string,
          IfoodPendingConfirmation
        >();

        for (const incoming of items) {
          const duplicateInsideBatch = [
            ...changed.values(),
          ].find((item) =>
            samePendingIdentity(item, incoming),
          );

          if (duplicateInsideBatch) {
            continue;
          }

          const existingIndex = working.findIndex(
            (item) =>
              samePendingIdentity(item, incoming),
          );

          if (existingIndex >= 0) {
            const existing = working[existingIndex];
            const resolved =
              existing.status === 'resolved';

            const merged: IfoodPendingConfirmation = {
              ...existing,

              order_id:
                incoming.order_id ||
                existing.order_id,

              ifood_id:
                incoming.ifood_id ||
                existing.ifood_id,

              confirmation_code:
                incoming.confirmation_code ||
                existing.confirmation_code,

              customer_name:
                incoming.customer_name ||
                existing.customer_name,

              value:
                incoming.value ??
                existing.value,

              note:
                incoming.note ||
                existing.note,

              delivery_id:
                incoming.delivery_id ||
                existing.delivery_id,

              route_id:
                incoming.route_id ||
                existing.route_id,

              route_name:
                incoming.route_name ||
                existing.route_name,

              source_kind:
                incoming.source_kind === 'route'
                  ? 'route'
                  : existing.source_kind ||
                    incoming.source_kind,

              status: resolved
                ? 'resolved'
                : existing.status ||
                  incoming.status ||
                  'pending',

              resolved_at: resolved
                ? existing.resolved_at
                : existing.resolved_at,

              created_at:
                existing.created_at ||
                incoming.created_at,

              updated_at: new Date().toISOString(),
            };

            working[existingIndex] = merged;
            changed.set(merged.id, merged);
            continue;
          }

          const created: IfoodPendingConfirmation = {
            ...incoming,
            status: incoming.status || 'pending',
            updated_at:
              incoming.updated_at ||
              new Date().toISOString(),
          };

          working.unshift(created);
          changed.set(created.id, created);
        }

        if (!changed.size) return;
        if (changed.size > 150) {
          throw new Error('Muitas confirmações em um único lote. Divida em grupos menores.');
        }

        const candidates = [...changed.values()];
        const saved = await runTransaction(db, async (transaction) => {
          // Verificar o status no SERVIDOR impede ressuscitar uma confirmação
          // resolvida em outro aparelho por causa de uma store desatualizada.
          const refs = candidates.map((item) => doc(db, 'ifood_pending_confirmations', item.id));
          const snapshots = await Promise.all(refs.map((ref) => transaction.get(ref)));
          const reconciled = candidates.map((item, index) => reconcileIfoodConfirmation(
            snapshots[index].exists() ? snapshots[index].data() as IfoodPendingConfirmation : undefined,
            item,
          ));
          reconciled.forEach((item, index) => {
            const current = snapshots[index];
            if (current.exists() && current.data().status === 'resolved') {
              // Não tocar em confirmação já resolvida evita até atualizar seu timestamp.
              return;
            }
            transaction.set(refs[index], sanitizeForFirebase(item), { merge: true });
          });
          return reconciled;
        });
        // Atualizar apenas os itens persistidos, sem restaurar um snapshot antigo
        // da store que possa apagar alterações concorrentes da sessão.
        set((state) => {
          const authoritative = new Map(saved.map((item) => [item.id, item]));
          const retained = state.ifoodPendingConfirmations.filter((item) => !authoritative.has(item.id));
          return { ifoodPendingConfirmations: [...saved, ...retained] };
        });

      },

      updateIfoodPendingConfirmation: async (id, data) => {
        const now = new Date().toISOString();
        const ref = doc(db, 'ifood_pending_confirmations', id);
        const saved = await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Confirmação excluída em outro aparelho. Atualize a lista.');
          const remote = snapshot.data() as IfoodPendingConfirmation;
          const next: IfoodPendingConfirmation = {
            ...remote,
            ...data,
            id,
            updated_at: now,
          };
          // Restauração é uma ação manual explícita da Central, nunca da geração da rota.
          const patch = sanitizeForFirebase({ ...data, updated_at: now });
          if (data.status === 'pending' && Object.prototype.hasOwnProperty.call(data, 'resolved_at') && data.resolved_at === undefined) {
            patch.resolved_at = deleteField();
          }
          transaction.update(ref, patch);
          return next;
        });
        set((state) => ({
          ifoodPendingConfirmations: state.ifoodPendingConfirmations.map((item) => item.id === id ? saved : item),
        }));

      },

      deleteIfoodPendingConfirmation: async (id) => {
        const previous = get().ifoodPendingConfirmations;
        const removed = previous.find((item) => item.id === id);
        const previousIndex = previous.findIndex((item) => item.id === id);
        set((state) => ({
          ifoodPendingConfirmations: state.ifoodPendingConfirmations.filter(
            (item) => item.id !== id,
          ),
        }));

        try {
          await deleteDoc(doc(db, 'ifood_pending_confirmations', id));
        } catch (error) {
          set((state) => ({ ifoodPendingConfirmations: rollbackDeletedEntity(state.ifoodPendingConfirmations, removed, previousIndex) }));
          console.error(error);
          throw error;
        }
      },

      addCustomer: async (customer) => {
        const customerWithTimestamp: Customer = { ...customer, updated_at: new Date().toISOString() };
        set((state) => ({ customers: [customerWithTimestamp, ...state.customers] }));
        try {
          const safeData = sanitizeForFirebase(customerWithTimestamp);
          await setDoc(doc(db, 'customers', customer.id), safeData);
        } catch (error) {
          set((state) => ({ customers: rollbackAddedEntity(state.customers, customerWithTimestamp) }));
          console.error(error);
          throw error;
        }
      },

      updateCustomer: async (id, updatedData, expectedUpdatedAt) => {
        const previousCustomer = get().customers.find((item) => item.id === id);
        if (!previousCustomer) throw new Error('Cliente não encontrado.');
        assertEntityRevision(previousCustomer, expectedUpdatedAt);
        if (updatedData.receivable_authority !== undefined && !isSuperadminUid(get().user?.uid)) throw new Error('Somente o responsável pela loja pode liberar o recebimento posterior.');
        const dataWithTimestamp: Partial<Customer> = { ...updatedData, updated_at: nextEntityRevision(expectedUpdatedAt) };
        const optimisticCustomer: Customer = { ...previousCustomer, ...dataWithTimestamp };
        set((state) => ({
          customers: state.customers.map((c) => c.id === id ? optimisticCustomer : c)
        }));
        try {
          const safeData = sanitizeForFirebase(dataWithTimestamp);
          await queueEntityWrite('customers', id, () => expectedUpdatedAt===undefined ? updateDoc(doc(db, 'customers', id), safeData) : guardedEntityUpdate(db,'customers',id,safeData,expectedUpdatedAt));
        } catch (error) {
          set((state) => ({ customers: rollbackUpdatedEntity(state.customers, previousCustomer, optimisticCustomer) }));
          console.error(error);
          throw error;
        }
      },

      addCustomerRelationshipNote: async (customerId, input, noteId) => {
        const previous = get().customers.find(item => item.id === customerId);
        if (!previous || !activeCustomer(previous)) throw new Error('Cliente não encontrado.');
        const id = noteId || `rn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
        const notes = relationshipNotes(previous);
        if ((previous.relationship_notes ?? []).length >= RELATIONSHIP_NOTES_STORED_MAX) throw new Error('Este cliente atingiu o limite de registros de relacionamento. Revise o histórico antes de registrar outro.');
        const next = appendRelationshipNote(notes, { ...input, actorUid: get().user?.uid }, id, new Date().toISOString());
        // Idempotente: mesmo id ou mesmo texto no mesmo escopo. Não comparar tamanhos: no limite
        // (RELATIONSHIP_NOTES_MAX) o registro novo entra e o mais antigo sai, e o tamanho não muda.
        const added = next.find(note => note.id === id);
        if (!added || notes.some(note => note.id === id)) return;
        // A cópia local acompanha exatamente o servidor (arrayUnion só acrescenta): sem corte local que divergiria.
        const optimistic: Customer = { ...previous, relationship_notes: [...(previous.relationship_notes ?? []), added], updated_at: nextEntityRevision(previous.updated_at ?? null) };
        // Registro local imediato; a escrita usa a fila durável e arrayUnion (sem sobrescrever outras anotações).
        set(state => ({ customers: state.customers.map(item => item.id === customerId ? optimistic : item) }));
        try {
          await queueEntityWrite('customers', customerId, () =>
            updateDoc(doc(db, 'customers', customerId), { relationship_notes: arrayUnion(added), updated_at: optimistic.updated_at }));
        } catch (error) {
          // Desfaz só a nota que falhou: outra nota registrada logo depois (ainda pendente ou já gravada) é preservada.
          set(state => ({ customers: state.customers.map(item => item.id !== customerId ? item : {
            ...item,
            relationship_notes: (item.relationship_notes ?? []).filter(note => note?.id !== id),
            ...(item.updated_at === optimistic.updated_at ? { updated_at: previous.updated_at } : {}),
          }) }));
          console.error(error);
          throw error;
        }
      },

      registerReceivablePayment: async (batchId, parts) => {
        const owner=get().user?.uid;
        if(!owner||!isSuperadminUid(owner))throw Error('Somente o responsável pela loja registra recebimentos.');
        if(!parts.length)return;
        const at=new Date().toISOString();
        // Todos os pedidos escolhidos na mesma transação: ou entram juntos, ou nenhum.
        const results=await queueEntityWrite('deliveries',parts[0].id,()=>runTransaction(db,async tx=>{
          if(!syncOwnerStillCurrent(owner,get().user?.uid))throw Error('A conta mudou. Reabra a ficha.');
          const refs=parts.map(part=>doc(db,'deliveries',part.id));
          const snaps=await Promise.all(refs.map(ref=>tx.get(ref)));
          return parts.flatMap((part,index)=>{
            const snap=snaps[index];
            if(!snap.exists())throw Error('Um dos pedidos não foi encontrado. Sincronize e confira.');
            const current={...snap.data(),id:snap.id} as Delivery;
            const patch=applyReceipt(current,{id:batchId,cents:part.cents,at,actor_uid:owner});
            if(!patch)return [{id:part.id,patch:{deferred_payment:current.deferred_payment,is_paid:current.is_paid,payment_state:current.payment_state} as Partial<Delivery>}];
            const stamped={...patch,updated_at:nextEntityRevision(current.updated_at??null)};
            tx.update(refs[index],sanitizeForFirebase(stamped));
            return [{id:part.id,patch:stamped}];
          });
        }));
        set(state=>({deliveries:state.deliveries.map(item=>{const found=results.find(result=>result.id===item.id);return found?{...item,...found.patch}:item;})}));
      },

      setReceivableDueDate: async (deliveryId, date) => {
        const owner=get().user?.uid;
        if(!owner||!isSuperadminUid(owner))throw Error('Somente o responsável pela loja define a previsão.');
        if(date!==null&&!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('Confira a data.');
        const patch=await queueEntityWrite('deliveries',deliveryId,()=>runTransaction(db,async tx=>{
          if(!syncOwnerStillCurrent(owner,get().user?.uid))throw Error('A conta mudou. Reabra a ficha.');
          const ref=doc(db,'deliveries',deliveryId),snap=await tx.get(ref);
          const current=snap.exists()?snap.data() as Delivery:undefined;
          if(!current?.deferred_payment)throw Error('Este pedido não está combinado para receber depois.');
          const previous=current.deferred_payment.due_date;
          const next={deferred_payment:{...current.deferred_payment,due_date:date,...(previous&&previous!==date?{due_history:[...(current.deferred_payment.due_history??[]),{date:previous,replaced_at:new Date().toISOString()}]}:{})},updated_at:nextEntityRevision(current.updated_at??null)};
          tx.update(ref,sanitizeForFirebase(next));
          return next;
        }));
        set(state=>({deliveries:state.deliveries.map(item=>item.id===deliveryId?{...item,...patch}:item)}));
      },

      acknowledgePreparationReview: async (deliveryId,eventId,selected) => {
        const owner=get().user?.uid;
        const acknowledged = await queueEntityWrite('deliveries',deliveryId,()=>runTransaction(db,async tx=>{
          if(!syncOwnerStillCurrent(owner,get().user?.uid))throw Error('A conta mudou. Reabra o pedido.');
          const ref=doc(db,'deliveries',deliveryId),snap=await tx.get(ref);
          const current=snap.exists()?{...snap.data(),id:snap.id} as Delivery:undefined;
          if(!owner||!current||current.completed||current.site_commercial_revision_fence||isCancelledSiteDelivery(current))throw Error('Pedido indisponível para revisão.');
          const patch=confirmPreparationReview(current,eventId,selected,new Date().toISOString());
          const record=buildAtomicPreparationReviewRecord({...current,...patch});
          const out=record?doc(db,'integration_outbox',encodeURIComponent(record.event_id)):null;
          const existing=out?await tx.get(out):null;
          if(existing?.exists()&&(!record||existing.data()?.causation_id!==record.causation_id||
            existing.data()?.occurred_at!==record.occurred_at||existing.data()?.entity_id!==deliveryId))throw Error('Confirmação de revisão conflitante.');
          if(!syncOwnerStillCurrent(owner,get().user?.uid))throw Error('A conta mudou. Reabra o pedido.');
          if(patch)tx.update(ref,patch);
          if(out&&record&&!existing?.exists())tx.set(out,record);
          return patch??{preparation_review:current.preparation_review,preparation_checklist:current.preparation_checklist??[]};
        }));
        set(state=>({deliveries:state.deliveries.map(item=>item.id===deliveryId&&item.preparation_review?.event_id===eventId?{...item,...acknowledged}:item)}));
      },

      togglePreparationItem: async (deliveryId, key, checked) => {
        const previous = get().deliveries.find(item => item.id === deliveryId);
        if (!previous) throw new Error('Entrega não encontrada.');
        if (previous.preparation_ready_at||previous.pickup_ready_at) throw new Error('Pedido já marcado como pronto.');
        if(previous.site_commercial_revision_fence||hasPendingPreparationReview(previous))throw Error('Confira primeiro a revisão atual.');
        const current = new Set(previous.preparation_checklist ?? []);
        if (current.has(key) === checked) return;
        const now = new Date().toISOString();
        const applyKey = (list: readonly string[] | undefined, on: boolean) => { const next = new Set(list ?? []); if (on) next.add(key); else next.delete(key); return [...next]; };
        // Local imediato; no servidor só este item muda (dois aparelhos marcando itens diferentes não se sobrescrevem).
        set(state => ({ deliveries: state.deliveries.map(item => item.id === deliveryId ? { ...item, preparation_checklist: applyKey(item.preparation_checklist, checked), updated_at: now } : item) }));
        try {
          await queueEntityWrite('deliveries', deliveryId, () => {
            const ref=doc(db,'deliveries',deliveryId);
            const fields={preparation_checklist: checked ? arrayUnion(key) : arrayRemove(key),updated_at:now};
            if(previous.source_system!=='dfl_site')return updateDoc(ref,fields);
            // Com conexão a marca é conferida contra a revisão; sem conexão ela entra
            // na fila local: prontidão e saída continuam exigindo leitura remota.
            return runTransaction(db,async tx=>{
              const current=await tx.get(ref);
              if(!current.exists()||current.data().site_commercial_revision_fence||hasPendingPreparationReview({...current.data(),id:deliveryId} as Delivery))throw Error('Confira a revisão comercial antes de continuar.');
              tx.update(ref,fields);
            }).catch(error=>{
              if(!isOfflineFailure(error,typeof navigator==='undefined'||navigator.onLine))throw error;
              return updateDoc(ref,fields);
            });
          });
        } catch (error) {
          set(state => ({ deliveries: state.deliveries.map(item => item.id === deliveryId ? { ...item, preparation_checklist: applyKey(item.preparation_checklist, !checked), ...(item.updated_at === now ? { updated_at: previous.updated_at } : {}) } : item) }));
          throw error;
        }
      },

      mergeCustomers: async (sourceId, targetId) => {
        // Nenhuma alteração otimista: o servidor verifica revisões, vínculos e evidência.
        const result=await customerIdentityRequest({action:'merge',sourceId,targetId,automatic:false});
        await get().initData();
        return {deliveriesMoved:result.deliveriesMoved||0};
      },

      findOrCreateCustomer: (name, details) => {
        const rawName = name.trim();
        if (!rawName) return Promise.resolve('');
        // A fila de concorrencia acompanha a identidade completa, nao o telefone isolado.
        // Pessoas com o mesmo telefone mas endereco/nome diferentes nao disputam um cadastro.
        const normalizedPhone = normalizeCustomerPhone(details?.phone);
        const normalizedAddress = normalizeCustomerAddress(details?.address);
        const normalizedName = normalizeCustomerName(rawName);
        const flightKey = normalizedAddress
          ? `identity:${normalizedName}|${normalizedAddress}`
          : `identity:${normalizedName}|sem-endereco|${normalizedPhone}`;
        const pending = customerCreationFlights.get(flightKey);
        if (pending) {
          return pending.catch(() => '').then(() =>
            get().findOrCreateCustomer(name, details));
        }
        const r227CustomerStartedAt = Date.now();
        const rawOperation = (async (): Promise<string> => {

        const previousCustomers = get().customers;
        const now = new Date().toISOString();

        const preferredCandidate =
          details?.preferredCustomerId
            ? previousCustomers.find(
                (customer) =>
                  customer.id ===
                  details.preferredCustomerId,
              )
            : undefined;

        if (details?.preferredCustomerId && (!preferredCandidate || !activeCustomer(preferredCandidate))) {
          throw new Error('Cliente selecionado não está mais disponível. Atualize a lista e selecione novamente.');
        }

        // Um item escolhido anteriormente no autocomplete não é autoridade.
        // Se nome, telefone ou endereço mudaram, a identidade deve ser
        // revalidada antes de reutilizar e enriquecer o cadastro antigo.
        // R195: vínculo explícito para destino temporário. Confere identidade
        // ANTES de qualquer enriquecimento/criação e não modifica customers.
        if (details?.temporaryCustomerId) {
          const selectedId = details.temporaryCustomerId;
          const chosen = await runTransaction(db, async tx => {
            const snap = await tx.get(doc(db, 'customers', selectedId));
            return assertActiveCustomerRecord(snap.exists() ? {...snap.data(), id: snap.id} as Customer : undefined, selectedId);
          });
          assertTemporaryCustomerBinding({
            origin: details.origin,
            selectedId: details.temporaryCustomerId,
            preferredId: details.preferredCustomerId,
            persistedId: chosen?.id,
            namesMatch: !!chosen && normalizeCustomerName(chosen.name) === normalizedName,
            currentPhone: normalizedPhone,
            allowedPhones: chosen ? customerPhones(chosen).map(item => normalizeCustomerPhone(item.number)) : [],
          });
          return chosen!.id;
        }

        // R309: escolha EXPLICITA no autocomplete pode reutilizar mesmo cliente
        // com novo endereco, SOMENTE com nome-base exato E telefone completo
        // previamente confirmado. iFood continua sob a regra de endereco estrito.
        const explicitPhoneSelection = Boolean(
          preferredCandidate && details?.preferredCustomerId && details?.origin !== 'ifood' &&
          normalizedPhone.length >= 10 && normalizedPhone.length <= 11 &&
          normalizeCustomerName(preferredCandidate.name) === normalizedName &&
          customerPhones(preferredCandidate).some(item => normalizeCustomerPhone(item.number) === normalizedPhone)
        );
        const preferredCustomer =
          preferredCandidate &&
          (explicitPhoneSelection || customerIdentityEvidence(
            preferredCandidate,
            rawName,
            {
              address: details?.address,
              phone: details?.phone,
            },
          ).reusable)
            ? preferredCandidate
            : undefined;

        // Explicit selection must never silently fall through to a homonym or
        // create another customer. A marketplace-only record with no contact
        // can be reused without enrichment when its own origin and name agree.
        if(preferredCandidate&&!preferredCustomer){
          const marketplaceOnly=(details?.origin==='food99'||details?.origin==='keeta')&&preferredCandidate.origin===details.origin&&!normalizedPhone&&!normalizedAddress;
          if(!marketplaceOnly)throw Error('Os dados não comprovam o vínculo selecionado. Confira o cliente e o destino.');
          const selectedId=preferredCandidate.id,owner=get().user?.uid;
          return runTransaction(db,async tx=>{
            const snap=await tx.get(doc(db,'customers',selectedId));
            const chosen=assertActiveCustomerRecord(snap.exists()?{...snap.data(),id:snap.id} as Customer:undefined,selectedId);
            if(get().user?.uid!==owner||!owner||chosen.origin!==details?.origin||normalizeCustomerName(chosen.name)!==normalizedName)throw Error('Identidade ou sessão alterada. Selecione novamente.');
            return chosen.id;
          });
        }
        const existing =
          preferredCustomer ||
          findStrongCustomer(
            previousCustomers,
            rawName,
            {
              address: details?.address,
              phone: details?.phone,
            },
          );

        const derivedNeighborhood =
          extractCustomerNeighborhood(
            details?.address,
          );

        const enrichExisting = async (
          candidate: Customer,
        ) => {
          const saved = await queueEntityWrite('customers', candidate.id, () => runTransaction(db, async tx => {
          const ref = doc(db, 'customers', candidate.id);
          const snap = await tx.get(ref);
          const customer = assertActiveCustomerRecord(snap.exists() ? {...snap.data(), id: snap.id} as Customer : undefined, candidate.id);
          assertEntityRevision(customer, candidate.updated_at ?? null);
          const currentExplicitSelection = Boolean(
            explicitPhoneSelection && customer.id === preferredCandidate?.id &&
            normalizeCustomerName(customer.name) === normalizedName &&
            customerPhones(customer).some(item => normalizeCustomerPhone(item.number) === normalizedPhone)
          );
          const evidence = {address: details?.address, phone: details?.phone};
          const reusable = (preferredCustomer?.id === customer.id &&
            (currentExplicitSelection || customerIdentityEvidence(customer, rawName, evidence).reusable)) ||
            Boolean(findStrongCustomer([customer], rawName, evidence));
          if (!reusable) throw new Error('Identidade do cliente mudou. Confira o cadastro antes de continuar.');

          const updatedFields: Partial<Customer> = {};

          /*
           * Cadastro selecionado/reutilizado é enriquecido.
           * Campo vazio nunca apaga dado bom já existente.
           */
          if (!customer.address && details?.address?.trim()) {
            updatedFields.address = details.address.trim();
          }

          // Destino adicional de cliente escolhido (nunca por telefone isolado).
          // Preserva o primeiro endereco e o principal; evita duplicar o destino.
          if (currentExplicitSelection && details?.address?.trim()) {
            const oldAddresses = customerAddresses(customer);
            const candidateAddress = details.address.trim();
            const contacts = customerContactPayload(
              customerPhones(customer),
              [...oldAddresses, {
                id: `addr-r309-${Date.now()}-${Math.random().toString(36).slice(2,9)}`,
                address: candidateAddress,
                neighborhood: derivedNeighborhood,
                maps_link: details.mapsLink?.trim() || undefined,
                label: 'Outro destino',
                primary: false,
              }],
            );
            if ((contacts.addresses?.length || 0) > oldAddresses.length) {
              updatedFields.addresses = contacts.addresses;
              if (!customer.address) updatedFields.address = contacts.address;
              if (!customer.neighborhood) updatedFields.neighborhood = contacts.neighborhood;
            }
          }

          if (!customer.maps_link && details?.mapsLink?.trim() &&
              (!customer.address || customer.address === details?.address)) {
            updatedFields.maps_link = details.mapsLink.trim();
          }

          if (details?.confirmationCode?.trim() && details.confirmationCode.trim() !== customer.last_confirmation_code) {
            updatedFields.last_confirmation_code =
              details.confirmationCode.trim();
          }

          // EN02: a observação digitada num PEDIDO pertence ao pedido. Nunca é gravada no
          // cadastro do cliente (seria herdada por outros endereços e pedidos).

          if (derivedNeighborhood && !customer.neighborhood) {
            updatedFields.neighborhood = derivedNeighborhood;
          }

          // R304: reutilizar cliente em outra origem nao altera sua origem
          // historica nem exige escrita remota apenas para trocar etiqueta.

          if (!customer.phone && normalizedPhone.length >= 10) {
            updatedFields.phone = normalizedPhone;
          }

          // Revalidar em leitura remota, mas nunca gravar cadastro inalterado.
          if (!Object.keys(updatedFields).length) return customer;
          updatedFields.updated_at = nextEntityRevision(customer.updated_at ?? null);
          tx.update(ref, sanitizeForFirebase(updatedFields));
          return {...customer, ...updatedFields};
          }));
          // Não sobrescrever atualização mais recente recebida por listener.
          set(state => ({
            customers: state.customers.map(current =>
              current.id === candidate.id && current.updated_at === candidate.updated_at && activeCustomer(current)
                ? saved : current),
          }));
          return saved.id;
        };

        if (existing) {
          return enrichExisting(existing);
        }

        /*
         * Segunda leitura do estado é importante:
         * outra criação pode ter inserido o cliente enquanto
         * esta operação ainda preparava os dados.
         */
        const rechecked = findStrongCustomer(
          get().customers,
          rawName,
          {
            address: details?.address,
            phone: details?.phone,
          },
        );

        if (rechecked) {
          return enrichExisting(rechecked);
        }

        const currentCustomers = get().customers;

        const customerName = nextCustomerName(
          currentCustomers,
          rawName,
        );

        const newCustomer: Customer = {
          id: `customer-${Date.now()}-${Math.random()
            .toString(36)
            .slice(2, 8)}`,

          name: customerName,
          origin: details?.origin || 'loja',
          neighborhood: derivedNeighborhood,

          address:
            details?.address?.trim() ||
            undefined,

          maps_link:
            details?.mapsLink?.trim() ||
            undefined,

          last_confirmation_code:
            details?.confirmationCode?.trim() ||
            undefined,

          // EN02: observação do pedido não vira observação permanente do cliente.

          phone:
            normalizedPhone.length >= 10 ? normalizedPhone : undefined,

          createdAt: now,
          updated_at: now,
        };

        set((state) => ({
          customers: [
            newCustomer,
            ...state.customers,
          ],
        }));

        try {
          await setDoc(
            doc(
              db,
              'customers',
              newCustomer.id,
            ),
            sanitizeForFirebase(newCustomer),
          );

          return newCustomer.id;
        } catch (error) {
          set((state) => ({
            customers: state.customers.filter(
              (customer) =>
                customer.id !== newCustomer.id,
            ),
          }));

          console.error(
            'Erro ao criar cliente:',
            error,
          );

          throw error;
        }
        })();
        const operation = rawOperation.then(
          (value) => { recordActionLatency('customer_upsert', Date.now() - r227CustomerStartedAt, 'confirmed'); return value; },
          (error) => { recordActionLatency('customer_upsert', Date.now() - r227CustomerStartedAt, 'failed'); throw error; },
        );
        customerCreationFlights.set(flightKey, operation);
        void operation.finally(() => {
          if (customerCreationFlights.get(flightKey) === operation) {
            customerCreationFlights.delete(flightKey);
          }
        }).catch(() => {});
        return operation;
      },
    }),
    {
      name: financialEpochBuild?FINANCIAL_CACHE_KEY:'dfl-entregas-cofre-offline',
      // No servidor (sem window) a abertura falha e o persist fica inativo, como antes.
      storage: typeof window === 'undefined' ? undefined : operationalPersistStorage(() => window.localStorage),
      partialize: (state) => ({
        routes: state.routes,
        deliveries: state.deliveries,
        syncCheckpoint: state.syncCheckpoint,
        customers: state.customers,
        motoboys: state.motoboys,
        fuelings: state.fuelings,
        // Cache local operacional: mantém a experiência offline,
        // mas evita serializar indefinidamente históricos grandes
        // a cada atualização do Zustand.
        stockSupplies: stableHead(state.stockSupplies, 150),
        stockSuppliers: state.stockSuppliers,
        teamMembers: state.teamMembers,
        stockProducts: state.stockProducts,
        stockMovements: stableHead(state.stockMovements, 500),
        ifoodPendingConfirmations: state.ifoodPendingConfirmations,
        operationalExpenses: state.operationalExpenses,
        motoboyAdjustments: state.motoboyAdjustments,
        isPrivacyMode: state.isPrivacyMode,
        routeAlertsEnabled: state.routeAlertsEnabled,
        theme: state.theme,
        storeSettings: state.storeSettings
      }),
      onRehydrateStorage: () => (state) => {
        // O cache local de versões antigas passa pela mesma leitura de ativo × arquivado.
        if (state?.stockProducts) state.stockProducts = state.stockProducts.map(readStockProduct);
        state?.setHasHydrated(true);
      },
    }
  )
);

// Busca, mapas e validação leem o município da mesma configuração.
useAppStore.subscribe(state => setOperationRegion(state.storeSettings.operationCity, state.storeSettings.operationUf));

/** R19 — mudança de rota interrompida (app fechado, rede caída) deixa recibo: vira aviso, nunca sumiço. */
for (const name of ['moveRouteStop', 'updateRoute', 'deleteRoute', 'closeRoute'] as const) {
  const action = useAppStore.getState()[name] as (...args: unknown[]) => Promise<unknown>;
  useAppStore.setState({
    [name]: (...args: unknown[]) => observeOperationalWrite('route_change', useAppStore.getState().user?.uid, () => action(...args)),
  } as Partial<AppState>);
}

/** R19 — recusa por cópia velha se resolve sozinha: relê o servidor e pede um novo toque.
 * Nenhuma gravação é repetida automaticamente. */
for (const name of ['updateDelivery', 'moveRouteStop', 'updateRoute', 'deleteRoute', 'closeRoute', 'setRouteDepartureReady', 'startRoute'] as const) {
  const action = useAppStore.getState()[name] as (...args: unknown[]) => Promise<unknown>;
  useAppStore.setState({
    [name]: async (...args: unknown[]) => {
      try { return await action(...args); }
      catch (error) {
        if (!isStaleRecordError(error)) throw withReadableMessage(error);
        await useAppStore.getState().initData();
        if (useAppStore.getState().syncError) throw error;
        throw new Error(STALE_RECOVERED_MESSAGE);
      }
    },
  } as Partial<AppState>);
}
