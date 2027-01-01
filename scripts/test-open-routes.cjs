// Fonte única de rotas abertas: hoje e dias anteriores nunca se confundem.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const load = (file, deps = {}) => { const mod = { exports: {} }; new Function('module', 'exports', 'require', ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: 1, target: 9 } }).outputText)(mod, mod.exports, id => deps[id]); return mod.exports; };
const time = load('lib/operational-time.ts');
const { splitOpenRoutes, openRoutesLabel } = load('lib/operation/open-routes.ts', { '@/lib/operational-time': time });
const route = (id, date, status = 'aberta') => ({ id, operational_date: date, status });
const result = splitOpenRoutes([route('a', '2026-12-23'), route('b', '2026-12-20'), route('c', '2026-12-18'), route('d', '2026-12-18', 'fechada'), route('e', '2026-12-24')], '2026-12-23');
assert.deepEqual(result.onDate.map(r => r.id), ['a']);
assert.deepEqual(result.earlier.map(r => r.id), ['c', 'b']);
assert.equal(result.oldestDateKey, '2026-12-18');
assert.equal(result.all.length, 4);
assert.equal(openRoutesLabel(1, 2), '1 aberta hoje · 2 de dias anteriores');
assert.equal(openRoutesLabel(0, 0), 'Livre agora');
for (const file of ['app/page.tsx', 'app/loja/page.tsx', 'app/entregas/nova/page.tsx']) assert.ok(fs.readFileSync(file, 'utf8').includes('<EarlierOpenRoutesNotice/>'), file + ' declara rotas de outros dias');
console.log('Open routes single source PASS');
