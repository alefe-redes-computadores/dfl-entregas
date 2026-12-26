#!/usr/bin/env node
'use strict';
/** Teste hermético da variante Android HML: identidade, fail-closed do ambiente, patches contra o projeto Capacitor
 * gerado (fixture opcional via DFL_ANDROID_FIXTURE) e isolamento do canal de atualização. Sem rede, sem segredo. */
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert');
const ts = require('typescript');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

// 1) lib/app-variant.ts avaliado de verdade
const src = ts.transpileModule(read('lib/app-variant.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const load = (variant) => { const m = { exports: {} }; process.env.NEXT_PUBLIC_DFL_APP_VARIANT = variant; new Function('module', 'exports', 'process', src)(m, m.exports, process); return m.exports; };
const prod = load(undefined), hml = load('hml');
ok(prod.APP_VARIANT === 'production' && prod.isHmlVariant === false, 'padrão = produção');
ok(hml.APP_VARIANT === 'hml' && hml.isHmlVariant === true, 'hml explícito');
ok(load('HML').APP_VARIANT === 'production' && load('x').APP_VARIANT === 'production', 'valor inesperado nunca liga a HML');
ok(prod.firebaseProjectAllowed('production', 'dfl-painel') && prod.firebaseProjectAllowed('production', undefined), 'produção não é restringida');
ok(hml.firebaseProjectAllowed('hml', 'dfl-finance') === true, 'HML aceita dfl-finance');
for (const p of ['dfl-painel', 'da-familia-lanches', '', undefined]) ok(hml.firebaseProjectAllowed('hml', p) === false, `HML recusa ${p}`);
ok(hml.HML_APPLICATION_ID === 'com.dfl.entregas.hml', 'applicationId HML');

// 2) Integrações no código
const wf = read('.github/workflows/apk-hml.yml').split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
ok(/firebaseProjectAllowed\(APP_VARIANT,\s*firebaseConfig\.projectId\)/.test(read('lib/firebase.ts')), 'guard no firebase.ts');
ok(/if \(isHmlVariant\) return/.test(read('lib/native/apk-release-service.ts')), 'atualizador desligado na HML');
ok(read('app/layout.tsx').includes('<HmlVariantBadge />'), 'selo montado no layout');
ok(/NEXT_PUBLIC_DFL_APP_VARIANT/.test(wf) && !/NEXT_PUBLIC_DFL_APP_VARIANT/.test(read('.github/workflows/main.yml')), 'variante só no workflow HML');
ok(/on:\s*\n\s*workflow_dispatch:\s*\n/.test(wf) && !/contents: write/.test(wf) && !/release/i.test(wf.replace(/retention/g, '')), 'workflow HML: sem escrita e sem Release');
ok(/push:\s*\n\s*branches: \[claude\/epic-fermat-is4y8s\]/.test(wf) && /if: github\.event_name == 'workflow_dispatch' \|\| contains\(github\.event\.head_commit\.message, '\[apk-hml\]'\)/.test(wf), 'workflow HML: envio só na branch de trabalho e só com pedido explícito');
ok(!/secrets\.NEXT_PUBLIC_FIREBASE|secrets\.FIREBASE|SERVICE_ACCOUNT|PRIVATE_KEY/.test(wf), 'workflow HML não usa credenciais produtivas nem administrativas');
ok(/mv app\/hml/.test(wf) && /mv app\/api/.test(wf), 'workflow isola /hml e /api');

// 3) Gate de ambiente
const gate = require('./apk-hml-gate.cjs');
const good = { NEXT_PUBLIC_DFL_APP_VARIANT: 'hml', NEXT_PUBLIC_FIREBASE_API_KEY: 'x', NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: 'dfl-finance.firebaseapp.com', NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'dfl-finance', NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: 'b', NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: '1', NEXT_PUBLIC_FIREBASE_APP_ID: 'a', DFL_HML_GOOGLE_SERVER_CLIENT_ID: 'hml-client' };
ok(gate.checkEnv(good, 'prod-client').length === 0, 'ambiente HML válido');
const bad = (patch, why) => ok(gate.checkEnv({ ...good, ...patch }, 'prod-client').length > 0, why);
bad({ NEXT_PUBLIC_DFL_APP_VARIANT: '' }, 'sem variante'); bad({ NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'dfl-painel' }, 'projeto de produção');
bad({ NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: 'dfl-painel.firebaseapp.com' }, 'auth domain de produção'); bad({ NEXT_PUBLIC_FIREBASE_API_KEY: '' }, 'api key ausente');
bad({ DFL_HML_GOOGLE_SERVER_CLIENT_ID: 'prod-client' }, 'client id igual ao da produção'); bad({ DFL_HML_GOOGLE_SERVER_CLIENT_ID: '' }, 'client id ausente');
bad({ NEXT_PUBLIC_DFL_FINANCIAL_EPOCH1: 'true' }, 'Epoch1'); bad({ NEXT_PUBLIC_DFL_SITE_CASH_PIX_V1_ENABLED: 'true' }, 'FIN01');
bad({ NEXT_PUBLIC_DFL_SERVER_ORIGIN: 'https://dfl-entregas.vercel.app' }, 'origem de servidor');
for (const k of ['FIREBASE_SERVICE_ACCOUNT_JSON', 'FIREBASE_ADMIN_PRIVATE_KEY', 'GOOGLE_APPLICATION_CREDENTIALS', 'SUPABASE_SERVICE_ROLE_KEY', 'WHATSAPP_TOKEN']) bad({ [k]: 'v' }, `proíbe ${k}`);
ok(gate.profileProblems({ variant: 'hml', application_id: gate.APPLICATION_ID, app_name: gate.APP_NAME, firebase_project: 'dfl-finance' }).length === 0, 'perfil conforme');
ok(gate.profileProblems({ variant: 'production' }).length === 4, 'perfil de produção reprovado');

(async () => {
  // 4) Patches contra o projeto Capacitor real (fixture)
  const p = await import(path.join(root, 'scripts/patch-android-hml-variant.mjs'));
  const cfg = JSON.parse(read('capacitor.config.json'));
  const out = p.patchCapacitorConfig(cfg, 'hml-client');
  ok(out.appName === 'DFL Entregas HML' && out.appId === 'com.dfl.entregas' && out.plugins.GoogleAuth.serverClientId === 'hml-client', 'config Capacitor: nome e client id HML; pacote preservado');
  ok(cfg.plugins.GoogleAuth.serverClientId !== 'hml-client' && cfg.appName === 'DFL Entregas', 'config original intacta');
  assert.throws(() => p.patchCapacitorConfig(cfg, cfg.plugins.GoogleAuth.serverClientId)); n++;
  assert.throws(() => p.patchCapacitorConfig(cfg, '')); n++;
  const fx = process.env.DFL_ANDROID_FIXTURE;
  if (fx && fs.existsSync(path.join(fx, 'app/build.gradle'))) {
    const g = p.patchGradle(fs.readFileSync(path.join(fx, 'app/build.gradle'), 'utf8'));
    ok(g.includes('applicationId "com.dfl.entregas.hml"') && g.includes('namespace "com.dfl.entregas"'), 'gradle: applicationId HML, namespace preservado');
    const s = p.patchStrings(fs.readFileSync(path.join(fx, 'app/src/main/res/values/strings.xml'), 'utf8'));
    ok(s.includes('>DFL Entregas HML<') && s.includes('<string name="package_name">com.dfl.entregas.hml<'), 'strings: nome e package HML');
    const man = fs.readFileSync(path.join(fx, 'app/src/main/AndroidManifest.xml'), 'utf8');
    ok(/\$\{applicationId\}\.fileprovider/.test(man), 'FileProvider derivado de applicationId (sem colisão com a produção)');
    ok(!/com\.dfl\.entregas\.fileprovider/.test(man), 'sem authority fixa');
    assert.throws(() => p.patchManifest(man)); n++; // sem esquema da ponte Admin ainda
    ok(p.patchManifest(man.replace('</activity>', '<data android:scheme="dflentregas"/></activity>')).includes('dflentregashml'), 'esquema HML');
  } else console.log('(fixture Android ausente: patches de projeto gerados verificados só no CI)');
  assert.throws(() => p.patchGradle('applicationId "outro"')); n++;
  console.log(`test-app-variant-hml: ${n} verificações ok.`);
})().catch((e) => { console.error(e); process.exit(1); });
