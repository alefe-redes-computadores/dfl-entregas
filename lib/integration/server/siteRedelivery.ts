import 'server-only';
import { adminDb } from './admin';
import { integrationEventFingerprint, assertIntegrationReceipt } from './receiptIntegrity';
import { externalIdentityLinkId, INTEGRATION_COLLECTIONS } from '../identity';
import { siteDeliveryId } from '../site-order';
import type { IntegrationEventEnvelope } from '../contracts';
import { acceptRedeliveryFee, applyRedeliveryRequest } from '@/lib/operation/redelivery-request';

/** Desligado por padrão: só recebe quando a loja já tiver onde decidir o pedido do cliente. */
export const redeliveryRequestEnabled = () => process.env.DFL_REDELIVERY_REQUEST_ENABLED === '1';

export async function consumeSiteRedelivery(event: IntegrationEventEnvelope) {
  if (!redeliveryRequestEnabled()) throw new Error('REDELIVERY_REQUEST_DISABLED');
  const payload = (event.payload || {}) as Record<string, unknown>;
  const orderId = event.entity_id;
  if ((event.event_type !== 'order.redelivery_requested' && event.event_type !== 'order.redelivery_fee_accepted') ||
      event.source_system !== 'dfl_site' || event.entity_type !== 'order' || !/^[A-Za-z0-9_-]{1,160}$/.test(orderId)) {
    throw new Error('REDELIVERY_REQUEST_INVALID');
  }
  const id = siteDeliveryId(orderId);
  const fingerprint = integrationEventFingerprint(event);
  const ref = adminDb.collection('deliveries').doc(id);
  const inbox = adminDb.collection(INTEGRATION_COLLECTIONS.inbox).doc(encodeURIComponent(event.event_id));
  const link = adminDb.collection(INTEGRATION_COLLECTIONS.identities).doc(externalIdentityLinkId({
    source_system: 'dfl_site', external_entity_type: 'order', external_entity_id: orderId }));
  return adminDb.runTransaction(async tx => {
    const [seen, linked, snap] = await Promise.all([tx.get(inbox), tx.get(link), tx.get(ref)]);
    const data = snap.data() || {}, identity = linked.data() || {};
    if (!snap.exists || !linked.exists || identity.local_entity_id !== id || identity.external_entity_id !== orderId ||
        identity.source_system !== 'dfl_site' || data.source_system !== 'dfl_site' || data.external_order_id !== orderId) {
      throw new Error('REDELIVERY_ORDER_UNKNOWN');
    }
    if (seen.exists) { assertIntegrationReceipt(event, seen.data(), 'delivery', id, fingerprint); return { already_processed: true }; }
    const next = event.event_type === 'order.redelivery_requested'
      ? applyRedeliveryRequest(data, payload, event.occurred_at)
      : acceptRedeliveryFee(data, payload);
    const now = new Date().toISOString();
    if (next) tx.update(ref, { redelivery_request: next, updated_at: now });
    tx.create(inbox, { event_id: event.event_id, event_type: event.event_type, source_system: event.source_system,
      entity_type: event.entity_type, entity_id: orderId, schema_version: event.schema_version,
      event_fingerprint_v1: fingerprint, local_entity_type: 'delivery', local_entity_id: id, status: 'processed', received_at: now, processed_at: now, updated_at: now });
    return { already_processed: false };
  });
}
