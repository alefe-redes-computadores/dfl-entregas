'use strict';
/**
 * R29.2 Entregas executable behavioral regressions (F05/F06):
 * - siteDeparted() and concludesOnSiteDeparture() reject stale Site departure when redispatch or return_to_store exists.
 * - assertRemoteDeliveryTransition() rejects completing a redispatched delivery on an unstarted route even if site_order_status says "Saiu para entrega".
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.join(__dirname, '..');
const cache = new Map();
function load(rel) {
  const full = path.isAbsolute(rel) ? rel : path.join(root, rel);
  const candidates = [full, `${full}.ts`, `${full}.tsx`, path.join(full, 'index.ts')];
  const file = candidates.find((c) => fs.existsSync(c) && fs.statSync(c).isFile());
  if (!file) throw new Error(`Cannot resolve ${rel}`);
  if (cache.has(file)) return cache.get(file);
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const mod = { exports: {} };
  cache.set(file, mod.exports);
  const req = (id) => {
    if (id.startsWith('@/')) return load(path.join(root, id.slice(2)));
    if (id.startsWith('.')) return load(path.resolve(path.dirname(file), id));
    return require(id);
  };
  new Function('exports', 'require', 'module', code)(mod.exports, req, mod);
  cache.set(file, mod.exports);
  return mod.exports;
}

const { siteDeparted } = load('lib/operation/returned-handover.ts');
const { concludesOnSiteDeparture } = load('lib/operation/site-logistics.ts');
const { assertRemoteDeliveryTransition } = load('lib/operation/remoteOperationGuards.ts');

const unstartedRoute = { id: 'route-2', status: 'aberta', started_at: null, departure_time: null, updated_at: '2026-12-31T14:10:00Z' };
const redispatchedOrder = {
  id: 'd-a456',
  source_system: 'dfl_site',
  fulfillment_mode: 'delivery',
  completed: false,
  route_id: 'route-2',
  site_order_status: 'Saiu para entrega',
  redispatch: { after_attempt_id: 'att-1', at: '2026-12-31T14:09:00Z' },
  updated_at: '2026-12-31T14:09:00Z',
};

// First attempt (no redispatch, no return): legacy shared departure still allowed.
const firstAttempt = { ...redispatchedOrder, redispatch: undefined };
assert.equal(siteDeparted(firstAttempt), true, 'first attempt may still use Site departure');
assert.equal(concludesOnSiteDeparture(firstAttempt, unstartedRoute), true, 'first attempt concludesOnSiteDeparture preserved');

// Second attempt (redispatch present): MUST NOT allow stale Site departure to bypass route start or checklist!
assert.equal(siteDeparted(redispatchedOrder), false, 'F05/F06: siteDeparted MUST be false when redispatch exists');
assert.equal(concludesOnSiteDeparture(redispatchedOrder, unstartedRoute), false, 'F05/F06: concludesOnSiteDeparture MUST be false when redispatch exists');

// Delivery with active return_to_store: MUST NOT conclude on Site departure.
const returnedOrder = { ...firstAttempt, return_to_store: { attempt_id: 'att-1', route_id: 'route-2' } };
assert.equal(concludesOnSiteDeparture(returnedOrder, unstartedRoute), false, 'F05/F06: concludesOnSiteDeparture MUST be false when return_to_store exists');

// Transaction guard MUST reject completing redispatched delivery on unstarted route even with stale site_order_status.
assert.throws(
  () =>
    assertRemoteDeliveryTransition(
      redispatchedOrder,
      redispatchedOrder,
      { ...redispatchedOrder, completed: true },
      unstartedRoute,
      true,
    ),
  /rota ainda não foi iniciada/i,
  'F05/F06: transaction guard must reject second attempt completion without started route',
);

// Started route WITHOUT checklist MUST still reject redispatched second-attempt completion!
const startedNoChecklist = { ...unstartedRoute, started_at: '2026-12-31T14:15:00Z', departure_time: '2026-12-31T14:15:00Z' };
assert.throws(
  () =>
    assertRemoteDeliveryTransition(
      redispatchedOrder,
      redispatchedOrder,
      { ...redispatchedOrder, completed: true },
      startedNoChecklist,
      true,
    ),
  /checklist/i,
  'F05/F06: transaction guard must reject second attempt completion without confirmed checklist',
);

// Started route WITH confirmed checklist allows proceeding through transaction guard.
const startedRoute = {
  ...startedNoChecklist,
  departure_ready_at: '2026-12-31T14:14:00Z',
  departure_ready_signature: 'sig-attempt-2',
};
assert.doesNotThrow(() =>
  assertRemoteDeliveryTransition(
    redispatchedOrder,
    redispatchedOrder,
    { ...redispatchedOrder, completed: true },
    startedRoute,
    true,
  ),
);

console.log('R29.2 ENTREGAS BEHAVIORAL PASS');
