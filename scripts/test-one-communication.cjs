// Comunicação: o líquido do acerto é explicado item a item e nada vazio ou bancário é afirmado.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const load = (file, deps = {}) => {
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('module', 'exports', 'require', code)(module, module.exports, name => deps[name] ?? {});
  return module.exports;
};
const policy = load('lib/operation/driver-message-policy.ts');
const composer = load('lib/operation/settlement-message.ts', { '@/lib/operation/driver-message-policy': policy });
const recorded = load('lib/operation/recorded-settlement.ts', { '@/lib/operation/settlement-message': composer });

const receipt = {
  id: 'r', motoboy_name: 'Entregador Sintético', amount: 121, settlement_gross_amount: 121, settlement_net_payable: 175.84,
  settlement_route_count: 4, settlement_delivery_count: 17, settlement_included_collection_ids: ['c'],
  settlement_adjustments: [
    { id: 'c', description: 'Coleta Rota 0', amount: 0, direction: 'addition' },
    { id: '1', description: 'Pão de hambúrguer', amount: 22.84, direction: 'addition' },
    { id: '2', description: 'Sexta-feira', amount: 96, direction: 'addition' },
    { id: '3', description: 'Dinheiro', amount: 64, direction: 'deduction' },
  ],
  settlement_cash_in_hand: 164, settlement_cash_change: 46.6, settlement_cash_handed_over_amount: 164, settlement_cash_retained: 0,
  settlement_prior_store_credit: 0, settlement_carry_forward: false, settlement_balance_disposition: 'settled',
};
const text = recorded.recordedSettlementText(receipt, 'Outro', '2026-12-26').replace(/ /g, ' ');
for (const line of ['4 rotas · 17 paradas · 1 coleta', 'Diária: R$ 121,00', 'Pão de hambúrguer: + R$ 22,84', 'Sexta-feira: + R$ 96,00', 'Dinheiro: − R$ 64,00',
  '*Valor líquido: R$ 175,84*', 'Quitação registrada pela loja', 'Recebido dos clientes: R$ 164,00', 'Troco registrado: R$ 46,60', 'Devolvido à loja: R$ 164,00'])
  assert.ok(text.includes(line), 'falta: ' + line);
assert.doesNotMatch(text, /R\$ 0,00|Saldo anterior|bruto|Condição original|Coleta Rota 0|transfer|comprovante/i);
assert.ok(text.split('\n').length <= 22, 'mensagem curta');

// Pendência, saldo transportado e registro antigo dizem a verdade sem inventar.
const open = recorded.recordedSettlementText({ ...receipt, settlement_balance_disposition: undefined, settlement_direction: 'store_credit', settlement_cash_balance: 12 }, 'x', '2026-12-26').replace(/ /g, ' ');
assert.match(open, /Falta devolver à loja: R\$ 12,00/); assert.doesNotMatch(open, /Quitação/);
const carried = recorded.recordedSettlementText({ ...receipt, settlement_carry_forward: true, settlement_direction: 'motoboy_credit', settlement_motoboy_credit: 9, settlement_balance_disposition: undefined }, 'x', '2026-12-26').replace(/ /g, ' ');
assert.match(carried, /próximo acerto: R\$ 9,00 a seu favor/); assert.doesNotMatch(carried, /Quitação/);
const legacy = recorded.recordedSettlementText({ id: 'l', amount: 80 }, 'Antigo', '2026-01-02').replace(/ /g, ' ');
assert.match(legacy, /Valor registrado: R\$ 80,00/); assert.doesNotMatch(legacy, /Valor líquido|Composição do acerto|Quitação/); assert.match(legacy, /não foram detalhados/);
console.log('comunicação do acerto: OK');
assert.equal(composer.settlementCountsLine({ routes: 2, stops: 5, orders: 7 }), '2 rotas · 5 paradas · 7 pedidos');
assert.equal(composer.settlementCountsLine({ routes: 1, stops: 3, orders: 3 }), '1 rota · 3 paradas');

// Sem promessa de prazo no aviso de saída, e resumo de dinheiro sem linhas zeradas.
assert.doesNotMatch(fs.readFileSync('lib/whatsapp.ts', 'utf8'), /logo chega/);
assert.match(fs.readFileSync('lib/route-change-plan.ts', 'utf8'), /plan\.flow\.initialCash>0\?/);
console.log('avisos ao cliente e dinheiro da rota: OK');

const needs = load('lib/stock-purchase-export.ts').formatStockPurchaseNeedList;
const list = needs([{ state: 'need', name: 'Fanta', remaining: 24, missing: 24, pending: 0, unit: 'un' }, { state: 'need', name: 'Pão', remaining: 2, missing: 5, pending: 3, unit: 'kg' }]);
assert.match(list, /• Fanta: \*24 un\*\n/);
assert.match(list, /• Pão: \*2 kg\* \(faltam 5; 3 já em pedido\)/);
console.log('lista de faltas: OK');
