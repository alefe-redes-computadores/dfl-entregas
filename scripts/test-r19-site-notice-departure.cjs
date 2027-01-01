#!/usr/bin/env node
/* R19 — o Site marca o andamento do pedido ("Pronto") com a conferência aberta: a saída não pode ser
 * recusada. Valor, pagamento, itens, endereço, rota, cancelamento e encerramento continuam recusando. */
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
const readiness = require(path.join(root, 'lib/operation/route-departure-readiness.ts'));
const guards = require(path.join(root, 'lib/operation/remoteOperationGuards.ts'));

const route = { id: 'r1', name: 'Rota', status: 'aberta', motoboy_id: 'm1', updated_at: '2026-12-29T23:00:00.000Z' };
const local = { id: 'site-order-v1__a', route_id: 'r1', source_system: 'dfl_site', site_order_status: 'Em Produção', completed: false, value: 29, payment_method: 'dinheiro', address_string: 'Rua A, 1', order_index: 0, updated_at: '2026-12-29T23:00:00.000Z', site_order_timeline: [{ status: 'Em Produção' }] };
const notice = { ...local, site_order_status: 'Pronto', site_order_timeline: [{ status: 'Em Produção' }, { status: 'Pronto' }], site_order_last_event_id: 'e2', site_order_status_updated_at: '2026-12-29T23:05:00.000Z', updated_at: '2026-12-29T23:05:00.000Z' };
const signature = readiness.routeDepartureSignature(route, [local]);
const reconcile = remote => readiness.reconcileDepartureSignature(route, [local], [remote], signature, guards.isDeliveryRevisionOnlyAdvance);

assert.equal(reconcile(notice), readiness.routeDepartureSignature(route, [notice]), 'andamento do Site não impede a saída e grava a assinatura do servidor');
for (const [name, change] of [
  ['valor', { value: 35 }], ['pagamento', { payment_method: 'pix' }], ['endereço', { address_string: 'Rua B, 2' }],
  ['observação', { observation: 'sem cebola' }], ['rota', { route_id: 'r2' }], ['cancelamento', { site_order_status: 'Cancelado' }],
  ['encerramento no Site', { site_order_status: 'Finalizado' }], ['baixa', { completed: true }],
]) assert.equal(reconcile({ ...notice, ...change }), null, `${name} continua exigindo conferência`);
assert.equal(reconcile({ ...notice, updated_at: '2026-12-29T22:00:00.000Z' }), null, 'revisão mais antiga não é aceita');

assert.equal(guards.observedWithSiteNotices(local, notice).site_order_status, 'Pronto', 'reinserir e mover usam o que o servidor tem');
assert.equal(guards.observedWithSiteNotices(local, { ...notice, value: 35 }), local);
assert.deepEqual(Object.keys(guards.siteNoticeFields(notice)).sort(), ['site_order_last_event_id', 'site_order_status', 'site_order_status_updated_at', 'site_order_timeline']);

const store = fs.readFileSync(path.join(root, 'store/useAppStore.ts'), 'utf8');
assert.equal(store.split('revisionAfterSiteNotices(').length - 1, 3, 'reinserir, mover parada e encaixar pela Caixa usam a mesma regra');
const edit = { route_id: 'r2' };
assert.doesNotThrow(() => guards.assertRemoteDeliveryTransition(local, notice, edit, { ...route, id: 'r2' }, true), 'mover após aviso do Site');
assert.throws(() => guards.assertRemoteDeliveryTransition(local, { ...notice, value: 35 }, edit, { ...route, id: 'r2' }, true), /outro aparelho/);
assert.equal(guards.revisionAfterSiteNotices(local, notice, local.updated_at), notice.updated_at);
assert.equal(guards.revisionAfterSiteNotices(local, { ...notice, value: 35 }, local.updated_at), local.updated_at);
console.log('R19 andamento do Site na saída e na reinserção: OK');
