const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript');
const storage = new Map();
global.window = {}; global.localStorage = { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)) };
const m = { exports: {} };
new Function('require', 'module', 'exports', ts.transpileModule(fs.readFileSync('lib/delivery-inbox.ts', 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(() => ({}), m, m.exports);
const { loadInboxDay, recoverInterruptedInboxDrafts, DELIVERY_INBOX_PREFIX } = m.exports;
const day = '2026-12-22';
const whole = { id: 'ok', dayKey: day, createdAt: 'x', updatedAt: 'x', source: 'ifood', status: 'ready', rawText: 't', parsed: { orderId: '1', ifoodId: '2' }, confidence: 100, missingFields: [] };
// Reproduz a tela quebrada: rascunho sem `parsed` (e lista com lixo) no armazenamento local.
storage.set(DELIVERY_INBOX_PREFIX + day, JSON.stringify({ version: 1, dayKey: day, drafts: [
  whole, null, 'lixo', { id: 'semparsed', status: 'ready', rawText: 'Pedido 123 Maria' }, { status: 'launched', parsed: null },
] }));
const loaded = recoverInterruptedInboxDrafts(loadInboxDay(day)).drafts;
assert.equal(loaded.length, 3);
assert.deepEqual(loaded[0], whole, 'registro íntegro não é tocado');
assert.equal(loaded[1].status, 'review');
assert.equal(loaded[1].rawText, 'Pedido 123 Maria', 'texto original preservado');
assert.equal(loaded[1].parsed.ifoodId, '');
assert.deepEqual(loaded[1].missingFields, ['leitura do pedido']);
assert.equal(loaded[2].status, 'launched', 'o que já foi lançado não volta para a fila');
assert(loaded[2].id);
console.log('ONE inbox recovery PASS');
