#!/usr/bin/env node
'use strict';
/**
 * Cliente de automação (Muse) do Centro de Homologação do Acompanhamento do Entregas HML.
 * Sem segredos no repositório: tudo vem de variáveis de ambiente e nada é impresso além do resultado da ação.
 *
 *   HML_BASE_URL           https://dfl-entregas-tracking-hml.vercel.app
 *   HML_ID_TOKEN           ID token do Firebase (dfl-finance) do dono de teste; ou
 *   HML_API_KEY + HML_EMAIL + HML_PASSWORD   (conta de teste com e-mail/senha ativado no dfl-finance)
 *   HML_BYPASS_SECRET      (opcional) Protection Bypass for Automation da Vercel
 *
 *   node scripts/hml/muse-hml-tracking.cjs status|restore|reset|d05_on|d05_off
 *   node scripts/hml/muse-hml-tracking.cjs advance|issue <recebido|preparando|pronto|saiu>
 */
const ACTIONS = new Set(['status', 'restore', 'prepare', 'reset', 'advance', 'issue', 'seed_operation', 'reset_operation', 'd05_on', 'd05_off']);
const SCENARIOS = new Set(['recebido', 'preparando', 'pronto', 'saiu']);
const HML_HOST = /^https:\/\/[a-z0-9-]+-tracking-hml[a-z0-9-]*\.vercel\.app$/;

function plan(argv, env) {
  const [action, scenario] = argv;
  if (!ACTIONS.has(action)) throw new Error('Ação inválida: use status, restore, reset, advance, issue, d05_on ou d05_off.');
  if ((action === 'advance' || action === 'issue') && !SCENARIOS.has(scenario)) throw new Error('Informe o cenário: recebido, preparando, pronto ou saiu.');
  const base = String(env.HML_BASE_URL || '').replace(/\/$/, '');
  // Fail-closed: o cliente só fala com o domínio de homologação, nunca com produção.
  if (!HML_HOST.test(base)) throw new Error('HML_BASE_URL precisa ser o domínio *-tracking-hml.vercel.app.');
  return { url: `${base}/api/internal/hml-tracking`, body: { action, ...(scenario ? { scenario } : {}) } };
}
async function idToken(env, fetchImpl) {
  if (env.HML_ID_TOKEN) return env.HML_ID_TOKEN;
  if (!env.HML_API_KEY || !env.HML_EMAIL || !env.HML_PASSWORD) throw new Error('Informe HML_ID_TOKEN ou HML_API_KEY + HML_EMAIL + HML_PASSWORD.');
  const r = await fetchImpl(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(env.HML_API_KEY)}`,
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: env.HML_EMAIL, password: env.HML_PASSWORD, returnSecureToken: true }) });
  const j = await r.json().catch(() => ({}));
  if (!j.idToken) throw new Error('Login de teste recusado.');
  return j.idToken;
}
async function run(argv, env, fetchImpl = fetch) {
  const { url, body } = plan(argv, env);
  const headers = { 'content-type': 'application/json', authorization: `Bearer ${await idToken(env, fetchImpl)}` };
  if (env.HML_BYPASS_SECRET) headers['x-vercel-protection-bypass'] = env.HML_BYPASS_SECRET;
  const r = await fetchImpl(url, { method: 'POST', headers, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  // O link de acompanhamento é de uso único e fictício; o restante do resultado é seguro para log.
  return { http: r.status, ...data };
}
module.exports = { plan, run };
if (require.main === module) run(process.argv.slice(2), process.env)
  .then((out) => { console.log(JSON.stringify(out)); process.exit(out.ok === false || out.http >= 400 ? 1 : 0); })
  .catch((e) => { console.error(e.message); process.exit(2); });
