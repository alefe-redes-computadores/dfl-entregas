// DS60/DS61: cada tentativa aparece na ordem em que ocorreu e o dinheiro fica separado.
const assert = require('node:assert'); const fs = require('node:fs'); const ts = require('typescript');
const out = ts.transpileModule(fs.readFileSync('lib/delivery-attempts.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const mod = { exports: {} }; new Function('module', 'exports', 'require', out)(mod, mod.exports, require);
const history = [
  { id: 'b', reason: 'no_response', at: '2026-12-20T21:00:00Z', returned_to_store: true },
  { id: 'a', reason: 'customer_absent', at: '2026-12-20T20:00:00Z', motoboy_name: 'Fictício' },
];
const rows = mod.exports.deliveryAttemptTimeline(history);
assert.deepStrictEqual(rows.map(r => r.key), ['attempt:a', 'attempt:b']);
assert.strictEqual(rows[0].label, '1ª tentativa não concluída');
assert.strictEqual(rows[0].detail, 'Cliente ausente · Fictício');
assert.strictEqual(rows[1].detail, 'Cliente não atendeu · voltou à loja');
assert.deepStrictEqual(history.map(h => h.id), ['b', 'a'], 'o histórico original não é alterado');
assert.deepStrictEqual(mod.exports.deliveryAttemptTimeline(undefined), []);
const page = fs.readFileSync('app/entregas/details/page.tsx', 'utf8');
assert.match(page, /Situação financeira da retentativa/);
assert.match(page, /Sem cobrança adicional registrada/);
console.log('order attempt history: OK');
