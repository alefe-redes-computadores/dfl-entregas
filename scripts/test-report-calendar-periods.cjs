/* DS04: recortes de calendário dos relatórios. Função pura extraída do modelo, sem rede. */
'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const ts = require('typescript');

const source = fs.readFileSync('lib/reports/buildReportModel.ts', 'utf8');
const fn = source.slice(source.indexOf('function calendarRange('), source.indexOf('function buildPeriod('));
const js = ts.transpileModule(fn, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
const shift = (key, days) => new Date(Date.parse(`${key}T12:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
const range = new Function('shiftDateKey', `${js}; return calendarRange;`)(shift);
const same = (key, today, expected, custom) => assert.deepEqual(range(key, today, custom), expected, `${key} em ${today}`);
const r = (startKey, endKey, previousStartKey, previousEndKey) => ({ startKey, endKey, previousStartKey, previousEndKey });

same('yesterday', '2026-01-01', r('2025-12-31', '2025-12-31', '2025-12-30', '2025-12-30'));
same('month', '2026-12-24', r('2026-12-01', '2026-12-24', '2026-11-01', '2026-11-24'));
// Mês anterior mais curto: a comparação não passa do último dia dele.
same('month', '2026-03-31', r('2026-03-01', '2026-03-31', '2026-02-01', '2026-02-28'));
same('lastMonth', '2026-01-15', r('2025-12-01', '2025-12-31', '2025-11-01', '2025-11-30'));
// Datas invertidas são ordenadas; a janela anterior tem a mesma duração.
same('custom', '2026-12-24', r('2026-12-10', '2026-12-12', '2026-12-07', '2026-12-09'), { startKey: '2026-12-12', endKey: '2026-12-10' });
assert.equal(range('custom', '2026-12-24', { startKey: '', endKey: '' }), null);
assert.equal(range('7d', '2026-12-24'), null);
console.log('Períodos de calendário dos relatórios: 7 casos OK');
