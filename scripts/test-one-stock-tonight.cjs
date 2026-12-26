// L16: ruptura projetada no turno.
const fs = require('fs'), ts = require('typescript'), assert = require('assert');
const load = (file, deps = {}) => { const m = { exports: {} }; new Function('module', 'exports', 'require', ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(m, m.exports, id => deps[id]); return m.exports; };
const authority = load('lib/stock-movement-authority.ts');
const { tonightRupture } = load('lib/operation/stock-tonight.ts', { '@/lib/stock-movement-authority': authority });
const now = Date.parse('2026-12-26T23:00:00Z');
const product = { id: 'p', name: 'Coca 2L', active: true, current_quantity: 6 };
const out = (minutes, quantity, extra = {}) => ({ product_id: 'p', type: 'saida', quantity, reason: 'Baixa do pedido', occurred_at: new Date(now - minutes * 60000).toISOString(), ...extra });
const steady = [out(120, 2), out(60, 2), out(30, 2)];
const row = tonightRupture(product, steady, now);
assert.ok(row && Math.abs(row.runsOutAt - (now + 2 * 3600000)) < 60000, '6 un. a 3/h acabam em 2 h');
assert.strictEqual(tonightRupture(product, steady.slice(1), now), null, 'amostra pequena silencia');
assert.strictEqual(tonightRupture({ ...product, current_quantity: 100 }, steady, now), null, 'fora do turno silencia');
assert.strictEqual(tonightRupture(product, steady.map(m => ({ ...m, reason: 'Ajuste de contagem' })), now), null, 'ajuste não é consumo');
const reversed = [out(120, 2, { source_delivery_ids: ['a'] }), out(60, 2), out(30, 2), { product_id: 'p', type: 'entrada', quantity: 2, reason: 'Estorno do pedido', source_delivery_ids: ['a'], occurred_at: new Date(now - 100 * 60000).toISOString() }];
assert.strictEqual(tonightRupture(product, reversed, now), null, 'estorno não infla o ritmo');
console.log('OK: L16 ruptura no turno');
