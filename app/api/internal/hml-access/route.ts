import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { adminApp, adminAuth, adminDb } from '@/lib/integration/server/admin';
import { adminProjectIdFrom, hmlAccess, hmlBuildEnabled, HML_TENANT } from '@/lib/tracking/hml/policy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'cache-control': 'no-store' } });
/** Pergunta única do AuthGuard: "esta identidade é uma conta de teste HML autorizada?". Usa hmlAccess (mesma regra da API).
 * Fora da HML responde 404 (produção inalterada). Nunca devolve UIDs, e-mails, listas ou variáveis. */
export async function POST(req: NextRequest) {
  const env = process.env as Record<string, string | undefined>;
  if (!hmlBuildEnabled(env)) return json({ ok: false, code: 'NOT_FOUND' }, 404);
  const header = req.headers.get('authorization') || '';
  if (!header.startsWith('Bearer ') || header.length > 8192) return json({ ok: false, code: 'UNAUTHORIZED' }, 401);
  try {
    const user = await adminAuth.verifyIdToken(header.slice(7), true);
    const project = adminProjectIdFrom(env.FIREBASE_SERVICE_ACCOUNT_JSON) || (typeof adminApp.options.projectId === 'string' ? adminApp.options.projectId : null);
    const access = hmlAccess(env, user.uid, project);
    if (!access.allowed) return json({ ok: false, code: 'DENIED', reason: access.reason }, 403);
    if ((await adminDb.collection('hml_revoked_uids').doc(user.uid).get()).exists) return json({ ok: false, code: 'DENIED', reason: 'REVOKED' }, 403);
    return json({ ok: true, role: access.role, tenant: HML_TENANT, candidate: (env.VERCEL_GIT_COMMIT_SHA || 'local').slice(0, 7), messaging: 'blocked' });
  } catch { return json({ ok: false, code: 'UNAUTHORIZED' }, 401); }
}
