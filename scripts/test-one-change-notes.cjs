// L12: cédulas do troco por parada.
const fs = require('fs'), ts = require('typescript'), assert = require('assert');
const m = { exports: {} };
new Function('module', 'exports', ts.transpileModule(fs.readFileSync('lib/operation/change-denominations.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(m, m.exports);
const { planChangeNotes, totalNotes, notesText } = m.exports;
const stops = [{ stop: 1, label: 'A', changeCents: 5000 }, { stop: 2, label: 'B', changeCents: 3000 }, { stop: 3, label: 'C', changeCents: 2000 }];

const free = planChangeNotes(stops);
assert.deepStrictEqual(free.map(s => s.notes), [{ 50: 1 }, { 20: 1, 10: 1 }, { 20: 1 }]);
assert.strictEqual(notesText(totalNotes(free)), '1× R$ 50 + 2× R$ 20 + 1× R$ 10');

// Valor suficiente (100) não garante as cédulas: aponta a parada exata.
const short = planChangeNotes(stops, { 50: 2 });
assert.deepStrictEqual(short.map(s => s.missingCents), [0, 3000, 2000]);
const third = planChangeNotes(stops, { 50: 1, 20: 2, 10: 1 });
assert.ok(third.every(s => s.missingCents === 0));
const noTen = planChangeNotes(stops, { 50: 1, 20: 2 });
assert.deepStrictEqual(noTen.map(s => [s.stop, s.missingCents]), [[1, 0], [2, 1000], [3, 0]]);

// 6 sai em três notas de 2 quando não há de 5; centavos e R$ 1 saem em moedas.
assert.deepStrictEqual(planChangeNotes([{ stop: 1, label: 'x', changeCents: 600 }])[0].notes, { 2: 3 });
const odd = planChangeNotes([{ stop: 1, label: 'x', changeCents: 1350 }])[0];
assert.strictEqual(odd.coinsCents, 50); // cédulas primeiro: 5 + 2+2+2+2
assert.deepStrictEqual(odd.notes, { 5: 1, 2: 4 });
// Sem troco (Pix/cartão/sem pedido de troco): silêncio.
assert.strictEqual(planChangeNotes([{ stop: 1, label: 'x', changeCents: 0 }]).length, 0);
console.log('OK: L12 cédulas do troco por parada');
