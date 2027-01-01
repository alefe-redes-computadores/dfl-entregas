#!/usr/bin/env node
/* R19 — Home em data futura: programação do dia e próxima abertura contadas da data consultada. */
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
const fs = require('node:fs');
const ts = require('typescript');
const root = path.join(__dirname, '..');
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (request.startsWith('@/')) request = path.join(root, request.slice(2));
  return resolve.call(this, request, ...rest);
};
require.extensions['.ts'] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, file);
const { nextOpeningFrom, dayProgram } = require(path.join(root, 'lib/operation/opening.ts'));

const night = { active: true, shifts: [{ start: '18:00', end: '23:00' }] }, closed = { active: false, shifts: [] };
// Quinta a domingo, 18h às 23h. 29/12/2026 é terça.
const calendar = { schedule: { 0: night, 1: closed, 2: closed, 3: closed, 4: night, 5: night, 6: night }, holidaysOverrides: { '2026-12-31': { active: false, shifts: [] }, '2027-01-04': { active: true, shifts: [{ start: '12:30', end: '15:00' }] } } };
const now = Date.parse('2026-12-29T21:00:00-03:00');
assert.equal(nextOpeningFrom(calendar, now, '2026-12-29').label, 'Sexta-feira às 18h', 'a exceção de 31/12 é pulada');
assert.equal(nextOpeningFrom(calendar, now, '2027-01-03').key, '2027-01-03', 'data futura com expediente abre no próprio dia');
assert.equal(nextOpeningFrom(calendar, now, '2027-01-04').label, 'Segunda-feira às 12h30', 'exceção que abre em dia normalmente fechado');
assert.equal(nextOpeningFrom(calendar, now, '2027-01-05').key, '2027-01-07', 'dia sem expediente aponta o seguinte');
assert.match(nextOpeningFrom(calendar, now, '2027-01-12').label, /14\/01, às 18h/, 'mais de uma semana mostra a data');
assert.equal(nextOpeningFrom(calendar, Date.parse('2027-01-02T23:30:00-03:00'), '2027-01-01').label, 'Amanhã às 18h', 'nunca antes de agora');
assert.equal(dayProgram(calendar, '2027-01-02').text, '18h às 23h');
assert.equal(dayProgram(calendar, '2026-12-31').text, 'Sem atendimento: exceção do calendário');
assert.equal(dayProgram(calendar, '2027-01-05').text, 'Sem atendimento neste dia');
assert.equal(dayProgram({}, '2027-01-05').active, false);
assert.equal(nextOpeningFrom({}, now, '2026-12-29'), null, 'sem cadastro não se inventa horário');
const home = fs.readFileSync(path.join(root, 'app/page.tsx'), 'utf8');
assert.match(home, /todaySelected\|\|futureSelected/);
assert.match(home, /<BeforeOpening date=\{selectedDateKey\}\/>/);
console.log('R19 abertura em data futura: OK');
