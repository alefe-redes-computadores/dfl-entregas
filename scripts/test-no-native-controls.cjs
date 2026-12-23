// Mandato transversal §06: superfícies operacionais usam os seletores e diálogos do app.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const files = [];
const walk = dir => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(tsx|ts)$/.test(entry.name)) files.push(full);
  }
};
['app', 'components', 'hooks', 'lib'].forEach(walk);

const forbidden = [
  [/<select[\s>]/, 'lista nativa (use PremiumChoicePicker)'],
  [/type=["'](date|time|datetime-local|month|week)["']/, 'data ou hora nativa (use PremiumTemporalFields)'],
  [/\bwindow\.(confirm|alert|prompt)\(/, 'diálogo nativo (use confirmOperationalAction ou operational-toast)'],
];
const found = [];
for (const file of files) {
  const source = fs.readFileSync(file, 'utf8');
  for (const [pattern, reason] of forbidden) if (pattern.test(source)) found.push(file + ': ' + reason);
}
assert.deepEqual(found, [], 'controles genéricos:\n' + found.join('\n'));
console.log('NO NATIVE CONTROLS: ' + files.length + ' arquivos sem lista, data, hora ou diálogo nativo');
