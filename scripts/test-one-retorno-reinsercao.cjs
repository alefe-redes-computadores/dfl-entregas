// Homologação 29/12: reinserir um retorno em rota era recusado num aparelho só, porque o
// servidor devolve os mesmos campos em outra ordem.
const assert = require('node:assert/strict');
const load = require('./helpers/load-ts.cjs');
const { assertRemoteDeliveryTransition, assertRouteClosureStable, sameData } = load('lib/operation/remoteOperationGuards.ts');
const returned = { route_id: 'r1', attempt_id: 'a1', at: '2027-01-02T20:00:00Z', reason: 'ausente' };
const sorted = value => Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]));
const local = { id: 'p', route_id: '', completed: false, updated_at: 'u1', return_to_store: returned };
const remote = { ...local, return_to_store: sorted(returned) };
const route = { id: 'r2', status: 'aberta' };
assert.doesNotThrow(() => assertRemoteDeliveryTransition(local, remote, { return_to_store: null, route_id: 'r2' }, route, true));
assert.throws(() => assertRemoteDeliveryTransition(local, { ...remote, return_to_store: { ...remote.return_to_store, attempt_id: 'a2' } }, { return_to_store: null, route_id: 'r2' }, route, true), /retorno salvo está diferente/);
assert.throws(() => assertRemoteDeliveryTransition(local, { ...remote, return_to_store: null }, { return_to_store: null }, route, true), /retorno salvo está diferente/);
// Fechamento de rota: mesma regra, com mudança real ainda bloqueada.
const open = { id: 'r1', status: 'aberta' }, inRoute = { ...local, route_id: 'r1' };
assert.doesNotThrow(() => assertRouteClosureStable('r1', open, [inRoute], [open], [{ ...inRoute, return_to_store: sorted(returned) }]));
assert.throws(() => assertRouteClosureStable('r1', open, [inRoute], [open], [{ ...inRoute, return_to_store: { ...returned, reason: 'outro' } }]), /mudou durante o fechamento/);
assert.equal(sameData({ a: 1, b: undefined, c: [{ y: 2, x: 1 }] }, { c: [{ x: 1, y: 2 }], a: 1 }), true);
assert.equal(sameData([1, 2], [2, 1]), false);
assert.equal(sameData(null, undefined), true);
console.log('OK: retorno volta para a rota num aparelho só; mudança real continua bloqueada');
