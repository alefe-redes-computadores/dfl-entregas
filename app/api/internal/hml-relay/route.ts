import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { adminApp, adminAuth, adminDb } from '@/lib/integration/server/admin';
import { reconcileReverseTrackingOutbox } from '@/lib/integration/server/reverseReconciler';
import { drainReverseIntegrationEventIds } from '@/lib/integration/server/reverseRelay';
import { isSiteDeliveryId } from '@/lib/integration/site-order';
import { adminProjectIdFrom, hmlBuildEnabled, hmlRelayAccess } from '@/lib/tracking/hml/policy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Env = Record<string, string | undefined>;
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'cache-control': 'no-store' } });

/** Só existe na HML (404 fora dela). Na homologação não há agendador nem proprietário no servidor:
 * a conta de teste admitida pede o envio das atualizações de pedidos ao Site de homologação.
 * Revogação imediata: hml_revoked_uids, hml_admins com active=false, conta desativada ou sessão revogada;
 * ou a lista de contas do ambiente (vale no próximo deploy). */
export async function POST(req: NextRequest) {
  const env = process.env as Env;
  if (!hmlBuildEnabled(env)) return json({ ok: false, code: 'NOT_FOUND' }, 404);
  const header = req.headers.get('authorization') || '';
  if (!header.startsWith('Bearer ') || header.length > 8192) return json({ ok: false, code: 'UNAUTHORIZED' }, 401);
  let uid = '', email = '';
  try { const token = await adminAuth.verifyIdToken(header.slice(7), true); uid = token.uid; email = String(token.email || '').toLowerCase(); }
  catch { return json({ ok: false, code: 'UNAUTHORIZED' }, 401); }
  try {
    const project = adminProjectIdFrom(env.FIREBASE_SERVICE_ACCOUNT_JSON) || (typeof adminApp.options.projectId === 'string' ? adminApp.options.projectId : null);
    if (!hmlRelayAccess(env, uid, project).allowed || (await adminDb.collection('hml_revoked_uids').doc(uid).get()).exists ||
        (email && (await adminDb.collection('hml_admins').doc(email).get()).data()?.active === false))
      return json({ ok: false, code: 'DENIED' }, 403);
    const reconciliation = await reconcileReverseTrackingOutbox({ tracking: true, recovery: false, analytics: false, activeLimit: 40 });
    // Confirmações Pix já gravadas e ainda sem recibo do Site: mesma permissão de "encaminhar o que já existe".
    // Só com o espelho Pix ligado; o gate da HML garante que o destino é o Site de homologação.
    const pixOn = env.DFL_BOT_PIX_SYNC_ENABLED === 'true';
    const pixPending = pixOn ? (await adminDb.collection('integration_outbox').where('event_type', '==', 'delivery.payment_confirmed').limit(100).get()).docs
      .map(doc => doc.data()).filter(e => e.source_system === 'dfl_entregas' && e.status !== 'sent' && e.status !== 'dead_letter' && String(e.event_id).startsWith('pix-entregas-v1-'))
      .map(e => String(e.event_id)) : [];
    // recoverTerminalObligation: baixa que o Site já confirmou deixa de aparecer como pendente, sem reenvio.
    const relay = await drainReverseIntegrationEventIds([...reconciliation.eventIds, ...pixPending], { recoverTerminalObligation: true });
    // Quem perguntou por um pedido só ouve "confirmado" com o recibo do Site gravado.
    let asked = '';
    try { asked = decodeURIComponent(req.headers.get('x-dfl-pix-delivery') || ''); } catch { asked = ''; }
    let pix: 'off' | 'confirmed' | 'pending' | undefined;
    if (isSiteDeliveryId(asked)) {
      const events = pixOn ? (await adminDb.collection('integration_outbox').where('entity_id', '==', asked).limit(100).get()).docs
        .map(doc => doc.data()).filter(e => e.event_type === 'delivery.payment_confirmed' && String(e.event_id).startsWith('pix-entregas-v1-')) : [];
      pix = !pixOn ? 'off' : events.length && events.every(e => e.status === 'sent') ? 'confirmed' : 'pending';
    }
    // Evidência por pedido: o número sozinho não diz qual pedido o Site confirmou.
    const orders = new Map<string, boolean>();
    for (const item of relay.results) {
      if (!item.claimed && item.ok) continue; // confirmado antes; não é evidência desta vez
      const data = (await adminDb.collection('integration_outbox').doc(encodeURIComponent(item.eventId)).get()).data();
      const id = typeof data?.entity_id === 'string' ? data.entity_id : '';
      if (id) orders.set(id, item.ok && orders.get(id) !== false);
    }
    return json({ ok: reconciliation.ok && relay.ok, sent: relay.sent, failed: relay.failed, pending: relay.unsettled,
      orders: Array.from(orders, ([id, confirmed]) => ({ id, confirmed })), ...(pix ? { pix } : {}) });
  } catch { return json({ ok: false, code: 'UNAVAILABLE' }, 503); }
}
