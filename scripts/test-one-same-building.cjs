// L09: aviso de mesmo prédio sem fundir pedidos.
const fs = require('fs'), ts = require('typescript'), assert = require('assert');
const load = (file, deps = {}) => { const m = { exports: {} }; new Function('module', 'exports', 'require', ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(m, m.exports, id => deps[id] || {}); return m.exports; };
const identity = load('lib/customer-identity.ts');
const { sameAddressSignals } = load('lib/operation/ligeiro-signals.ts', {
  '@/lib/customer-identity': identity,
  '@/lib/operation/visit-group': load('lib/operation/visit-group.ts', { '@/lib/customer-identity': identity, '@/lib/operational-address': { canonicalizeOperationalAddress: v => ({ address: v || '' }) } }),
  '@/lib/operational-address': { canonicalizeOperationalAddress: v => ({ address: v || '' }) },
  '@/lib/integration/site-order': { isCancelledSiteDelivery: () => false },
  '@/lib/delivery-mode': { isDeliveryFulfillment: () => true },
  '@/lib/operational-time': { routeStartedAt: () => null },
});
const route = { id: 'r', status: 'aberta', name: 'Rota 1' };
const order = (id, address, extra) => ({ id, address_string: address, customer_name: id, ...extra });
const run = deliveries => sameAddressSignals({ route, routes: [route], deliveries, dayKey: () => 'd' });
const found = run([order('a', 'Rua das Flores, 120 apto 11', { route_id: 'r' }), order('b', 'Rua das Flores, 120 apto 34')]);
assert.strictEqual(found.deliveryId, 'b');
assert.match(found.signals[0].title, /Mesmo prédio/);
assert.strictEqual(run([order('a', 'Rua das Flores, 120 apto 11', { route_id: 'r' }), order('b', 'Rua das Flores, 122 apto 11')]).deliveryId, null, 'número diferente silencia');
assert.strictEqual(run([order('a', 'Rua das Flores, 120', { route_id: 'r' }), order('b', 'Rua das Flores, 130')]).deliveryId, null);
assert.match(run([order('a', 'Rua das Flores, 120', { route_id: 'r' }), order('b', 'Rua das Flores, 120')]).signals[0].title, /Mesmo endereço/);
console.log('OK: L09 mesmo prédio');
