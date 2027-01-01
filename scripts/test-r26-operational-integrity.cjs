'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const load = require('./helpers/load-ts.cjs');

// 1. E01: non-string fields must never crash localeCompare during sort in search, attention, or answers.
const { searchAssistantSnapshotPremium } = load('lib/operation/assistant-search-premium.ts');
const { ligeiroAttention } = load('lib/operation/ligeiro-attention.ts');
const { ligeiroAnswer } = load('lib/operation/ligeiro-answers.ts');

const malformedSnapshot = {
  deliveries: [
    { id: 'site-1-DDABFC5C', order_id: 'site_1_DDABFC5C', source_system: 'dfl_site', external_order_id: 'site_1_DDABFC5C', customer_name: 12345, created_at: { seconds: 1700000000 }, completed: false, value: 20.99 },
    { id: 'site-2-DDABFC5C', order_id: 'site_2_DDABFC5C', source_system: 'dfl_site', external_order_id: 'site_2_DDABFC5C', customer_name: { bad: true }, created_at: 1700000100, completed: false, value: 37.97 },
  ],
  customers: [{ id: 'c1', name: 999 }],
  routes: [{ id: 'r1', name: null, motoboy_name: 42, status: 'aberta' }],
  products: [
    { id: 'p1', name: 111, active: true, current_quantity: 0, minimum_quantity: 5, unit: 'un' },
    { id: 'p2', name: { x: 1 }, active: true, current_quantity: 0, minimum_quantity: 5, unit: 'un' },
  ],
  motoboys: [{ id: 'm1', name: false, active: true }],
  supplies: [
    { id: 's1', status: 'recebido', occurred_at: 123456, supplier: 'Forn A', items: [{ name: 'Queijo', unit: 'kg', unit_price: 40 }] },
    { id: 's2', status: 'conferido', occurred_at: null, supplier: 'Forn A', items: [{ name: 'Queijo', unit: 'kg', unit_price: 45 }] },
  ],
  movements: [],
  dateKey: '2026-12-30',
};

assert.doesNotThrow(() => searchAssistantSnapshotPremium('DDABFC5C', malformedSnapshot), 'search sort must survive non-string values');
assert.doesNotThrow(() => ligeiroAttention(malformedSnapshot), 'attention sort must survive non-string created_at/name');
assert.doesNotThrow(() => ligeiroAnswer('preco fornecedor', malformedSnapshot), 'answers sort must survive non-string occurred_at');

// 2. E02: estoque/detalhes must never display R$ 0,00 when average_cost is missing or <= 0.
const stockDetails = fs.readFileSync(path.join(__dirname, '..', 'app/estoque/detalhes/page.tsx'), 'utf8');
assert.equal((stockDetails.match(/\(product\.average_cost\|\|0\)>0\?stockProductValue\(product\)\.toLocaleString\('pt-BR',\{style:'currency',currency:'BRL'\}\):'Não informado'/g) || []).length, 2,
  'both stock value displays must distinguish unknown cost from R$ 0,00');

// 3. B01/B03: setRouteDepartureReady must use monotonic nextEntityRevision instead of raw clock timestamp.
const store = fs.readFileSync(path.join(__dirname, '..', 'store/useAppStore.ts'), 'utf8');
const fnStart = store.indexOf('setRouteDepartureReady: async');
const fnEnd = store.indexOf('startRoute: async', fnStart);
const fnBody = store.slice(fnStart, fnEnd);
assert.match(fnBody, /const revision = nextEntityRevision\(remote\.updated_at \?\? null\);/, 'setRouteDepartureReady must use nextEntityRevision');
assert.match(fnBody, /updated_at: revision,/, 'setRouteDepartureReady must persist monotonic revision');
assert.doesNotMatch(fnBody, /Date\.parse\(remote\.updated_at \|\| ''\) >= Date\.parse\(now\)/, 'must not reject valid revision-only advance due to clock skew');

// 4. R26 CAS undefined-key parity & checklist draft preservation.
const { isRevisionOnlyAdvance } = load('lib/operation/remoteOperationGuards.ts');
const localWithUndefined = { id: 'd1', updated_at: '2026-12-30T19:00:00.000Z', value: 40.99, drinks: undefined, nested: { a: 1, b: undefined } };
const remoteOmitted = { id: 'd1', updated_at: '2026-12-30T19:00:01.000Z', value: 40.99, nested: { a: 1 } };
assert.equal(isRevisionOnlyAdvance(localWithUndefined, remoteOmitted), true, 'undefined key omitted by Firestore must not cause false CAS conflict');
assert.equal(isRevisionOnlyAdvance(localWithUndefined, { ...remoteOmitted, drinks: null }), false, 'null vs undefined must remain distinguishable');
assert.equal(isRevisionOnlyAdvance(localWithUndefined, { ...remoteOmitted, value: 41.00 }), false, 'material value change must remain rejected');
assert.equal(isRevisionOnlyAdvance(localWithUndefined, { ...remoteOmitted, updated_at: '2026-12-30T18:59:59.000Z' }), false, 'older server revision must remain rejected');

const draft = load('lib/operation/departure-local-draft.ts');
const route = { id:'r1',status:'aberta' };
const key = draft.departureLocalDraftKey('hml:test','operator',route);
const storage = new Map();
const browser = { getItem:k=>storage.get(k)??null, setItem:(k,v)=>storage.set(k,v), removeItem:k=>storage.delete(k) };
const receipts = { instructions:'one-task-v2-1234567890abcdef' };
draft.writeDepartureLocalDraft(browser,key,receipts);
assert.deepEqual(draft.readDepartureLocalDraft(browser,key),receipts,'contextual fingerprint stays device-only');
assert.equal(draft.readDepartureLocalDraft(browser,draft.departureLocalDraftKey('hml:test','other',route)),null);
(async()=>{
  assert.equal(await draft.submitDepartureDraft(async()=>false,()=>draft.writeDepartureLocalDraft(browser,key,null)),false);
  assert.deepEqual(draft.readDepartureLocalDraft(browser,key),receipts,'failed callback persists progress');
  assert.equal(await draft.submitDepartureDraft(async()=>true,()=>draft.writeDepartureLocalDraft(browser,key,null)),true);
  assert.equal(draft.readDepartureLocalDraft(browser,key),null);
})().catch(e=>{console.error(e);process.exitCode=1;});

// 5. R29-C01 kitchen removal labels & R29-L01 payment received label clarity.
const { distributionLabels } = load('lib/operation/order-composition.ts');
const evenLabels = distributionLabels({ version: 1, sandwichesPerCombo: 2, units: [
  { unit: 1, name: 'Uai', added: [], removed: ['presunto', 'Sem mussarela'] },
  { unit: 2, name: 'Uai', added: [], removed: ['presunto', 'Sem mussarela'] },
], unassigned: [] });
assert.deepEqual(evenLabels, ['Em cada lanche: Sem presunto', 'Em cada lanche: Sem mussarela'], 'R29-C01: even distribution must prefix Sem without duplication');
const splitLabels = distributionLabels({ version: 1, sandwichesPerCombo: 2, units: [
  { unit: 1, name: 'Uai', added: [], removed: ['presunto'] },
  { unit: 2, name: 'Trem', added: [], removed: ['Sem mussarela'] },
], unassigned: [] });
assert.deepEqual(splitLabels, ['Lanche 1 · Uai: Sem presunto', 'Lanche 2 · Trem: Sem mussarela'], 'R29-C01: individual units must prefix Sem without duplication');
const entregasList = fs.readFileSync(path.join(__dirname, '..', 'app/entregas/page.tsx'), 'utf8');
assert.match(entregasList, /paymentState === 'paid' \? 'Pagamento recebido' : 'Pagamento a receber'/, 'R29-L01: paid/unpaid status labels must be explicit');

console.log('R26/R29 ENTREGAS INTEGRITY PASS: E01, E02, B01/B03, CAS undefined-key, checklist draft, R29-C01 Sem prefix, R29-L01 Pagamento recebido.');
