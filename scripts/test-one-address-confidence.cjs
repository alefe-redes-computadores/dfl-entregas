// L22 e L27: confiança do endereço e anomalia do link.
const fs = require('fs'), ts = require('typescript'), assert = require('assert');
const load = file => { const m = { exports: {} }; new Function('module', 'exports', ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(m, m.exports); return m.exports; };
const { addressConfidence } = load('lib/operation/address-confidence.ts');
const now = Date.parse('2026-12-26T12:00:00Z');
const d = (id, day, extra) => ({ id, customer_id: 'c', address_string: 'Rua A, 10 ap 2', completed: true, created_at: `2026-12-${day}T12:00:00Z`, ...extra });
const history = [d('1', '01'), d('2', '10'), d('3', '20')];
const current = { id: 'x', customer_id: 'c', address_string: 'rua a 10 AP 2' };
assert.deepStrictEqual(addressConfidence(current, history, now), { count: 3, days: 6 });
assert.strictEqual(addressConfidence(current, history.slice(1), now), null, 'menos de 3 silencia');
assert.strictEqual(addressConfidence({ ...current, address_string: 'Rua A, 10 ap 3' }, history, now), null, 'outro apartamento não herda');
assert.strictEqual(addressConfidence({ ...current, customer_id: 'z' }, history, now), null, 'outro cliente não herda');
assert.strictEqual(addressConfidence(current, [...history, d('4', '22', { completed: false, delivery_attempts: [{ at: '2026-12-22T13:00:00Z', reason: 'customer_absent' }] })], now), null, 'tentativa frustrada posterior zera');
const { linkHealthLine } = load('lib/tracking/link-health-line.ts');
assert.match(linkHealthLine({ state: 'active', opens: 40, last_opened_at: null }, 'out_for_delivery', now), /revogue e gere outro/);
assert.match(linkHealthLine({ state: 'active', opens: 3, last_opened_at: null }, 'out_for_delivery', now), /Link ativo/);
console.log('OK: L22 confiança do endereço e L27 anomalia do link');
