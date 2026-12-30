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
console.log('R23 saída do Site: caixa, rota e baixa PASS');
