'use strict';
/** Prova hermética: gate do Centro de Homologação do Acompanhamento (sem rede/Firestore/WhatsApp). */
const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript');
const load = (file) => { const out = ts.transpileModule(fs.readFileSync(file, 'utf8'), { fileName: file, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const m = { exports: {} }; new Function('require', 'module', 'exports', out)(require, m, m.exports); return m.exports; };
const p = load('lib/tracking/hml/policy.ts'), core = load('lib/tracking/gate1/core.ts');
let n = 0; const ok = (c, msg) => { assert.ok(c, msg); n++; };
const base = { DFL_HML_TRACKING_ENABLED: '1', DFL_TRACKING_TENANT_ID: 'DFL_HML_A', NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'dfl-finance', DFL_TRACKING_HML_OWNER_UID: 'hmlOwnerUid001', DFL_TRACKING_HML_OWNER_OPT_IN: '1' };
ok(p.hmlTrackingGate(base, 'dfl-finance').ok, 'HML válido abre');
ok(!p.hmlTrackingGate({ ...base, DFL_HML_TRACKING_ENABLED: '0' }, 'dfl-finance').ok, 'sem flag fecha');
ok(!p.hmlTrackingGate({ ...base, DFL_TRACKING_TENANT_ID: 'PROD' }, 'dfl-finance').ok, 'tenant errado fecha');
ok(!p.hmlTrackingGate(base, 'dfl-painel').ok, 'credencial do Entregas produtivo fecha');
ok(!p.hmlTrackingGate(base, null).ok, 'sem credencial fecha');
ok(!p.hmlTrackingGate({ ...base, NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'da-familia-lanches' }, 'dfl-finance').ok, 'navegador produtivo fecha');
ok(!p.hmlTrackingGate({ ...base, SUPABASE_SERVICE_ROLE_KEY: 'x' }, 'dfl-finance').ok, 'Supabase presente fecha');
ok(!p.hmlTrackingGate({ ...base, DFL_TRACKING_AUTO_ENABLED: '1' }, 'dfl-finance').ok, 'envio automático fecha');
ok(p.hmlTrackingGate({ ...base, DFL_TRACKING_AUTO_ENABLED: '0' }, 'dfl-finance').ok, 'flag desligada não bloqueia');
ok(p.hmlOwnerAllowed(base, 'hmlOwnerUid001', 'dfl-finance'), 'dono registrado');
ok(!p.hmlOwnerAllowed(base, 'outroUid12345', 'dfl-finance'), 'outro UID negado');
ok(!p.hmlOwnerAllowed({ ...base, DFL_TRACKING_HML_OWNER_OPT_IN: '0' }, 'hmlOwnerUid001', 'dfl-finance'), 'sem opt-in negado');
ok(!p.hmlOwnerAllowed(base, 'hmlOwnerUid001', 'dfl-painel'), 'UID não basta com credencial produtiva');
ok(!p.hmlOwnerAllowed({}, 'hmlOwnerUid001', 'dfl-finance'), 'ambiente vazio (produção) nega');
ok(p.adminProjectIdFrom('{"project_id":"dfl-finance"}') === 'dfl-finance' && p.adminProjectIdFrom('lixo') === null, 'parse da credencial');
ok(p.hmlLink('h.vercel.app', 'T') === 'https://h.vercel.app/acompanhar#t=T', 'formato do link do Site');
const now = Date.parse('2026-12-22T15:00:00.000Z'), route = p.buildRoute(now), expected = { recebido: 'received', preparando: 'preparing', pronto: 'ready', saiu: 'out_for_delivery' };
for (const s of p.SCENARIOS) {
  const id = p.scenarioDeliveryId(s.id), d = { id, ...p.buildDelivery(s.id, now) };
  ok(/^[a-zA-Z0-9_-]{1,120}$/.test(id) && core.canonicalOrderKey(d) === `entregas:${id}`, `chave canônica ${s.id}`);
  ok(d.hmlSynthetic === true && d.tenant_id === 'DFL_HML_A' && !/@/.test(JSON.stringify(d)), `sintético sem e-mail ${s.id}`);
  const proj = core.projectPublicTracking({ delivery: d, route: s.id === 'saiu' ? { ...route } : null, routeDeliveries: s.id === 'saiu' ? [d] : [], ledgerEvents: [], confirmedAt: new Date(now).toISOString(), now, showCourier: true });
  ok(proj.status === expected[s.id], `status ${s.id} -> ${proj.status}`);
  ok(core.validateStrictPublicProjection(proj), `projeção estrita ${s.id}`);
  ok(!JSON.stringify(proj).includes('Cliente Fictício') && !JSON.stringify(proj).includes('Rua Fict'), `sem dado privado ${s.id}`);
}
const c = p.buildCapabilities(); ok(c.mode === 'MANUAL' && Object.keys(c.event_modes).length === 0 && c.eligible_origins.join() === 'manual', 'sem avisos WhatsApp');
const rt = fs.readFileSync('app/api/internal/hml-tracking/route.ts', 'utf8');
ok(rt.indexOf('!hmlBuildEnabled(env())') < rt.indexOf('await authorizedOwner(') && rt.indexOf('await authorizedOwner(') < rt.indexOf('hmlTrackingGate(env()'), 'ordem 404 → auth → gate');
ok(!/supabase|whatsapp|fetch\(/i.test(rt.replace(/\/\*[\s\S]*?\*\//g, '').replace(/jamais envia[^\n]*/i, '')), 'rota sem rede/Supabase/WhatsApp');
ok(/notFound\(\)/.test(fs.readFileSync('app/hml/page.tsx', 'utf8')), 'página 404 fora da HML');
const sec = fs.readFileSync('lib/tracking/gate1/security.ts', 'utf8'); ok(/hmlOwnerAllowed/.test(sec) && /isSuperadminUid\(user\.uid\)/.test(sec), 'superadmin preservado');
// Transições de estado: avançar é determinístico, idempotente e gera o status público esperado em cada passo.
const walk = (scn, steps) => { let d = { id: p.scenarioDeliveryId(scn), ...p.buildDelivery(scn, now) }; const out = [];
  for (let i = 0; i < steps; i++) { const patch = p.advancePatch(d, now + (i + 1) * 60_000); if (!patch) { out.push(null); continue; } d = { ...d, ...patch }; out.push(d); }
  return { d, out }; };
const publicStatus = (d, scn) => core.projectPublicTracking({ delivery: d, route: scn === 'saiu' ? { ...route } : null, routeDeliveries: scn === 'saiu' ? [d] : [], ledgerEvents: [], confirmedAt: new Date(now).toISOString(), now: now + 10 * 60_000, showCourier: true }).status;
const pickup = walk('recebido', 4);
ok(p.stageOf({ id: 'x', ...p.buildDelivery('recebido', now) }) === 'recebido', 'estágio inicial recebido');
ok(['preparing', 'ready', 'delivered'].join() === [publicStatus(pickup.out[0], 'recebido'), publicStatus(pickup.out[1], 'recebido'), publicStatus(pickup.out[2], 'recebido')].join(), 'retirada: preparing → ready → delivered');
ok(pickup.out[3] === null && p.advancePatch(pickup.d, now) === null, 'entregue é terminal (idempotente)');
const ride = walk('saiu', 2);
ok(p.stageOf({ id: 'x', ...p.buildDelivery('saiu', now) }) === 'saiu' && publicStatus(ride.out[0], 'saiu') === 'delivered' && ride.out[1] === null, 'entrega: saiu → delivered e terminal');
ok(!JSON.stringify(pickup.d).includes('@'), 'transições não introduzem dado pessoal');
const adv = rt.slice(rt.indexOf("action === 'advance'"), rt.indexOf("action === 'reset'"));
ok(/HML_MARK/.test(adv) && /HML_TENANT/.test(adv) && /reconcileConfirmedEvents/.test(adv) && !/fetch\(/.test(adv), 'advance só toca pedido sintético do tenant e reconcilia o ledger');
ok(/action === 'prepare' \|\| action === 'restore'/.test(rt) && rt.indexOf('await wipeScenarios()') < rt.indexOf('buildCapabilities()'), 'restauração limpa o sintético antes de recriar');
console.log(`ok hml tracking gate (${n} checks)`);
