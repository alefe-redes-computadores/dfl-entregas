import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { HML_SITE_ORIGIN } from '@/lib/environment-isolation';
import { adminApp, adminAuth, adminDb } from '@/lib/integration/server/admin';
import { adminProjectIdFrom, hmlAccess, hmlBuildEnabled, hmlTesterUids, hmlTrackingGate, parseUidList, HML_FIREBASE_PROJECT_ID, HML_TENANT } from '@/lib/tracking/hml/policy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'cache-control': 'no-store' } });
type Env = Record<string, string | undefined>;
const projectOf = (env: Env) => adminProjectIdFrom(env.FIREBASE_SERVICE_ACCOUNT_JSON) || (typeof adminApp.options.projectId === 'string' ? adminApp.options.projectId : null);
const candidateOf = (env: Env) => (env.VERCEL_GIT_COMMIT_SHA || 'local').slice(0, 7);
const hmlSiteTarget = (raw: string | undefined) => {
  if (!raw) return 'ausente';
  try { const url = new URL(raw); return url.protocol === 'https:' && url.hostname === new URL(HML_SITE_ORIGIN).hostname ? 'homologacao' : 'outro'; }
  catch { return 'outro'; }
};
const errorCode = (error: unknown) => String((error as { code?: unknown } | null)?.code ?? 'desconhecido').slice(0, 80);
/** Recusa sempre com motivo (nunca UID ou e-mail): sem ele a tela não distingue lista, configuração e falha do servidor. */
function deny(env: Env, status: number, code: string, reason: string, detail?: string) {
  console.warn(`[hml-access] ${status} ${reason}${detail ? ` ${detail}` : ''}`);
  return json({ ok: false, code, reason, detail, candidate: candidateOf(env) }, status);
}

/** Pergunta única do AuthGuard: "esta identidade é uma conta de teste HML autorizada?". Usa hmlAccess (mesma regra da API).
 * Fora da HML responde 404 (produção inalterada). Nunca devolve UIDs, e-mails, listas ou variáveis. */
export async function POST(req: NextRequest) {
  const env = process.env as Env;
  if (!hmlBuildEnabled(env)) return json({ ok: false, code: 'NOT_FOUND' }, 404);
  const header = req.headers.get('authorization') || '';
  if (!header.startsWith('Bearer ') || header.length > 8192) return json({ ok: false, code: 'UNAUTHORIZED' }, 401);
  let user: { uid: string };
  try { user = await adminAuth.verifyIdToken(header.slice(7), true); }
  catch (error) { return deny(env, 401, 'UNAUTHORIZED', 'TOKEN', errorCode(error)); }
  try {
    const project = projectOf(env);
    const access = hmlAccess(env, user.uid, project);
    if (!access.allowed) return deny(env, 403, 'DENIED', access.reason, access.detail);
    if ((await adminDb.collection('hml_revoked_uids').doc(user.uid).get()).exists) return deny(env, 403, 'DENIED', 'REVOKED');
    return json({ ok: true, role: access.role, tenant: HML_TENANT, candidate: candidateOf(env), messaging: 'blocked' });
  } catch (error) { return deny(env, 503, 'UNAVAILABLE', 'SERVER', errorCode(error)); }
}

/** Diagnóstico da ativação hospedada: somente condições e CONTAGENS, para achar o que falta sem ler valores de variáveis.
 * Só existe na HML (404 fora dela) e o projeto HML fica atrás da autenticação da Vercel. */
export async function GET() {
  const env = process.env as Env;
  if (!hmlBuildEnabled(env)) return json({ ok: false, code: 'NOT_FOUND' }, 404);
  const project = projectOf(env);
  const gate = hmlTrackingGate(env, project);
  const entries = [env.DFL_TRACKING_HML_OWNER_UID, env.DFL_TRACKING_HML_TESTER_UIDS].flatMap((raw) => (raw || '').split(/[\s,;]+/).filter(Boolean));
  const listed = hmlTesterUids(env);
  const report = {
    candidate: candidateOf(env), optIn: env.DFL_TRACKING_HML_OWNER_OPT_IN === '1',
    adminProject: !project ? 'ausente' : project === HML_FIREBASE_PROJECT_ID ? 'homologacao' : 'outro',
    gate: gate.ok ? 'ok' : gate.reason,
    lista: { entradas: entries.length, validas: listed.length, formatoInvalido: entries.filter((v) => parseUidList(v).length !== 1).length, revogadasPorVariavel: parseUidList(env.DFL_TRACKING_HML_REVOKED_UIDS).length },
    contas: { existentes: 0, inexistentes: 0, desativadas: 0, revogadasNoBanco: 0 },
    liberadasNoSite: { ativas: 0, naListaDoEntregas: 0 },
    // Isolamento do retorno ao Site, sem expor o endereço: só o destino reconhecido e a chave do aviso de devolução.
    destinoSite: hmlSiteTarget(env.DFL_SITE_INTEGRATION_URL),
    avisoDevolucao: env.DFL_DELIVERY_FAILED_EMIT === '1',
    erros: {} as Record<string, string>,
  };
  // Nunca consulta identidades com credencial de outro projeto.
  if (!gate.ok) return json({ ok: true, ...report });
  for (const uid of listed) {
    try { const account = await adminAuth.getUser(uid); report.contas.existentes++; if (account.disabled) report.contas.desativadas++; }
    catch (error) { if (errorCode(error) === 'auth/user-not-found') report.contas.inexistentes++; else report.erros.contas = errorCode(error); }
    try { if ((await adminDb.collection('hml_revoked_uids').doc(uid).get()).exists) report.contas.revogadasNoBanco++; }
    catch (error) { report.erros.revogacao = errorCode(error); }
  }
  try {
    const admins = await adminDb.collection('hml_admins').where('active', '==', true).limit(20).get();
    for (const doc of admins.docs) {
      report.liberadasNoSite.ativas++;
      try { if (listed.includes((await adminAuth.getUserByEmail(doc.id)).uid)) report.liberadasNoSite.naListaDoEntregas++; }
      catch (error) { report.erros.liberadas = errorCode(error); }
    }
  } catch (error) { report.erros.liberadasNoSite = errorCode(error); }
  return json({ ok: true, ...report });
}
