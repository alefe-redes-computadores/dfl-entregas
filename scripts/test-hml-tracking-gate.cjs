'use strict';
/** Prova hermética: gate do Centro de Homologação do Acompanhamento (sem rede/Firestore/WhatsApp). */
const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript');
const load = (file) => { const out = ts.transpileModule(fs.readFileSync(file, 'utf8'), { fileName: file, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const m = { exports: {} }; new Function('require', 'module', 'exports', out)((id) => id === './policy' ? load('lib/tracking/hml/policy.ts') : require(id), m, m.exports); return m.exports; };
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
// Exceção única e estreita: espelho Pix entre as homologações.
const pix = { ...base, DFL_BOT_PIX_SYNC_ENABLED: 'true', DFL_SITE_INTEGRATION_URL: 'https://dfl-site-tracking-hml.vercel.app/api/integration/events' };
ok(p.hmlTrackingGate(pix, 'dfl-finance').ok, 'espelho Pix para o Site de homologação abre');
for (const url of [undefined, '', 'https://dafamilialanches.com.br/api/integration/events', 'http://dfl-site-tracking-hml.vercel.app/api/integration/events',
  'https://dfl-site-tracking-hml.vercel.app.evil.com/api/integration/events', 'https://dfl-site-outro.vercel.app/api/integration/events',
  'https://dfl-site-tracking-hml.vercel.app@dafamilialanches.com.br/api/integration/events'])
  ok(!p.hmlTrackingGate({ ...pix, DFL_SITE_INTEGRATION_URL: url }, 'dfl-finance').ok, 'espelho Pix sem destino exato fecha: ' + url);
for (const v of ['1', 'TRUE', 'true ']) ok(!p.hmlTrackingGate({ ...pix, DFL_BOT_PIX_SYNC_ENABLED: v }, 'dfl-finance').ok, 'valor diferente de "true" fecha');
for (const k of ['DFL_BOT_PIX_CONFIRMATION_V2_ENABLED', 'DFL_BOT_ACCEPTANCE_SYNC_ENABLED', 'DFL_BOT_PIX_SYNC_ENABLED_X', 'DFL_MESSAGING_ENABLED', 'WHATSAPP_TOKEN', 'SUPABASE_URL'])
  ok(!p.hmlTrackingGate({ ...pix, [k]: 'true' }, 'dfl-finance').ok, 'outra integração continua fechando: ' + k);
ok(!p.hmlTrackingGate(pix, 'dfl-painel').ok && !p.hmlTrackingGate({ ...pix, NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'da-familia-lanches' }, 'dfl-finance').ok, 'exceção não passa por cima do projeto');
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
const c = p.buildCapabilities(); ok(c.mode === 'MANUAL' && Object.keys(c.event_modes).length === 0 && c.eligible_origins.join() === 'manual,dfl_site', 'sem avisos WhatsApp');
const rt = fs.readFileSync('app/api/internal/hml-tracking/route.ts', 'utf8');
ok(core.mayIssueNewTrackingGrant(p.buildDelivery('saiu', now)) && !core.mayIssueNewTrackingGrant({ ...p.buildDelivery('saiu', now), ...p.advancePatch(p.buildDelivery('saiu', now), now) }), 'só o encerrado perde a emissão');
ok(/ORDER_CLOSED', reason: CLOSED_ORDER_REASON/.test(rt) && /restaurar cenários/i.test(p.CLOSED_ORDER_REASON) && p.STAGE_LABEL.entregue === 'Encerrado', 'R17-E02: recusa explicada pelo estado real');
ok(rt.indexOf('!hmlBuildEnabled(env())') < rt.indexOf('await authorizedOwner(') && rt.indexOf('await authorizedOwner(') < rt.indexOf('hmlTrackingGate(env()'), 'ordem 404 → auth → gate');
ok(!/supabase|whatsapp|fetch\(/i.test(rt.replace(/\/\*[\s\S]*?\*\//g, '').replace(/jamais envia[^\n]*/i, '')), 'rota sem rede/Supabase/WhatsApp');
ok(/notFound\(\)/.test(fs.readFileSync('app/hml/page.tsx', 'utf8')), 'página 404 fora da HML');
const sec = fs.readFileSync('lib/tracking/gate1/security.ts', 'utf8'); ok(/hmlOwnerAllowed/.test(sec) && /isSuperadminUid\(user\.uid\)/.test(sec), 'superadmin preservado');
ok(!('link_policy' in c) && rt.includes('link_policy: null') && rt.includes("action === 'd05_on'"), 'D05 nasce desligada; só liga por ação explícita na HML');
ok(rt.indexOf('!hmlBuildEnabled(env())') < rt.indexOf("'d05_on'") && rt.indexOf('await authorizedOwner(') < rt.indexOf("'d05_on'"), 'D05 atrás de 404 e autenticação');
ok(rt.includes('eligible_origins: buildCapabilities().eligible_origins') && p.buildCapabilities().mode === 'MANUAL', 'pedido do Site emite link manual na HML (C04), sem automático');
ok(/if \(!on\) \{[\s\S]*where\('tenant_id', '==', HML_TENANT\)[\s\S]*revokeGrant\(/.test(rt), 'desligar o ensaio D05 revoga os links reutilizáveis já emitidos');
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
// R16-E01/E02: a tela diz a causa real do bloqueio, na ordem em que se resolve, e o D05 não liga enquanto houver uma.
const ready = { code: true, customer: true, capabilities: p.buildCapabilities() };
ok(p.hmlIssueBlocker(ready) === null && p.hmlIssueBlocker({ ...ready, capabilities: { ...p.buildCapabilities(), mode: 'OFF' } }).includes('Preparar'), 'preparado libera; sem cenários pede preparo');
ok(p.hmlIssueBlocker({ ...ready, code: false, capabilities: null }).includes('núcleo') && p.hmlIssueBlocker({ ...ready, customer: false }).includes('acesso do cliente'), 'interruptor desligado é dito pelo nome');
ok(p.hmlIssueBlocker({ ...ready, capabilities: { ...p.buildCapabilities(), kill_switch: true } }) !== null, 'trava de segurança impede');
const d05 = rt.slice(rt.indexOf("if (action === 'd05_on' ||"), rt.indexOf("action === 'advance'"));
ok(d05.indexOf('TRACKING_NOT_READY') > 0 && d05.indexOf('TRACKING_NOT_READY') < d05.indexOf('.set({ link_policy'), 'D05 recusado não grava nada');
console.log(`ok hml tracking gate (${n} checks)`);

// ===== Autoridade HML permanente: allowlist, revogação, opt-in, paridade AuthGuard × API × dados =====
{
  const env = { ...base, DFL_TRACKING_HML_OWNER_UID: 'ownerTester001', DFL_TRACKING_HML_TESTER_UIDS: 'museTester0001, outroTester02', DFL_TRACKING_HML_REVOKED_UIDS: '' };
  const A = (e, uid, proj = 'dfl-finance') => p.hmlAccess(e, uid, proj);
  ok(A(env, 'museTester0001').allowed && A(env, 'outroTester02').allowed && A(env, 'ownerTester001').allowed, 'identidades da allowlist autorizadas (legado + lista)');
  ok(A(env, 'museTester0001').role === 'hml_tester', 'papel mínimo hml_tester (não superadmin)');
  ok(A(env, 'intrusoUid0001').reason === 'NOT_ALLOWLISTED', 'identidade fora da lista negada');
  const revoked = { ...env, DFL_TRACKING_HML_REVOKED_UIDS: 'museTester0001' };
  ok(A(revoked, 'museTester0001').reason === 'REVOKED' && A(revoked, 'outroTester02').allowed, 'revogação individual vence e não afeta os demais');
  ok(A({ ...env, DFL_TRACKING_HML_OWNER_UID: 'museTester0001', DFL_TRACKING_HML_REVOKED_UIDS: 'museTester0001' }, 'museTester0001').reason === 'REVOKED', 'revogado mesmo constando no UID legado');
  ok(A({ ...env, DFL_TRACKING_TENANT_ID: 'DFL_PROD' }, 'museTester0001').reason === 'HML_OFF', 'tenant incorreto nega');
  ok(A({ ...env, DFL_TRACKING_HML_OWNER_OPT_IN: '0' }, 'museTester0001').reason === 'OPT_IN_OFF', 'opt-in desabilitado nega');
  ok(A({ ...env, DFL_TRACKING_HML_OWNER_OPT_IN: undefined }, 'museTester0001').reason === 'OPT_IN_OFF', 'opt-in ausente nega');
  ok(!A(env, 'museTester0001', 'dfl-painel').allowed && !A(env, 'museTester0001', 'da-familia-lanches').allowed && !A(env, 'museTester0001', null).allowed, 'credencial/projeto produtivo nega');
  ok(!A({ ...env, NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'dfl-painel' }, 'museTester0001').allowed, 'navegador produtivo nega');
  ok(!A({}, 'museTester0001').allowed && !A({ DFL_TRACKING_HML_TESTER_UIDS: 'museTester0001' }, 'museTester0001').allowed, 'ambiente de produção (sem flag) nega mesmo com lista');
  ok(!A({ ...env, DFL_BOT_ENABLED: '1' }, 'museTester0001').allowed && !A({ ...env, WHATSAPP_TOKEN: 'x' }, 'museTester0001').allowed && !A({ ...env, DFL_MANUAL_MESSAGING_ENABLED: '1' }, 'museTester0001').allowed, 'mensageria real ativa bloqueia toda a autoridade HML');
  ok(!A(env, '').allowed && !A(env, 'a b').allowed && !A(env, "x'; drop").allowed, 'UID inválido negado');
  ok(p.parseUidList('a1b2c3d, ../etc ,musemuse1;musemuse1').join() === 'a1b2c3d,musemuse1', 'lista: descarta inválidos e deduplica');
  ok(p.parseUidList(Array.from({ length: 20 }, (_, i) => 'uidtest' + String(i).padStart(3, '0')).join(',')).length === 8, 'lista limitada a 8 identidades');
  ok(p.hmlOwnerAllowed(env, 'museTester0001', 'dfl-finance') === A(env, 'museTester0001').allowed && p.hmlOwnerAllowed(env, 'intrusoUid0001', 'dfl-finance') === false, 'hmlOwnerAllowed delega à allowlist');
  // Paridade: API de acesso, API do Centro e AuthGuard dependem da MESMA função; nada de decisão só na interface.
  const acc = fs.readFileSync('app/api/internal/hml-access/route.ts', 'utf8'), gd = fs.readFileSync('components/auth/AuthGuard.tsx', 'utf8'), gt = fs.readFileSync('components/hml/HmlTesterGate.tsx', 'utf8');
  ok(/hmlAccess\(env, user\.uid, project\)/.test(acc) && /hmlOwnerAllowed/.test(sec) && /hmlAccess\(/.test(fs.readFileSync('lib/tracking/hml/policy.ts', 'utf8')), 'paridade: mesma função na API de acesso e na API do Centro');
  ok(acc.indexOf('!hmlBuildEnabled(env)') < acc.indexOf('verifyIdToken') && /NOT_FOUND[\s\S]*404/.test(acc), 'acesso: 404 fora da HML antes de qualquer verificação');
  ok(!/uid|email|DFL_TRACKING_HML/i.test(acc.slice(acc.indexOf('return json({ ok: true'), acc.indexOf('catch'))), 'resposta de acesso não vaza UID, e-mail nem variáveis');
  ok(/hmlClientBuild\(\)\s*\?\s*<HmlTesterGate/.test(gd) && /fetch\('\/api\/internal\/hml-access'/.test(gt) && !/initData|isSuperadminUid/.test(gt), 'AuthGuard consulta o servidor; tester não inicializa o app operacional');
  ok(/if \(authLoaded && user && isSuperadminUid\(user\.uid\)/.test(gd), 'initData continua exclusivo do superadministrador');
  ok(!/DFL_SUPERADMIN_UID\s*=/.test(fs.readFileSync('lib/tracking/hml/policy.ts', 'utf8')) && /isSuperadminUid\(user\.uid\) \|\| hmlOwner/.test(sec), 'autoridade produtiva intacta; tester nunca vira superadmin');
  ok(p.hmlTesterUids(env).length === 3 && !p.hmlTesterUids(env).includes('zIfbMxD1SQNvtlX9y6YUsEz2TXC3'), 'allowlist não contém superadmin produtivo');
  // Dados: o Centro só opera documentos hmlSynthetic do tenant; mensageria real inexistente na rota.
  ok(/\[HML_MARK\] !== true \|\| snap\.data\(\)\?\.tenant_id !== HML_TENANT\) continue/.test(rt), 'wipe só toca sintético do tenant (dados não fictícios intactos)');
  // App real na HML: concessão só no navegador dfl-finance, nunca no servidor nem em produção.
  const rulesTxt = fs.readFileSync('security/firestore.hml-entregas.candidate.rules', 'utf8');
  const block = rulesTxt.slice(rulesTxt.indexOf('// --- INICIO ENTREGAS ---'), rulesTxt.indexOf('// --- FIM ENTREGAS ---'));
  ok(/allow read, write: if isAdmin\(\)\s*&& !exists\([^\n]*hml_revoked_uids[^\n]*\n\s*&& colecao in \[/.test(block) && (block.match(/allow /g) || []).length === 1 && !/if true|request\.auth\.token|request\.auth\s*!=/.test(block), 'regras: só administradores HML do Site, sem caminho aberto');
  ok(!/tracking_|staff_|integration_messaging|dfl_financial|'Pedidos'|'settings'/.test(block), 'regras: acompanhamento, equipe, finanças e coleções do Site fora do bloco');
  const roles = fs.readFileSync('lib/access/roles.ts', 'utf8');
  ok(/typeof window !== 'undefined' && process\.env\.NEXT_PUBLIC_FIREBASE_PROJECT_ID === 'dfl-finance'\) hmlOperatorUid = uid/.test(roles), 'concessão exige navegador e projeto de homologação');
  const walkFiles = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walkFiles(dir + '/' + e.name) : [dir + '/' + e.name]);
  ok(['app/api', 'lib/integration/server', 'lib/tracking'].flatMap(walkFiles).every((f) => !/grantHmlOperator/.test(fs.readFileSync(f, 'utf8'))), 'servidor nunca concede operação');
  ok(/user\.uid !== DFL_SUPERADMIN_UID\)/.test(gd) && /currentUser\.uid===DFL_SUPERADMIN_UID/.test(gd), 'gate e sessão financeira comparam o superadmin literal');
  const cfg = fs.readFileSync('next.config.js', 'utf8');
  const access = fs.readFileSync('app/api/internal/hml-access/route.ts', 'utf8');
  ok(access.indexOf("collection('hml_revoked_uids')") > access.indexOf('!access.allowed') && /!isSuperadminUid\(user\.uid\) && \(await adminDb\.collection\('hml_revoked_uids'\)\.doc\(user\.uid\)\.get\(\)\)\.exists \? null/.test(sec), 'revogação por UID vale no servidor com o mesmo documento das regras');
  ok(/\.\.\.\(hmlWeb \? \{[^\n]*NEXT_PUBLIC_DFL_FINANCIAL_EPOCH1: 'true'/.test(cfg) && (cfg.match(/FINANCIAL_EPOCH1/g) || []).length === 1, 'Epoch1 só é forçado na HML web');
  const fin = fs.readFileSync('lib/operation/financial-epoch-client.ts', 'utf8');
  ok(/if\(financialEpochBuild&&user&&isHmlOperator\(user\.uid\)\)return;\n if\(!financialEpochBuild\|\|!user\|\|!compatibleFinancialClaims/.test(fin) && (fin.match(/isHmlOperator\(/g) || []).length === 1, 'contrato financeiro: só a conta HML concedida dispensa o código; produção mantém claims e controle');
  ok(/Object\.defineProperty\(navigator, 'share'/.test(gt) && /dafamilialanches/.test(gt), 'compartilhamento do sistema e links produtivos bloqueados');
  ok(/const hmlWeb = [^\n]*=== 'dfl-finance' && process\.env\.DFL_STATIC_EXPORT !== '1'/.test(cfg) && /connect-src 'self'/.test(cfg) && !/dfl-entregas\.vercel\.app|dafamilialanches/.test(cfg), 'CSP só na HML web, sem host de produção');
  ok(/wa\\\.me/.test(gt) && /window\.open = open/.test(gt), 'mensageria externa bloqueada e restaurada ao sair');
  const seed = load('lib/tracking/hml/operation-seed.ts').buildOperationSeed(now);
  ok(seed.length > 15 && seed.every((d) => d.id.startsWith('dfl-hml-op-') && d.data.hmlSynthetic === true && d.data.tenant_id === 'DFL_HML_A' && block.includes("'" + d.collection + "'")), 'cenários: marcados, do tenant e cobertos pelas regras');
  ok(seed.every((d) => !d.data.phone || String(d.data.phone).startsWith('00')) && !/@/.test(JSON.stringify(seed)), 'cenários sem telefone discável nem e-mail');
  ok(rt.indexOf("action === 'seed_operation'") > rt.indexOf('await authorizedOwner(') && /reset_operation[\s\S]*HML_MARK\] !== true \|\| snap\.data\(\)\?\.tenant_id !== HML_TENANT\) continue/.test(rt), 'cenários exigem autorização e a remoção só toca o sintético do tenant');
}
/** Comportamento da API de acesso com Admin simulado: toda recusa diz o motivo e o diagnóstico só devolve contagens. */
async function accessRoute() {
  const source = fs.readFileSync('app/api/internal/hml-access/route.ts', 'utf8');
  const out = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const UIDS = { 'muse@teste.invalid': 'museTester0001', 'fora@teste.invalid': 'foraDaLista001' };
  const world = { revoked: new Set(), tokenError: null, dbError: null };
  const admin = {
    adminApp: { options: {} },
    adminAuth: {
      verifyIdToken: async (token) => { if (world.tokenError) throw Object.assign(new Error('x'), { code: world.tokenError }); return { uid: token }; },
      getUser: async (uid) => { if (!Object.values(UIDS).includes(uid)) throw Object.assign(new Error('x'), { code: 'auth/user-not-found' }); return { uid }; },
      getUserByEmail: async (email) => ({ uid: UIDS[email] }),
    },
    adminDb: { collection: (name) => ({
      doc: (id) => ({ get: async () => { if (world.dbError) throw Object.assign(new Error('x'), { code: world.dbError }); return { exists: world.revoked.has(id) }; } }),
      where: () => ({ limit: () => ({ get: async () => ({ docs: name === 'hml_admins' ? Object.keys(UIDS).map((id) => ({ id })) : [] }) }) }),
    }) },
  };
  const iso = { exports: {} };
  new Function('require', 'module', 'exports', ts.transpileModule(fs.readFileSync('lib/environment-isolation.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(() => ({ isHmlVariant: false }), iso, iso.exports);
  const m = { exports: {} };
  const deps = { '@/lib/environment-isolation': iso.exports, 'server-only': {}, 'next/server': { NextResponse: { json: (body, init) => ({ status: init.status, body }) } }, '@/lib/integration/server/admin': admin, '@/lib/tracking/hml/policy': p };
  new Function('require', 'module', 'exports', out)((id) => deps[id], m, m.exports);
  const saved = { ...process.env }, warn = console.warn;
  console.warn = () => {};
  const ask = (uid) => m.exports.POST({ headers: { get: () => `Bearer ${uid}` } });
  try {
    for (const key of Object.keys(process.env)) if (/SUPABASE|WHATSAPP|^DFL_/i.test(key)) delete process.env[key];
    Object.assign(process.env, base, { DFL_TRACKING_HML_OWNER_UID: '', DFL_TRACKING_HML_TESTER_UIDS: 'museTester0001, muse@teste.invalid', FIREBASE_SERVICE_ACCOUNT_JSON: '{"project_id":"dfl-finance"}' });
    ok((await ask('museTester0001')).body.ok === true, 'API: conta listada entra');
    const other = await ask('foraDaLista001');
    ok(other.status === 403 && other.body.reason === 'NOT_ALLOWLISTED', 'API: fora da lista informa o motivo');
    const report = (await m.exports.GET()).body;
    ok(report.lista.entradas === 2 && report.lista.validas === 1 && report.lista.formatoInvalido === 1 && report.contas.existentes === 1, 'diagnóstico: acusa entrada que não é UID');
    ok(report.liberadasNoSite.ativas === 2 && report.liberadasNoSite.naListaDoEntregas === 1, 'diagnóstico: conta liberada no Site e ausente da lista');
    ok(!/museTester0001|foraDaLista001|@teste/.test(JSON.stringify([report, other.body])), 'diagnóstico e recusa sem UID nem e-mail');
    ok(report.destinoSite === 'ausente' && report.avisoDevolucao === false, 'diagnóstico: sem destino nem aviso de devolução');
    Object.assign(process.env, { DFL_SITE_INTEGRATION_URL: 'https://dfl-site-tracking-hml.vercel.app/api/x', DFL_DELIVERY_FAILED_EMIT: '1' });
    const wired = (await m.exports.GET()).body;
    ok(wired.destinoSite === 'homologacao' && wired.avisoDevolucao === true && !/vercel\.app/.test(JSON.stringify(wired)), 'diagnóstico: destino reconhecido sem expor o endereço');
    process.env.DFL_SITE_INTEGRATION_URL = 'https://dafamilialanches.com.br/api/x';
    ok((await m.exports.GET()).body.destinoSite === 'outro', 'diagnóstico: destino que não é o Site de homologação aparece como outro');
    delete process.env.DFL_SITE_INTEGRATION_URL; delete process.env.DFL_DELIVERY_FAILED_EMIT;
    world.tokenError = 'auth/insufficient-permission';
    const token = await ask('museTester0001');
    ok(token.status === 401 && token.body.detail === 'auth/insufficient-permission', 'API: falha de sessão não se confunde com lista');
    world.tokenError = null; world.dbError = 7;
    const db = await ask('museTester0001');
    ok(db.status === 503 && db.body.reason === 'SERVER' && db.body.ok === false, 'API: falha de banco fecha o acesso e é identificada');
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = '{"project_id":"dfl-painel"}';
    ok((await m.exports.GET()).body.contas.existentes === 0, 'diagnóstico não consulta identidades com credencial produtiva');
    delete process.env.DFL_HML_TRACKING_ENABLED;
    ok((await m.exports.GET()).status === 404 && (await ask('museTester0001')).status === 404, 'produção: GET e POST 404');
  } finally { console.warn = warn; process.env = saved; }
}
accessRoute().then(() => console.log(`test-hml-tracking-gate (autoridade permanente): ${n} verificações acumuladas ok.`)).catch((error) => { console.error(error); process.exit(1); });
