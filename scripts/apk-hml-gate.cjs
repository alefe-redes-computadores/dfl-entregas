#!/usr/bin/env node
'use strict';
/** Gate fail-closed da variante Android HML (DFL Entregas HML).
 *   prepare            valida o ambiente de build e grava public/dfl-hml-build-profile.json
 *   verify-out <dir>   confere o export estático (perfil, sem /hml, sem /api)
 *   verify-apk <apk>   confere o pacote final (applicationId, nome, perfil embutido)
 * Nada aqui lê, imprime ou grava valores secretos. */
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process');
const PROFILE_NAME = 'dfl-hml-build-profile.json';
const APPLICATION_ID = 'com.dfl.entregas.hml', APP_NAME = 'DFL Entregas HML', PROJECT = 'dfl-finance';
const FORBIDDEN_ENV = /SERVICE_ACCOUNT|PRIVATE_KEY|FIREBASE_ADMIN|ADMIN_SDK|GOOGLE_APPLICATION_CREDENTIALS|SUPABASE|WHATSAPP/i;

function checkEnv(env, productionClientId) {
  const problems = [];
  const need = (k) => { if (!String(env[k] || '').trim()) problems.push(`Variável ausente: ${k}.`); };
  if (env.NEXT_PUBLIC_DFL_APP_VARIANT !== 'hml') problems.push('NEXT_PUBLIC_DFL_APP_VARIANT precisa ser "hml".');
  for (const k of ['NEXT_PUBLIC_FIREBASE_API_KEY', 'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN', 'NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET',
    'NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID', 'NEXT_PUBLIC_FIREBASE_APP_ID', 'DFL_HML_GOOGLE_SERVER_CLIENT_ID']) need(k);
  if (env.NEXT_PUBLIC_FIREBASE_PROJECT_ID && env.NEXT_PUBLIC_FIREBASE_PROJECT_ID !== PROJECT) problems.push(`Projeto Firebase precisa ser ${PROJECT}.`);
  if (env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN && env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN !== `${PROJECT}.firebaseapp.com`) problems.push(`Auth domain precisa ser ${PROJECT}.firebaseapp.com.`);
  if (productionClientId && env.DFL_HML_GOOGLE_SERVER_CLIENT_ID === productionClientId) problems.push('Client ID do Google igual ao da produção.');
  if (env.NEXT_PUBLIC_DFL_FINANCIAL_EPOCH1 === 'true' || env.NEXT_PUBLIC_DFL_SITE_CASH_PIX_V1_ENABLED === 'true') problems.push('Epoch1/FIN01 são exclusivos da produção.');
  if (String(env.NEXT_PUBLIC_DFL_SERVER_ORIGIN || '').trim()) problems.push('A variante HML não usa origem de servidor financeiro.');
  for (const k of Object.keys(env)) if (FORBIDDEN_ENV.test(k)) problems.push(`Variável proibida no build do cliente: ${k}.`);
  return problems;
}
const fail = (list) => { for (const m of list) console.error(`ERRO: ${m}`); process.exit(1); };
function prepare() {
  const cfg = JSON.parse(fs.readFileSync('capacitor.config.json', 'utf8'));
  const original = cfg?.plugins?.GoogleAuth?.serverClientId;
  const problems = checkEnv(process.env, original);
  if (problems.length) fail(problems);
  const profile = { variant: 'hml', application_id: APPLICATION_ID, app_name: APP_NAME, firebase_project: PROJECT, source_sha: process.env.GITHUB_SHA || 'local' };
  fs.mkdirSync('public', { recursive: true });
  fs.writeFileSync(path.join('public', PROFILE_NAME), JSON.stringify(profile, null, 2) + '\n');
  console.log('Gate HML: ambiente válido; perfil gravado em public/' + PROFILE_NAME);
}
function profileProblems(profile) {
  const want = { variant: 'hml', application_id: APPLICATION_ID, app_name: APP_NAME, firebase_project: PROJECT };
  return Object.entries(want).filter(([k, v]) => profile?.[k] !== v).map(([k]) => `Perfil HML divergente em ${k}.`);
}
function verifyOut(dir) {
  const problems = [];
  try { problems.push(...profileProblems(JSON.parse(fs.readFileSync(path.join(dir, PROFILE_NAME), 'utf8')))); } catch { problems.push('Perfil HML ausente no export.'); }
  if (fs.existsSync(path.join(dir, 'hml')) || fs.existsSync(path.join(dir, 'hml.html'))) problems.push('Rota /hml não pode existir no pacote do app.');
  if (fs.existsSync(path.join(dir, 'api'))) problems.push('APIs de servidor não podem existir no pacote do app.');
  if (problems.length) fail(problems);
  console.log('Gate HML: export estático conforme.');
}
function badging(apk) {
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || '';
  const bt = path.join(sdk, 'build-tools');
  const versions = fs.existsSync(bt) ? fs.readdirSync(bt).sort() : [];
  const aapt = versions.length ? path.join(bt, versions[versions.length - 1], 'aapt') : '';
  if (!aapt || !fs.existsSync(aapt)) throw new Error('aapt não encontrado no SDK.');
  return cp.execFileSync(aapt, ['dump', 'badging', apk], { encoding: 'utf8', maxBuffer: 1 << 26 });
}
function verifyApk(apk) {
  const problems = [];
  const info = badging(apk);
  if (!info.includes(`package: name='${APPLICATION_ID}'`)) problems.push(`applicationId do APK diferente de ${APPLICATION_ID}.`);
  if (!info.includes(`application-label:'${APP_NAME}'`)) problems.push('Nome do app diferente do esperado.');
  let entry = '';
  try { entry = cp.execFileSync('unzip', ['-p', apk, `assets/public/${PROFILE_NAME}`], { encoding: 'utf8' }); } catch { problems.push('Perfil HML não embutido no APK.'); }
  if (entry) { try { problems.push(...profileProblems(JSON.parse(entry))); } catch { problems.push('Perfil HML embutido inválido.'); } }
  const names = cp.execFileSync('unzip', ['-Z1', apk], { encoding: 'utf8' }).split('\n');
  if (names.some((n) => /^assets\/public\/(hml|api)(\/|\.html$)/.test(n))) problems.push('APK contém rota /hml ou /api.');
  if (problems.length) fail(problems);
  console.log(`Gate HML: APK conforme (${APPLICATION_ID}, "${APP_NAME}").`);
}
module.exports = { checkEnv, profileProblems, APPLICATION_ID, APP_NAME, PROJECT, PROFILE_NAME };
if (require.main === module) {
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === 'prepare') prepare(); else if (cmd === 'verify-out') verifyOut(arg); else if (cmd === 'verify-apk') verifyApk(arg);
  else { console.error('Uso: apk-hml-gate.cjs prepare | verify-out <dir> | verify-apk <apk>'); process.exit(2); }
}
