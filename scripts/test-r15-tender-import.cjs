'use strict';
// E09: valor junto da forma de pagamento é a cobrança do cliente; total e cupom separados.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), Module = require('node:module');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) { return resolve.call(this, request.startsWith('@/') ? path.join(root, request.slice(2)) : request, ...rest); };
require.extensions['.ts'] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: 1, target: 7, esModuleInterop: true } }).outputText, file);
const { parseUniversalOrders } = require(path.join(root, 'lib/operation/marketplace-text-parser.ts'));
const one = text => { const list = parseUniversalOrders(text); assert.equal(list.length, 1, text); return list[0].parsed; };
const ifood = body => one('Pedido iFood #6463\nMatheus M.\nRua José Afonso Ribeiro, 122\nGuanabara\n' + body);
const money = o => [o.customerCharge, o.value, o.subsidy, o.paymentMethod];

for (const body of [
  '2,00 (Dinheiro)\nCupom iFood: R$ 28,00\nTotal do pedido: R$ 30,00',
  'Cupom iFood: R$ 28,00\n2,00 (Dinheiro)\nTotal: R$ 30,00',
  'R$ 2,00 (Dinheiro)\nCupom iFood R$ 28,00\nTotal R$ 30,00',
  'Pagamento: 2,00 (Dinheiro)\nCupom: 28,00',
  '2,00 em dinheiro\nCupom iFood: R$ 28,00',
  'Dinheiro: 2,00\nCupom iFood: R$ 28,00\nTotal: R$ 30,00',
]) assert.deepEqual(money(ifood(body)), ['2,00', '30,00', '28,00', 'dinheiro'], body);
assert.equal(ifood('2,00 (dinheiro) troco para 10,00\nCupom iFood: R$ 28,00').changeFor, '10,00');

const keeta = one('Keeta\nPedido #123456\nCliente: Ana\nRua A, 10\n2,00 (Dinheiro)\nCupom: R$ 8,00\nTotal: R$ 10,00');
assert.deepEqual(money(keeta), ['2,00', '10,00', '8,00', 'dinheiro']);
const food = one('99Food\nPedido #987654\nCliente: Bia\nRua B, 5\nDinheiro: 18,50');
assert.deepEqual(money(food), ['18,50', '18,50', '', 'dinheiro']);

// Ambíguo não vira palpite.
assert.equal(ifood('2 (Dinheiro)\nCupom iFood: R$ 28,00').customerCharge, '', 'inteiro sem R$ não é dinheiro');
const split = ifood('10,00 (Dinheiro)\n20,00 (Cartão)\nTotal: R$ 30,00');
assert.equal(split.financialReview, true);
assert.equal(split.customerCharge, '', 'duas formas: a pessoa decide');
assert.equal(ifood('Dinheiro: 50,00\nTotal: R$ 30,00').customerCharge, '30,00', 'cédula entregue não vira cobrança');
console.log('R15 E09 · valor junto da forma: PASS');
