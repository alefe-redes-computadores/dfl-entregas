import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { adminApp, adminAuth, adminDb } from '@/lib/integration/server/admin';
import { reconcileReverseTrackingOutbox } from '@/lib/integration/server/reverseReconciler';
import { drainReverseIntegrationEventIds } from '@/lib/integration/server/reverseRelay';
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
    const relay = await drainReverseIntegrationEventIds(reconciliation.eventIds);
    return json({ ok: reconciliation.ok && relay.ok, sent: relay.sent, failed: relay.failed, pending: relay.unsettled });
  } catch { return json({ ok: false, code: 'UNAVAILABLE' }, 503); }
}
