import assert from 'node:assert/strict';
import { calculateChange } from '../../lib/route-change-calculator';
// Mock O4: troco inicial 5, pedido 50, recebido 100 → troco 50, falta 45, saldo após 55.
const m = calculateChange({ initialCash: 5, orderAmount: 50, receivedCash: 100 });
assert.equal(m.changeDue, 50); assert.equal(m.shortage, 45); assert.equal(m.cashAfter, 55); assert.equal(m.changeGiven, 50);
// Sem falta quando o caixa inicial cobre o troco.
const ok = calculateChange({ initialCash: 60, orderAmount: 50, receivedCash: 100 });
assert.equal(ok.shortage, 0); assert.equal(ok.cashAfter, 110);
// Recebido menor que o pedido: sem troco, sem falta.
const under = calculateChange({ initialCash: 5, orderAmount: 50, receivedCash: 20 });
assert.equal(under.changeDue, 0); assert.equal(under.shortage, 0);
// Centavos exatos (sem erro de ponto flutuante).
const cent = calculateChange({ initialCash: 0.1, orderAmount: 0.2, receivedCash: 0.7 });
assert.equal(cent.changeDue, 0.5); assert.equal(cent.shortage, 0.4);
console.log('route-change-calculator OK');
