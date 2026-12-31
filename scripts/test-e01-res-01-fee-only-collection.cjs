/**
 * E01-RES-01 — Coleta exclusivamente de serviço (Rota 0, Produtos (0), R$ 7,00):
 * - Não pode exibir "Total nominal da compra" nem alerta amarelo "falta lançar no estoque".
 * - Não pode gerar pendência em diagnoseStockEntries / pendingStockEntries.
 * - Compras com produtos, já integradas e estornadas preservam comportamento correto.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const root = process.cwd();
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (req, parent, isMain, opts) {
  if (req.startsWith('@/')) {
    const base = path.join(root, req.slice(2));
    for (const ext of ['', '.ts', '.tsx', '/index.ts', '/index.tsx']) {
      if (fs.existsSync(base + ext)) return origResolve.call(this, base + ext, parent, isMain, opts);
    }
  }
  return origResolve.call(this, req, parent, isMain, opts);
};
require.extensions['.ts'] = (mod, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    fileName: filename,
  });
  mod._compile(outputText, filename);
};

const { pickupRouteProjection } = require('@/lib/operation/stock-freight');
const { diagnoseStockEntries, pendingStockEntries } = require('@/lib/operation/stock-pending-entries');

const feeOnlySupply = {
  id: 'sup-sao-jorge-r0',
  supplier_id: 'forn-sao-jorge',
  supplier: 'São Jorge',
  status: 'recebido',
  occurred_at: '2026-12-27T12:00:00.000Z',
  created_at: '2026-12-27T11:00:00.000Z',
  received_at: '2026-12-27T12:00:00.000Z',
  freight_kind: 'motoboy',
  freight_motoboy_id: 'drv-bruno',
  freight_motoboy_name: 'Bruno',
  freight_posted_at: '2026-12-27T12:00:00.000Z',
  items: [],
  products_amount: 0,
  transport_amount: 7,
  other_costs: 0,
  total_amount: 7,
};

// 1. Projeção de coleta exclusivamente de serviço
const proj = pickupRouteProjection(feeOnlySupply);
assert.ok(proj, 'deve projetar Rota 0');
assert.equal(proj.feeOnly, true, 'coleta sem produtos e products_amount 0 deve ser feeOnly');
assert.equal(proj.hasItems, false, 'hasItems deve ser false');
assert.equal(proj.received, true, 'received deve ser true');
assert.equal(proj.amount, 7, 'valor da coleta preservado em R$ 7,00');

// 2. Nenhuma pendência de estoque gerada a partir de coleta de serviço (mesmo com valor R$ 7,00)
assert.deepEqual(diagnoseStockEntries([feeOnlySupply], []), [], 'feeOnly nunca entra em diagnoseStockEntries');
assert.equal(pendingStockEntries([feeOnlySupply]).size, 0, 'feeOnly nunca entra em pendingStockEntries');

// 3. Compra com produtos aguardando lançamento continua sinalizada normalmente
const pendingPurchase = {
  ...feeOnlySupply,
  id: 'sup-with-items',
  items: [{ id: 'it-1', name: 'Pão', stock_product_id: 'prod-pao', quantity: 10, unit: 'un', unit_price: 2, total_price: 20 }],
  products_amount: 20,
  total_amount: 27,
};
assert.equal(pickupRouteProjection(pendingPurchase).feeOnly, false);
assert.equal(diagnoseStockEntries([pendingPurchase], []).length, 1);

// 4. Compra já integrada com movimento correspondente e compra estornada
const integratedPurchase = { ...pendingPurchase, id: 'sup-int', stock_integrated_at: '2026-12-27T13:00:00.000Z' };
assert.deepEqual(diagnoseStockEntries([integratedPurchase], [{ id: 'supply-sup-int-it-1' }]), []);
const reversedPurchase = { ...integratedPurchase, id: 'sup-rev', stock_reversed_at: '2026-12-27T14:00:00.000Z' };
assert.deepEqual(diagnoseStockEntries([reversedPurchase], []), []);

// 5. Contrato da tela: separa rótulo de serviço, evita alerta amarelo e texto contraditório em feeOnly
const pageSrc = fs.readFileSync(path.join(root, 'app/abastecimentos/detalhes/page.tsx'), 'utf8');
assert.match(pageSrc, /collection\?\.feeOnly\?'Valor do serviço de coleta'/, 'rótulo deve diferenciar serviço de coleta de compra');
assert.match(pageSrc, /collection\?\.feeOnly\?\(collection\.received\?'Coleta recebida · sem entrada de estoque'/, 'status não deve exibir falta lançar no estoque para feeOnly');
assert.match(pageSrc, /\(collection\?\.feeOnly&&collection\.received\)\?'text-emerald-300':'text-amber-300'/, 'coleta recebida sem produtos não usa cor de alerta');

console.log('PASS: test-e01-res-01-fee-only-collection');
