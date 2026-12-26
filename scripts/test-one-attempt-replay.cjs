// L03: repetir o registro não duplica visita nem remuneração.
const fs = require('fs'), ts = require('typescript'), assert = require('assert');
const load = (file, deps = {}) => { const m = { exports: {} }; new Function('module', 'exports', 'require', ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(m, m.exports, id => deps[id] || {}); return m.exports; };
const { appendDeliveryAttempt } = load('lib/delivery-attempts.ts');
const { confirmedAttemptVisits } = load('lib/operation/return-to-store.ts');
const attempt = { id: 't1', reason: 'customer_absent', at: '2026-12-26T12:00:00Z', route_id: 'r', motoboy_id: 'm', operational_date: '2026-12-26', physical_visit_confirmed: true };
let history = appendDeliveryAttempt(undefined, attempt);
let replay; try { replay = appendDeliveryAttempt(history, attempt); } catch { replay = history; }
const delivery = { id: 'd', delivery_attempts: replay };
// O mesmo pedido em duas projeções também conta uma vez.
const rows = confirmedAttemptVisits([delivery, delivery], new Set(['r']), '2026-12-26', { id: 'm', name: 'M' });
assert.strictEqual(rows.length, 1);
assert.match(fs.readFileSync('components/home/DeliveryCard.tsx', 'utf8'), /A visita conta na diária do dia/);
console.log('OK: L03 replay não duplica');
