'use strict';
// OM01–OM04/E10: texto real ao motoboy — hierarquia, links identificados e cobrança pela autoridade financeira.
const assert = require('node:assert/strict');
const M = require('./helpers/driver-message.cjs');
const ifood = { origin: 'ifood', order_id: '', ifood_id: '64639629', customer_name: 'Matheus M.', address_string: 'Rua José Afonso Ribeiro, 122 - Guanabara', payment_method: 'dinheiro', value: 30, customer_charge: 2 };
const labelled = text => text.split('\n').forEach((line, i, all) => {
  if (!/^https?:\/\//.test(line)) return;
  assert.match(all[i - 1] || '', /Abrir localização|Localização a conferir|Busca pelo endereço|Confirmar entrega iFood|Abrir portal|Abrir roteiro|Abrir trecho/, 'link sem finalidade: ' + text);
});

const text = M.single(ifood, 'motoboy');
assert.match(text, /^📦 \*ENTREGA 01 · iFood\*/);
assert.ok(text.includes('Cobrar R$ 2,00 em dinheiro'), text);
assert.ok(!text.includes('30,00'), 'total com cupom nunca vira cobrança');
assert.ok(text.includes('Solicitar código de 4 dígitos ao cliente.'));
assert.match(text, /✅ \*Confirmar entrega iFood\*\nhttps:\/\/confirmacao-entrega-propria\.ifood\.com\.br\//);
assert.doesNotMatch(text, /https?:\/\/\S+\n+https?:\/\//, 'dois links seguidos sem identificação');
labelled(text);
assert.ok(!M.single(ifood, 'store').includes('confirmacao-entrega-propria'), 'loja confirma: motoboy não recebe o portal');

for (const [extra, expected] of [
  [{ origin: 'ifood', payment_method: null, payment_state: 'platform_managed', receipt_authority: 'platform' }, /não cobrar/],
  [{ is_paid: true, payment_state: 'paid' }, /não cobrar/],
  [{ deferred_payment: { agreed_at: '2026-12-27T12:00:00Z' }, payment_state: 'pending' }, /Receber depois · não cobrar/],
]) {
  const paid = M.single(extra);
  assert.match(paid, expected, paid);
  assert.doesNotMatch(paid, /Cobrar R\$/, paid);
  labelled(paid);
}

const retry = { redispatch: { after_attempt_id: 'x1' }, redelivery_request: { status: 'confirmed', fee_state: 'accepted', attempt_id: 'x1', fee_cents: 500 } };
const again = M.single({ is_paid: true, payment_state: 'paid', ...retry });
assert.match(again, /🔁 \*2ª tentativa\*/, again);
assert.match(again, /Cobrar taxa de nova entrega R\$ 5,00/, again);
assert.doesNotMatch(again, /Cobrar R\$ 40/, again);
assert.ok(M.single({ keeta: 1, origin: 'keeta' }).includes('· Keeta*'), 'a plataforma aparece com o próprio nome');

const grouped = M.group({ payment_method: 'dinheiro' }, { payment_method: 'dinheiro', deferred_payment: { agreed_at: '2026-12-27T12:00:00Z' }, payment_state: 'pending' });
assert.ok(grouped.includes('Receber depois · não cobrar'), grouped);
assert.match(grouped, /cobrar R\$ 40,00 dos pendentes|Cobrar na parada: R\$ 40,00/i, grouped);
labelled(grouped);
console.log('R15 OM · mensagem ao motoboy: PASS');
