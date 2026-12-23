#!/usr/bin/env node
'use strict';
// Ordem v2, bloco A: a mesma pergunta sobre rotas abertas usa a mesma conta e declara o recorte.
const assert = require('node:assert/strict'), fs = require('node:fs');
const read = file => fs.readFileSync(file, 'utf8');
for (const file of ['components/home/OperationReadiness.tsx', 'app/mais/inteligencia/page.tsx'])
  assert.ok(read(file).includes('openRouteSummary('), file + ' usa a conta única');
assert.ok(read('app/page.tsx').includes("'Rotas finalizadas'} neste dia"), 'Início declara o recorte');
assert.ok(read('app/loja/page.tsx').includes('{dashboardData.selectedDateRoutes.length} neste dia'), 'Loja declara o recorte');
assert.ok(read('lib/operation/open-routes.ts').includes('de outros dias'), 'o que ficou de outros dias é declarado');
console.log('ORDEM V2 rotas abertas: conta única e recorte declarado OK');
