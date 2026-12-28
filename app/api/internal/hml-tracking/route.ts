import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { adminApp, adminDb } from '@/lib/integration/server/admin';
import { authorizedOwner, hexSha256, trackingCodeEnabled, trackingCustomerEnabled } from '@/lib/tracking/gate1/security';
import { capabilities, confirmInternalDelivery, issueGrant, revokeGrant, reconcileConfirmedEvents, canAccessCustomer } from '@/lib/tracking/gate1/storage';
import { canonicalOrderKey, mayIssueNewTrackingGrant } from '@/lib/tracking/gate1/core';
import { HML_MARK, HML_ROUTE_ID, HML_TENANT, SCENARIOS, adminProjectIdFrom, buildCapabilities, buildDelivery, buildRoute,
  advancePatch, stageOf, CLOSED_ORDER_REASON, NOT_ISSUED_REASON, hmlBuildEnabled, hmlIssueBlocker, hmlLink, hmlSiteHost, hmlTrackingGate, scenarioDeliveryId, validScenario } from '@/lib/tracking/hml/policy';
import { buildOperationSeed } from '@/lib/tracking/hml/operation-seed';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'cache-control': 'no-store' } });
const env = () => process.env as Record<string, string | undefined>;
const adminProject = () => adminProjectIdFrom(process.env.FIREBASE_SERVICE_ACCOUNT_JSON) ||
  (typeof adminApp.options.projectId === 'string' ? adminApp.options.projectId : null);
const scopeId = (key: string) => hexSha256(`${HML_TENANT}|${key}`);

const wipeScenarios = async () => {
  let removed = 0;
  for (const s of SCENARIOS) {
    const id = scenarioDeliveryId(s.id);
    const snap = await adminDb.collection('deliveries').doc(id).get();
    if (!snap.exists || snap.data()?.[HML_MARK] !== true || snap.data()?.tenant_id !== HML_TENANT) continue;
    const key = canonicalOrderKey({ ...(snap.data() as Record<string, unknown>), id });
    if (key) for (const col of ['tracking_grants_v1', 'tracking_manual_acceptances_v1', 'tracking_event_ledgers_v1'])
      await adminDb.recursiveDelete(adminDb.collection(col).doc(scopeId(key)));
    await adminDb.collection('deliveries').doc(id).delete(); removed++;
  }
  const r = await adminDb.collection('routes').doc(HML_ROUTE_ID).get();
  if (r.exists && r.data()?.[HML_MARK] === true) await r.ref.delete();
  return removed;
};
/** Centro de Homologação do Acompanhamento. Somente HML; jamais envia mensagem nem toca Supabase. */
export async function POST(req: NextRequest) {
  if (!hmlBuildEnabled(env())) return json({ ok: false, code: 'NOT_FOUND' }, 404);
  const uid = await authorizedOwner(req);
  if (!uid) return json({ ok: false, code: 'UNAUTHORIZED' }, 401);
  let body: { action?: unknown; scenario?: unknown } = {};
  try { body = await req.json(); } catch { return json({ ok: false, code: 'BAD_REQUEST' }, 400); }
  const gate = hmlTrackingGate(env(), adminProject());
  const version = { sha: (process.env.VERCEL_GIT_COMMIT_SHA || 'local').slice(0, 7), adminProject: adminProject(), clientProject: env().NEXT_PUBLIC_FIREBASE_PROJECT_ID || null };
  if (!gate.ok) return body.action === 'status' ? json({ ok: true, ready: false, reason: gate.reason, version }) : json({ ok: false, code: 'BLOCKED', reason: gate.reason }, 403);
  const action = body.action;
  try {
    if (action === 'status') {
      const c = await capabilities();
      const docs = await adminDb.collection('deliveries').where(HML_MARK, '==', true).limit(50).get();
      return json({ ok: true, ready: true, version,
        flags: { code: trackingCodeEnabled(), customer: trackingCustomerEnabled(), s2s: Boolean(env().DFL_TRACKING_S2S_KEYS_JSON) },
        capabilities: c ? { mode: c.mode, kill_switch: c.kill_switch, public: c.public_tracking, issue: c.issue_tracking_link, origins: c.eligible_origins } : null,
        reusableLink: c?.link_policy === 'reusable_v1',
        canIssue: canAccessCustomer(c), stages: Object.fromEntries(docs.docs.flatMap(d => { const s = SCENARIOS.find(x => scenarioDeliveryId(x.id) === d.id); return s ? [[s.id, stageOf(d.data() as Record<string, unknown>)]] : []; })), blocker: hmlIssueBlocker({ code: trackingCodeEnabled(), customer: trackingCustomerEnabled(), capabilities: c }), synthetic: docs.size, scenarios: SCENARIOS, siteHost: hmlSiteHost(env()),
        messaging: 'nenhuma mensagem real: avisos desligados nesta homologação' });
    }
    if (action === 'prepare' || action === 'restore') {
      // Restauração segura: limpa só o que é sintético deste tenant (pedidos, grants, ledger) e recria os cenários no estado inicial.
      await wipeScenarios();
      const now = Date.now();
      await adminDb.collection('tracking_capabilities_v1').doc(HML_TENANT).set({ ...buildCapabilities(), link_policy: null }, { merge: true });
      await adminDb.collection('routes').doc(HML_ROUTE_ID).set(buildRoute(now));
      for (const s of SCENARIOS) {
        const id = scenarioDeliveryId(s.id);
        await adminDb.collection('deliveries').doc(id).set({ id, ...buildDelivery(s.id, now) });
        await confirmInternalDelivery({ tenant: HML_TENANT, deliveryId: id, actorUid: uid, idempotencyKey: `hml-prepare-${s.id}-${now}`.slice(0, 96) });
        await reconcileConfirmedEvents(HML_TENANT, id);
      }
      return json({ ok: true, prepared: SCENARIOS.length });
    }
    if (action === 'issue') {
      if (!validScenario(body.scenario)) return json({ ok: false, code: 'BAD_SCENARIO' }, 422);
      const c = await capabilities();
      if (!c || !canAccessCustomer(c)) return json({ ok: false, code: 'TRACKING_NOT_READY', reason: hmlIssueBlocker({ code: trackingCodeEnabled(), customer: trackingCustomerEnabled(), capabilities: c }) }, 409);
      const id = scenarioDeliveryId(body.scenario);
      const snap = await adminDb.collection('deliveries').doc(id).get();
      if (!snap.exists || snap.data()?.[HML_MARK] !== true) return json({ ok: false, code: 'NOT_PREPARED' }, 409);
      if (!mayIssueNewTrackingGrant(snap.data() as Record<string, unknown>)) return json({ ok: false, code: 'ORDER_CLOSED', reason: CLOSED_ORDER_REASON }, 409);
      const key = canonicalOrderKey({ ...(snap.data() as Record<string, unknown>), id });
      const old = key ? await adminDb.collection('tracking_grants_v1').doc(scopeId(key)).get() : null;
      if (old?.exists && old.data()?.status === 'active')
        await revokeGrant({ tenant: HML_TENANT, grantId: old.id, actorUid: uid, reason: 'admin_action', idempotencyKey: `hml-rev-${Date.now()}`.slice(0, 96) });
      const out = await issueGrant({ tenant: HML_TENANT, deliveryId: id, actorUid: uid, idempotencyKey: `hml-issue-${Date.now()}`.slice(0, 96), ttlMinutes: 120, c,
        reusable: c.link_policy === 'reusable_v1' });
      if (out.state !== 'issued') return json({ ok: false, code: 'NOT_ISSUED', state: out.state, reason: NOT_ISSUED_REASON }, 409);
      return json({ ok: true, link: hmlLink(hmlSiteHost(env()), out.token), expires_at: out.expires_at, note: c.link_policy === 'reusable_v1'
        ? 'Link fictício reutilizável (ensaio D05). O endereço aparece só uma vez.' : 'Link fictício de uso único. Aparece só uma vez.' });
    }
    // D05: ativação controlada do link reutilizável, só na capacidade do tenant fictício. Nasce desligada e o restore desliga.
    if (action === 'd05_on' || action === 'd05_off') {
      const on = action === 'd05_on';
      // Só liga quando um link pode mesmo ser emitido; na recusa nada é gravado e o ensaio continua desligado.
      if (on) {
        const c = await capabilities();
        const reason = hmlIssueBlocker({ code: trackingCodeEnabled(), customer: trackingCustomerEnabled(), capabilities: c });
        if (reason) return json({ ok: false, code: 'TRACKING_NOT_READY', reason }, 409);
      }
      await adminDb.collection('tracking_capabilities_v1').doc(HML_TENANT).set({ link_policy: on ? 'reusable_v1' : null,
        // O ensaio conjunto usa pedido do Site; o modo segue MANUAL (nenhum envio automático).
        eligible_origins: on ? [...buildCapabilities().eligible_origins, 'dfl_site'] : buildCapabilities().eligible_origins }, { merge: true });
      // Desligar encerra também o que já foi emitido: a troca do link não consulta a capacidade.
      let revoked = 0;
      if (!on) {
        const grants = await adminDb.collection('tracking_grants_v1').where('tenant_id', '==', HML_TENANT).get();
        for (const grant of grants.docs) {
          if (grant.data().exchange_policy !== 'reusable_v1' || grant.data().status !== 'active') continue;
          await revokeGrant({ tenant: HML_TENANT, grantId: grant.id, actorUid: uid, reason: 'admin_action', idempotencyKey: `hml-d05off-${grant.id.slice(0, 40)}-${Date.now()}`.slice(0, 96) });
          revoked++;
        }
      }
      return json({ ok: true, reusableLink: on, revoked });
    }
    if (action === 'advance') {
      if (!validScenario(body.scenario)) return json({ ok: false, code: 'BAD_SCENARIO' }, 422);
      const id = scenarioDeliveryId(body.scenario);
      const ref = adminDb.collection('deliveries').doc(id);
      const snap = await ref.get();
      if (!snap.exists || snap.data()?.[HML_MARK] !== true || snap.data()?.tenant_id !== HML_TENANT) return json({ ok: false, code: 'NOT_PREPARED' }, 409);
      const patch = advancePatch(snap.data() as Record<string, unknown>, Date.now());
      if (!patch) return json({ ok: true, changed: false, stage: 'entregue' });
      await ref.set(patch, { merge: true });
      const r = await reconcileConfirmedEvents(HML_TENANT, id);
      return json({ ok: true, changed: true, added: r.added });
    }
    if (action === 'reset') return json({ ok: true, removed: await wipeScenarios() });
    // Operação fictícia do app real. Semear não sobrescreve o que o auditor já alterou; remover só apaga a marca deste tenant.
    if (action === 'seed_operation') {
      let created = 0;
      for (const doc of buildOperationSeed(Date.now())) {
        const ref = adminDb.collection(doc.collection).doc(doc.id);
        if ((await ref.get()).exists) continue;
        await ref.set(doc.data); created++;
      }
      return json({ ok: true, created });
    }
    if (action === 'reset_operation') {
      let removed = 0;
      for (const doc of buildOperationSeed(Date.now())) {
        const ref = adminDb.collection(doc.collection).doc(doc.id), snap = await ref.get();
        if (!snap.exists || snap.data()?.[HML_MARK] !== true || snap.data()?.tenant_id !== HML_TENANT) continue;
        await ref.delete(); removed++;
      }
      return json({ ok: true, removed });
    }
    return json({ ok: false, code: 'BAD_ACTION' }, 400);
  } catch { return json({ ok: false, code: 'UNAVAILABLE' }, 503); }
}
