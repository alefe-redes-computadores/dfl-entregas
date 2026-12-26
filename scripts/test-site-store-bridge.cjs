#!/usr/bin/env node
'use strict';
// Ponte Entregas -> Site: segredo só no servidor de homologação, sem produção, indisponível e recuperação.
const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript');
const source = fs.readFileSync('app/api/integration/site-store/route.ts', 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: 9 } }).outputText;
const isolationCode = ts.transpileModule(fs.readFileSync('lib/environment-isolation.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: 9 } }).outputText;
// A autoridade real de isolamento, carregada com o ambiente do cenário.
const isolation = env => { const m = { exports: {} }; new Function('module', 'exports', 'require', 'process', isolationCode)(m, m.exports, () => ({ isHmlVariant: false }), { env }); return m.exports; };
const NextResponse = { json: (body, init = {}) => ({ body, status: init.status || 200, headers: init.headers }) };
async function call(env, reply) {
  const calls = [], module_ = { exports: {} };
  new Function('module', 'exports', 'require', 'process', 'fetch', code)(module_, module_.exports, name => name === 'next/server' ? { NextResponse } : isolation(env), { env },
    async (url, init) => { calls.push({ url: String(url), init }); if (reply === 'throw') throw new Error('rede'); return reply; });
  return { out: await module_.exports.GET(), calls };
}
const good = { ok: true, text: async () => JSON.stringify({ ok: true, schemaVersion: 1 }) };
const secret = 'SEGREDO-FICTICIO';
const hml = { NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'dfl-finance', DFL_SITE_INTEGRATION_URL: 'https://site-hml.vercel.app/api/integration/events', DFL_SITE_HML_BYPASS_SECRET: secret };
(async () => {
  let r = await call(hml, good);
  assert.equal(r.out.status, 200);
  assert.equal(r.calls[0].url, 'https://site-hml.vercel.app/api/public/store');
  assert.equal(r.calls[0].init.headers['x-vercel-protection-bypass'], secret);
  assert.equal(r.calls[0].init.redirect, 'error', 'o segredo nunca segue redirecionamento');
  assert.ok(!JSON.stringify(r.out).includes(secret), 'resposta não devolve o segredo');
  r = await call({ ...hml, NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'producao', DFL_SITE_INTEGRATION_URL: 'https://www.dafamilialanches.com.br' }, good);
  assert.equal(r.calls[0].init.headers['x-vercel-protection-bypass'], undefined, 'produção não envia o segredo');
  r = await call({ ...hml, DFL_SITE_INTEGRATION_URL: 'https://www.dafamilialanches.com.br' }, good);
  assert.deepEqual([r.out.status, r.calls.length], [503, 0], 'homologação nunca lê a produção');
  for (const reply of [{ ok: false }, 'throw', { ok: true, text: async () => '<html>login</html>' }]) {
    assert.equal((await call(hml, reply)).out.status, 503, 'indisponível não inventa dado');
  }
  assert.equal((await call(hml, good)).out.status, 200, 'recupera na chamada seguinte, sem cache de erro');
  assert.equal((await call({}, good)).out.status, 503);
  assert.ok(!fs.readFileSync('components/store/SiteKnowledgeCard.tsx', 'utf8').includes('BYPASS'), 'aparelho não conhece o segredo');
  console.log('Ponte Site HML: acesso, isolamento, indisponibilidade e recuperação OK');
})().catch(error => { console.error(error); process.exit(1); });
