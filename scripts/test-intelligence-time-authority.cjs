// Registros com data futura não contam como histórico em nenhuma análise.
const assert = require('node:assert'); const fs = require('node:fs'); const path = require('node:path'); const ts = require('typescript');
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file).exports;
  const out = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText;
  const mod = { exports: {} }; cache.set(file, mod);
  const local = (name) => {
    const base = name.startsWith('@/') ? path.resolve(name.slice(2)) : name.startsWith('.') ? path.resolve(path.dirname(file), name) : null;
    if (!base) return require(name);
    return load([base + '.ts', base + '.tsx', path.join(base, 'index.ts')].find(f => fs.existsSync(f)));
  };
  new Function('module', 'exports', 'require', out)(mod, mod.exports, local);
  return mod.exports;
}
const { buildOperationalIntelligence } = load(path.resolve('lib/delivery-intelligence/buildOperationalIntelligence.ts'));
const now = new Date('2026-12-20T20:00:00-03:00');
const order = (id, created_at) => ({ id, created_at, value: 10, completed: true, fulfillment_mode: 'delivery', address_string: 'Rua Fictícia, 1' });
const base = [order('a', '2026-12-20T18:00:00-03:00')];
const run = (deliveries, window) => buildOperationalIntelligence({ deliveries, routes: [], stockSupplies: [], stockMovements: [], stockProducts: [], customers: [], motoboys: [], now, window });
const strip = (r) => JSON.stringify(r);
for (const window of [undefined, { mode: 'all' }]) {
  assert.strictEqual(strip(run([...base, order('hoje-mais-tarde', '2026-12-20T23:00:00-03:00'), order('ano-que-vem', '2027-12-20T18:00:00-03:00')], window)), strip(run(base, window)));
}
console.log('intelligence time authority: OK');
