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

// Relatório executivo: fatos do período, desconhecido declarado, nada de zero inventado.
const analytics = load('lib/reports/analytics.ts', { './report-order-status': { reportOrderStatus: () => 'Concluído' } });
const { buildExecutiveReport, executiveReportLines } = load('lib/reports/executive.ts', {
  './percentage-allocation': load('lib/reports/percentage-allocation.ts', {}),
  './analytics': analytics, './report-order-status': { reportOrderStatus: () => 'Concluído' },
  '@/lib/delivery-finance': { deliveryEconomicValue: item => item.value, isPlatformManagedPayment: item => item.receipt_authority === 'platform' },
});
const model = { deliveries: [{ value: 50, is_paid: true, customer_id: 'a', completed: true }, { value: 30, receipt_authority: 'platform', customer_id: 'a', completed: true }, { value: 20, customer_id: 'b', delivery_attempts: [{}] }],
  routeTimings: [], quality: [], logisticsProviders: [{ label: 'DFL Entregas', count: 3 }],
  metrics: { totalRevenue: 100, revenueVariation: null, newCustomerCount: 1, ignoredDateCount: 0, deliveryFees: { orders: 3, known: 0, total: 0 } } };
const report = buildExecutiveReport({ model, periodLabel: 'Hoje', money: value => `R$ ${value}` });
const row = (title, label) => report.sections.find(s => s.title === title).rows.find(r => r.label === label).value;
assert.equal(row('Taxas de entrega', 'Total informado'), 'Não informado', 'taxa desconhecida não vira zero');
assert.equal(row('Recebimentos', 'Pago à plataforma'), 'R$ 30 · 1');
assert.equal(row('Recebimentos', 'Falta receber'), 'R$ 20 · 1');
assert.equal(row('Clientes', 'Pediram mais de uma vez no período'), '1 · 50%');
assert.ok(report.limitations.some(t => t.includes('repassado à loja')));
assert.ok(report.findings.some(f => f.action === 'Resolva em Retornos à loja.'));
assert.ok(executiveReportLines(report, '26/12').some(line => line.heading && line.text === 'Recebimentos'));
assert.equal(buildExecutiveReport({ model: { ...model, deliveries: [] }, periodLabel: 'Hoje', money: String }).headline, 'Nenhum pedido neste período.');
console.log('ONE executive report PASS');
