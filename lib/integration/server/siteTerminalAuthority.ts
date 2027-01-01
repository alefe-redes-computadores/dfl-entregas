import 'server-only';
import type { Transaction } from 'firebase-admin/firestore';
import { adminDb } from './admin';

type Row = Record<string, unknown>;
const terminal = (value: unknown) => /^(finalizado|finalizada|concluido|concluida)$/.test(
  String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase());
const validAt = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value));

/** Recover from the persisted, authenticated inbound receipt, not the display
 * status alone. No transport ACK, physical handoff or payment is inferred. */
export async function siteTerminalProof(tx: Transaction, id: string, delivery: Row) {
  if (delivery.source_system !== 'dfl_site' || delivery.completed !== true ||
      delivery.operational_completion_source !== 'dfl_site' ||
      !terminal(delivery.site_order_status) || !validAt(delivery.completed_at) ||
      typeof delivery.external_order_id !== 'string' || !delivery.external_order_id.trim() ||
      !Array.isArray(delivery.site_order_timeline)) return null;
  const candidates = delivery.site_order_timeline.filter((entry): entry is Row =>
    !!entry && typeof entry === 'object' && terminal(entry.status) &&
    typeof entry.event_id === 'string' && entry.event_id.length > 0 &&
    validAt(entry.occurred_at) && Date.parse(entry.occurred_at) >= Date.parse(delivery.completed_at as string));
  // A single exact finalization receipt suffices; do not consult unrelated history.
  const last = candidates[candidates.length - 1];
  if (!last) return null;
  const eventId = String(last.event_id);
  const encoded = encodeURIComponent(eventId);
  if (encoded.length > 1400) return null;
  const receipt = (await tx.get(adminDb.collection('integration_inbox').doc(encoded))).data();
  if (!receipt || receipt.event_id !== eventId || receipt.event_type !== 'order.updated' ||
      receipt.source_system !== 'dfl_site' || receipt.entity_type !== 'order' ||
      receipt.entity_id !== delivery.external_order_id || receipt.local_entity_type !== 'delivery' ||
      receipt.local_entity_id !== id || receipt.status !== 'processed' ||
      receipt.processing_outcome !== 'applied' || receipt.pending_reason ||
      receipt.incoming_event_at !== last.occurred_at || !validAt(receipt.processed_at)) return null;
  return { eventId, verifiedAt: receipt.processed_at, completedAt: delivery.completed_at };
}

export async function resolveSiteOriginTerminal(id: string, expectedCompletedAt: string) {
  const ref = adminDb.collection('deliveries').doc(id);
  return adminDb.runTransaction(async tx => {
    const current = (await tx.get(ref)).data();
    if (!current || current.completed_at !== expectedCompletedAt || current.site_completion_sync_pending !== true) return false;
    const proof = await siteTerminalProof(tx, id, current);
    if (!proof) return false;
    tx.update(ref, { site_completion_sync_pending: false, site_completion_synced_at: proof.verifiedAt,
      site_terminal_resolution_v1: { authority: 'dfl_site', ...proof }, updated_at: new Date().toISOString() });
    return true;
  });
}
