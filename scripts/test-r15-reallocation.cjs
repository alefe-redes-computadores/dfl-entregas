/* OI12: só oferece destinos que a gravação aceitaria; quem grava continua sendo updateDelivery. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const load = (file, stubs) => { const out = { exports: {} }; new Function('require', 'module', 'exports', ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(name => stubs[name], out, out.exports); return out.exports; };
const { reallocationTargets } = load('lib/operation/reallocation.ts', {
  '@/lib/operational-time': { deliveryOperationalDateKey: d => d.day, routeOperationalDateKey: r => r.day },
  '@/lib/operation/return-to-store': { isAwaitingRedelivery: d => Boolean(d.awaiting) },
  '@/lib/integration/site-order': { isCancelledSiteDelivery: d => Boolean(d.cancelled) },
});
const routes = [
  { id: 'a', status: 'aberta', day: '2026-12-27' },
  { id: 'b', status: 'aberta', day: '2026-12-27' },
  { id: 'c', status: 'fechada', day: '2026-12-27' },
  { id: 'd', status: 'aberta', day: '2026-12-26' },
];
const order = { route_id: 'a', day: '2026-12-27' };
assert.deepEqual(reallocationTargets(order, routes).map(r => r.id), ['b'], 'só rota aberta, outra, do mesmo dia');
for (const blocked of [{ completed: true }, { cancelled: true }, { awaiting: true }, { route_id: '' }, { day: '' }]) {
  assert.deepEqual(reallocationTargets({ ...order, ...blocked }, routes), [], JSON.stringify(blocked));
}
const sheet = read('components/operation/ReallocateSheet.tsx');
assert.match(sheet, /updateDelivery\(delivery\.id, \{ route_id: target\.id \}\)/, 'grava pela autoridade que aplica as travas');
assert.match(sheet, /flight\.current \|\| !target/, 'toque duplo não grava duas vezes');
assert.match(sheet, /Nada é enviado sozinho/);
assert.match(read('app/entregas/details/page.tsx'), /Realocar entrega/);
console.log('R15 reallocation: PASS');
