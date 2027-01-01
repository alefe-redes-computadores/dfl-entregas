// L11: só causas ligadas por ID; sem evidência, nada é inventado.
const fs = require('fs'), ts = require('typescript'), assert = require('assert');
const load = (file, deps = {}) => { const m = { exports: {} }; new Function('module', 'exports', 'require', ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(m, m.exports, id => deps[id] || {}); return m.exports; };
const { settlementDivergenceCauses: causes } = load('lib/operation/settlement-divergence.ts', { '@/lib/delivery-finance': { deliveryCustomerCharge: d => d.value, deriveDeliveryPaymentState: d => d.is_paid ? 'paid' : 'collect_on_delivery' } });
const base = { divergenceCents: 3000, routeIds: new Set(['r']), deliveries: [{ id: 'p', route_id: 'r', value: 30, payment_method: 'pix', is_paid: false, customer_name: 'A' }, { id: 'x', route_id: 'outra', value: 30, payment_method: 'dinheiro' }], adjustments: [{ id: 'a', kind: 'advance', amount: 10, created_at: '2026-12-26T23:14:00Z' }, { id: 'b', kind: 'meal', amount: 30 }] };
assert.deepStrictEqual(causes(base).map(c => c.id), ['a', 'p']);
assert.deepStrictEqual(causes({ ...base, deliveries: [] }).map(c => c.id), ['a']);
assert.deepStrictEqual(causes({ ...base, divergenceCents: 0 }), []);
assert.deepStrictEqual(causes({ ...base, deliveries: [], adjustments: [] }), []);
console.log('OK: L11 causas por ID');
