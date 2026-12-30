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

console.log('R26 ENTREGAS INTEGRITY PASS: E01 safe localeCompare sort, E02 unknown stock value != R$ 0, B01/B03 monotonic route ready revision.');
