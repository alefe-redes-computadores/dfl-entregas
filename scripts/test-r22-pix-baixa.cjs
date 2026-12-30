// R22 E01: baixa de Pix na entrega (pedido do Site) vale como pago E gera o evento que leva isso ao Site (#09D8FEF8).
const assert = require('node:assert'), fs = require('fs'), path = require('path'), ts = require('typescript'), Module = require('module');
const root = path.join(__dirname, '..');
const resolve = Module._resolveFilename;
Module._resolveFilename = function (req, ...rest) { return resolve.call(this, req.startsWith('@/') ? path.join(root, req.slice(2)) : req, ...rest); };
require.extensions['.ts'] = (m, file) => m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: 1, target: 9, esModuleInterop: true } }).outputText, file);
const finance = require('../lib/delivery-finance.ts');
const { buildAtomicSitePixRecord } = require('../lib/integration/atomicPixRecord.ts');
const { siteDeliveryId } = require('../lib/integration/site-order.ts');

const order = { id: siteDeliveryId('09D8FEF8'), external_order_id: '09D8FEF8', source_system: 'dfl_site', fulfillment_mode: 'delivery',
  payment_method: 'pix', site_original_payment_method: 'pix', value: 19, customer_charge: 19, is_paid: false, completed: true };
const now = '2026-12-30T13:00:00.000Z';
(async () => {
  const receipt = finance.completionReceiptPatch(order, now);
  assert.equal(receipt.is_paid, true);
  assert.equal(finance.sitePixConfirmedByCompletion(order), true);
  const record = await buildAtomicSitePixRecord({ ...order, ...receipt, site_payment_confirmed_at: now }, now);
  const again = await buildAtomicSitePixRecord({ ...order, ...receipt, site_payment_confirmed_at: now }, now);
  assert.equal(record.event_id, again.event_id, 'mesmo recebimento não duplica');
  assert.equal(record.event_type, 'delivery.payment_confirmed');
  assert.equal(record.payload.amountCents, 1900);
  assert.equal(record.status, 'pending', 'fica na fila até o retorno do Site');
  // Antecipado só pela confirmação específica; receber depois e já pago não geram nada.
  assert.equal(finance.completionReceiptPatch({ ...order, site_pix_moment: 'antecipado' }, now), null);
  assert.equal(finance.completionReceiptPatch({ ...order, deferred_payment: {} }, now), null);
  assert.equal(finance.completionReceiptPatch({ ...order, is_paid: true, payment_state: 'paid' }, now), null);
  assert.equal(finance.sitePixConfirmedByCompletion({ ...order, payment_method: 'dinheiro' }), false);
  const store = fs.readFileSync(path.join(root, 'store/useAppStore.ts'), 'utf8');
  assert.ok(store.includes('if(autoReceipt&&sitePixConfirmedByCompletion({...deliveryToUpdate,...updatedData}))confirmingSitePix=true;'), 'a baixa precisa gerar o evento');
  const relay = fs.readFileSync(path.join(root, 'lib/integration/server/reverseOutboxRepository.ts'), 'utf8');
  const route = fs.readFileSync(path.join(root, 'app/api/integration/site-pix-sync/route.ts'), 'utf8');
  assert.ok(!relay.includes('DFL_BOT_PIX_SYNC_ENABLED') && !route.includes('DFL_BOT_PIX_SYNC_ENABLED'), 'confirmação financeira não depende do BOT');
  console.log('R22 Pix na baixa: recebido e avisado ao Site PASS');
})().catch(error => { console.error(error); process.exit(1); });
