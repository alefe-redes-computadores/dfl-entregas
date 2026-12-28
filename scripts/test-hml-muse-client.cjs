'use strict';
/** Prova hermética do cliente de automação do Muse (fetch simulado; sem rede, sem segredos). */
const assert = require('node:assert/strict');
const { plan, run } = require('./hml/muse-hml-tracking.cjs');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const base = { HML_BASE_URL: 'https://dfl-entregas-tracking-hml.vercel.app', HML_ID_TOKEN: 'TOKEN-FICTICIO' };
const throws = (f) => { try { f(); return false; } catch { return true; } };
ok(plan(['status'], base).url.endsWith('/api/internal/hml-tracking'), 'URL da rota interna');
ok(throws(() => plan(['status'], { ...base, HML_BASE_URL: 'https://dfl-entregas.vercel.app' })), 'produção recusada');
ok(throws(() => plan(['status'], { ...base, HML_BASE_URL: 'http://dfl-entregas-tracking-hml.vercel.app' })), 'http recusado');
ok(throws(() => plan(['status'], { ...base, HML_BASE_URL: 'https://evil.example/dfl-entregas-tracking-hml.vercel.app' })), 'domínio estranho recusado');
ok(throws(() => plan(['apagar-tudo'], base)), 'ação desconhecida recusada');
ok(plan(['d05_on'], base).body.action === 'd05_on' && plan(['d05_off'], base).body.action === 'd05_off', 'liga e desliga D05 só na HML');
ok(throws(() => plan(['advance'], base)) && throws(() => plan(['issue', 'inexistente'], base)), 'cenário obrigatório e validado');
(async () => {
  const calls = [];
  const fake = async (url, init) => { calls.push({ url, init }); return { status: 200, json: async () => ({ ok: true, changed: true }) }; };
  const out = await run(['advance', 'recebido'], { ...base, HML_BYPASS_SECRET: 'BYPASS-FICTICIO' }, fake);
  ok(out.http === 200 && out.ok === true, 'resultado repassado');
  ok(calls.length === 1 && calls[0].init.headers.authorization === 'Bearer TOKEN-FICTICIO' && calls[0].init.headers['x-vercel-protection-bypass'] === 'BYPASS-FICTICIO', 'token e bypass vão só nos cabeçalhos');
  ok(JSON.parse(calls[0].init.body).scenario === 'recebido' && !JSON.stringify(out).includes('TOKEN-FICTICIO'), 'corpo correto e resultado sem segredo');
  const login = [];
  const fake2 = async (url, init) => { login.push(url); return url.includes('identitytoolkit') ? { status: 200, json: async () => ({ idToken: 'T2' }) } : { status: 200, json: async () => ({ ok: true }) }; };
  await run(['status'], { HML_BASE_URL: base.HML_BASE_URL, HML_API_KEY: 'k', HML_EMAIL: 'teste@exemplo.invalid', HML_PASSWORD: 'x' }, fake2);
  ok(login.length === 2 && login[0].includes('signInWithPassword'), 'login de teste por e-mail/senha quando não há token');
  console.log(`ok hml muse client (${n} checks)`);
})().catch((e) => { console.error(e); process.exit(1); });
