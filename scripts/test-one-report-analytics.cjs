'use strict';
/** RI09/GOLD 162–163: as contas dos gráficos, sem inventar o que não foi registrado. */
const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript');
const load = (file, deps) => { const mod = { exports: {} }; new Function('require', 'module', 'exports', ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(name => deps[name], mod, mod.exports); return mod.exports; };
const { weekHourHeatmap, teamPerformance } = load('lib/reports/analytics.ts', { './report-order-status': { reportOrderStatus: item => (item.cancelled ? 'Cancelado' : item.completed ? 'Concluído' : 'Pendente') } });

const order = (hour, day, extra = {}) => ({ reportHour: hour, reportDateKey: day, completed: true, route: { motoboy_name: 'Motoboy A' }, ...extra });
// 2026-12-21 é segunda-feira.
const list = [order(19, '2026-12-21'), order(20, '2026-12-21'), order(20, '2026-12-25'), order(21, '2026-12-25', { delivery_attempts: [{}] }), order(12, '2026-12-27', { route: { motoboy_name: 'Motoboy B' } }), order(20, '2026-12-25', { cancelled: true }), order(null, null)];
const heat = weekHourHeatmap(list);
assert.equal(heat.total, 5, 'cancelado e sem horário ficam fora do mapa');
assert.deepEqual(heat.rows.map(row => row.label), ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']);
assert.ok(heat.columns.length <= 7, 'o mapa cabe na tela estreita');
assert.equal(heat.rows.flatMap(row => row.cells).reduce((a, b) => a + b, 0), 5);
assert.equal(heat.peak, null, 'amostra pequena não vira conselho de pico');
const busy = weekHourHeatmap(Array.from({ length: 9 }, () => order(20, '2026-12-25')));
assert.equal(busy.peak.count, 9);
assert.equal(busy.peak.label, 'entre 20h e 21h');
assert.equal(weekHourHeatmap([]).total, 0);

const team = teamPerformance(list, [{ motoboyName: 'Motoboy A', durationMinutes: 20 }, { motoboyName: 'Motoboy A', durationMinutes: 30 }]);
assert.deepEqual(team.map(row => [row.name, row.deliveries, row.recovered, row.averageRouteMinutes]), [['Motoboy A', 5, 1, 25], ['Motoboy B', 1, 0, null]]);
console.log('ONE report analytics PASS');
