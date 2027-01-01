const assert = require('assert'); const path = require('path'); const fs = require('fs'); const ts = require('typescript');
const out = ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', 'lib/integration/server/siteFetch.ts'), 'utf8'), { compilerOptions: { module: 1, target: 9 } }).outputText;
const mod = { exports: {} }; new Function('module', 'exports', out)(mod, mod.exports);
(async () => {
  let seen; global.fetch = async (url, init) => { seen = init; };
  const call = async (env, url) => { delete process.env.DFL_SITE_HML_BYPASS_SECRET; delete process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID; Object.assign(process.env, env); await mod.exports.siteFetch(url, { method: 'POST', headers: { a: '1' } }); return seen; };
  const hml = { NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'dfl-finance', DFL_SITE_HML_BYPASS_SECRET: 's' };
  const on = await call(hml, 'https://site-hml.vercel.app/api/x');
  assert.deepStrictEqual(on.headers, { a: '1', 'x-vercel-protection-bypass': 's' }); assert.strictEqual(on.redirect, 'error');
  for (const [env, url] of [[hml, 'https://dafamilialanches.com.br/api/x'], [hml, 'http://site-hml.vercel.app/api/x'], [{ ...hml, NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'producao' }, 'https://site-hml.vercel.app/api/x'], [{ NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'dfl-finance' }, 'https://site-hml.vercel.app/api/x']]) {
    assert.deepStrictEqual((await call(env, url)).headers, { a: '1' }, url);
  }
  console.log('Acesso protegido do Site na HML: OK');
})().catch(error => { console.error(error); process.exit(1); });
