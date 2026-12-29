const assert = require('node:assert/strict');
const fs = require('node:fs');
const load = require('./helpers/load-ts.cjs');
const { parseCustomerSignal, applyCustomerSignal } = load('lib/integration/customerSignalPolicy.ts');
const now = Date.parse('2027-01-02T20:00:00Z');
const base = { event_id: 'evt-12345678', type: 'customer.opted_out', phone_e164: '+5534999990000', occurred_at: '2027-01-02T19:00:00Z' };
assert.ok(parseCustomerSignal(base, now));
for (const bad of [{ ...base, text: 'oi' }, { ...base, phone_e164: '34999990000' }, { ...base, type: 'x' }, { ...base, occurred_at: '2027-01-03T00:00:00Z' }, null]) assert.equal(parseCustomerSignal(bad, now), null);
const out = applyCustomerSignal(null, base);
assert.equal(out.opted_out, true);
assert.equal(applyCustomerSignal(out, { ...base, type: 'customer.opted_in', occurred_at: '2027-01-02T18:00:00Z' }).opted_out, true, 'fato antigo não reativa');
assert.equal(applyCustomerSignal(out, { ...base, type: 'customer.opted_in' }).opted_out, true, 'empate mantém o silêncio');
assert.equal(applyCustomerSignal(out, { ...base, type: 'customer.opted_in', occurred_at: '2027-01-02T19:30:00Z' }).opted_out, false);
const replied = applyCustomerSignal(out, { ...base, type: 'customer.replied', order_id: 'pedido-1' });
assert.deepEqual([replied.opted_out, replied.last_reply_order_id], [true, 'pedido-1']);
const read = file => fs.readFileSync(file, 'utf8');
assert.match(read('lib/integration/server/customerPreference.ts'), /DFL_BOT_REPLIES_ENABLED === 'true'/);
assert.match(read('app/api/integration/customer-replies/route.ts'), /if \(!config\) return reply\(\{ ok: false, status: 'off' \}, 503\);/);
for (const file of ['server/manualMessaging', 'server/manualPickup', 'server/manualNextStop', 'server/r76KitchenMessaging'].map(n => `lib/integration/${n}.ts`).concat('lib/tracking/manualTrackingAuto.ts')) assert.match(read(file), /await recipientOptedOut\(/, file);
console.log('OK: L23 respostas e silêncio preparados, desligados por padrão');

// Comportamento: desligado não toca o banco; ligado, respeita o silêncio gravado sem guardar o telefone.
(async () => {
  const path = require('node:path'), Module = require('node:module');
  const docs = new Map();
  const ref = id => ({ id, get: async () => ({ exists: docs.has(id), data: () => docs.get(id) }) });
  const adminDb = { collection: () => ({ doc: ref }), runTransaction: async fn => fn({ get: r => r.get(), set: (r, v) => docs.set(r.id, v) }) };
  const original = Module._load;
  Module._load = function (request, ...rest) {
    if (request === 'server-only') return {};
    if (request === '@/lib/integration/server/admin') return { adminDb };
    return original.call(this, request, ...rest);
  };
  const server = load('lib/integration/server/customerPreference.ts');
  delete process.env.DFL_BOT_REPLIES_ENABLED;
  docs.set = docs.set.bind(docs);
  assert.equal(await server.recipientOptedOut('5534999990000'), false);
  Object.assign(process.env, { DFL_BOT_REPLIES_ENABLED: 'true', DFL_BOT_REPLIES_SIGNING_SECRET: 's', DFL_BOT_REPLIES_PHONE_PEPPER: 'p' });
  await server.recordCustomerSignal(base, 'p');
  assert.equal(await server.recipientOptedOut('5534999990000'), true);
  assert.equal(await server.recipientOptedOut('5534999991111'), false);
  assert.doesNotMatch(JSON.stringify([...docs]), /999990000/);
  console.log('OK: L23 silêncio aplicado sem guardar telefone');
})().catch(error => { console.error(error); process.exit(1); });
