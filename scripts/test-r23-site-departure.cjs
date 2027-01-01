// R23: saída marcada pelo Site não pode travar caixa, rota nem baixa (pedido #DDABFC5C).
const assert = require('node:assert'), fs = require('fs'), path = require('path'), ts = require('typescript'), Module = require('module');
const root = path.join(__dirname, '..');
const resolve = Module._resolveFilename;
Module._resolveFilename = function (req, ...rest) { return resolve.call(this, req.startsWith('@/') ? path.join(root, req.slice(2)) : req, ...rest); };
require.extensions['.ts'] = (m, file) => m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: 1, target: 9, esModuleInterop: true } }).outputText, file);

const { siteInboxState } = require('../lib/operation/siteInboxPolicy.ts');
const { concludesOnSiteDeparture } = require('../lib/operation/site-logistics.ts');
const { detailActionState } = require('../lib/operation/detail-action-state.ts');

const order = { id: 'a', source_system: 'dfl_site', fulfillment_mode: 'delivery', site_order_status: 'Saiu para Entrega', completed: false };
assert.equal(siteInboxState(order), 'pronto', 'saída do Site é estado conhecido e alocável');
assert.equal(concludesOnSiteDeparture(order, null), true, 'sem rota, conclui');
assert.equal(concludesOnSiteDeparture({ ...order, route_id: 'r' }, { status: 'aberta' }), true, 'rota ainda não iniciada, conclui');
assert.equal(concludesOnSiteDeparture({ ...order, route_id: 'r' }, { status: 'fechada' }), false, 'rota fechada continua bloqueando');
assert.equal(concludesOnSiteDeparture({ ...order, route_id: 'r' }, null), false, 'rota ausente continua bloqueando');
assert.equal(concludesOnSiteDeparture({ ...order, site_order_status: 'Pronto' }, null), false, 'sem saída informada, segue exigindo rota');
assert.equal(concludesOnSiteDeparture({ ...order, route_id: 'r', return_to_store: { attempt_id: 't', route_id: 'r' } }, { status: 'aberta' }), false, 'retorno aberto não conclui por aqui');
const base = { pickup: false, completed: false, cancelled: false, ready: false, canMarkReady: false, logistics: true, routeAvailable: false, routeStarted: false, routeClosed: false };
assert.equal(detailActionState(base), 'route_blocked');
assert.equal(detailActionState({ ...base, siteDeparture: true }), 'delivery_complete');
const { assertRemoteDeliveryTransition } = require('../lib/operation/remoteOperationGuards.ts');
const local = { id: 'a', source_system: 'dfl_site', updated_at: '2026-01-01T00:00:00Z' };
assert.throws(() => assertRemoteDeliveryTransition(local, { ...local, updated_at: '2026-01-01T00:01:00Z', site_payment_confirmed_at: '2026-01-01T00:01:00Z' }, { completed: true }, null, false), /confirmou o Pix/);
assert.match(fs.readFileSync(path.join(root, 'app/entregas/details/page.tsx'), 'utf8'), /description: readableError\(error, operationalErrorExplanation\(error\)\)/, 'a ficha mostra o motivo da baixa recusada');
const { reportOrderStatus } = require('../lib/reports/report-order-status.ts');
assert.equal(reportOrderStatus({ completed: false, operational_dismissed_at: '2026-01-01' }), 'Encerrado', 'dispensado não é pendente (24 x 25)');
assert.equal(reportOrderStatus({ completed: true, operational_dismissed_at: '2026-01-01' }), 'Concluído');
const { buildSiteSummary, summaryRange } = require('../lib/reports/siteSummary.ts');
assert.equal(summaryRange({ from: '2026-12-30', to: '2026-12-29' }), null);
const route = { id: 'r1', motoboy_id: 'm1', motoboy_name: 'Ana', status: 'fechada', departure_time: '2026-12-30T21:00:00Z', created_at: '2026-12-30T21:00:00Z' };
const done = { id: 'd1', route_id: 'r1', completed: true, fulfillment_mode: 'delivery', value: 30, created_at: '2026-12-30T21:00:00Z', customer_id: 'c', customer_name: 'Sigiloso', address_string: 'Rua X' };
const open = buildSiteSummary({ from: '2026-12-30', to: '2026-12-30', deliveries: [done], routes: [route], customers: [], motoboys: [{ id: 'm1', name: 'Ana' }], expenses: [] });
assert.equal(open.totals.deliveries, 1);
assert.equal(open.drivers[0].settled, false);
assert.equal(open.drivers[0].payCents, null, 'sem acerto, remuneração é desconhecida e não zero');
assert.equal(open.totals.driverPayCents, null);
assert.equal(open.totals.feesCents, null, 'taxa não informada não vira zero');
assert.ok(!JSON.stringify(open).includes('Sigiloso') && !JSON.stringify(open).includes('Rua X'), 'sem dados de cliente');
const paid = buildSiteSummary({ from: '2026-12-30', to: '2026-12-30', routes: [route], customers: [], motoboys: [{ id: 'm1', name: 'Ana' }],
  deliveries: [{ ...done, is_paid: true, payment_method: 'pix', charged_delivery_fee: 5 }],
  expenses: [{ id: 'e', source_kind: 'motoboy_settlement', motoboy_id: 'm1', operational_date: '2026-12-30', occurred_at: '2026-12-30T23:00:00Z', created_at: '2026-12-30T23:00:00Z', type: 'motoboy', description: 'Acerto', amount: 40,
    settlement_gross_amount: 40, settlement_net_payable: 40, settlement_cash_change: 0, settlement_adjustments: [], settlement_driver_rule: { payment_rule: { type: 'fixed', fixed_amount: 40 } } }] });
assert.deepEqual(paid.totals.collectedCents, { pix: 3000, dinheiro: 0, cartao: 0 });
assert.equal(paid.drivers[0].dailyCents, 4000);
assert.equal(paid.totals.driverPayCents, 4000);
assert.equal(paid.totals.pendingSettlementCents, 0);
assert.equal(paid.complete, true);
assert.equal(paid.totals.variableCents,0);
assert.equal(paid.totals.additionsCents,0);
assert.equal(paid.totals.netSettlementCents,4000);
assert.deepEqual(summaryRange({ all: true, to: '2026-12-30' }), { from: '2000-01-01', to: '2026-12-30', all: true });
assert.equal(summaryRange({ all: true }), null);
const all = buildSiteSummary({ ...summaryRange({ all: true, to: '2026-12-30' }), routes: [route], customers: [], motoboys: [], expenses: [],
  deliveries: [done, { ...done, id: 'old', created_at: '2025-01-10T21:00:00Z' }] });
assert.equal(all.from, '2025-01-10');
assert.equal(all.totals.deliveries, 2, 'Tudo não recorta o histórico');
assert.equal(all.totals.driverPayCents,null,'sem identificação de motoboy não presume zero');
assert.equal(open.totals.netSettlementCents,null);
console.log('R23 saída do Site: caixa, rota e baixa PASS');
