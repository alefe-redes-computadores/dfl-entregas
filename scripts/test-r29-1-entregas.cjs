'use strict';
/**
 * R29.1 Entregas behavioral checks: F03 (campaignOrigin), F05 (cash completion separation),
 * F06 (second-attempt checklist guard), F07 (mandatory location gate in UI + startRoute).
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.join(__dirname, '..');
const cache = new Map();
function load(rel) {
  const full = path.join(root, rel);
  if (cache.has(full)) return cache.get(full);
  const code = ts.transpileModule(fs.readFileSync(full, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const mod = { exports: {} };
  const map = { '@/lib/delivery-finance': 'lib/delivery-finance.ts', '@/lib/delivery-attempts': 'lib/delivery-attempts.ts' };
  new Function('exports', 'require', 'module', code)(mod.exports, (id) => (map[id] ? load(map[id]) : {}), mod);
  cache.set(full, mod.exports);
  return mod.exports;
}

const finance = load('lib/delivery-finance.ts');
const cash = { id: 'd1', customer_id: 'c1', order_id: 'F1E43DCB', value: 54.99, payment_method: 'dinheiro', is_paid: false, fulfillment_mode: 'delivery', completed: false, created_at: '2026-12-31T14:00:00Z' };
assert.equal(finance.completionReceiptPatch(cash, '2026-12-31T14:10:00Z'), null, 'F05: dinheiro não pode receber baixa automática na conclusão');
assert.equal(finance.deriveDeliveryPaymentState({ ...cash, completed: true }), 'collect_on_delivery', 'F05: dinheiro concluído sem confirmação continua pendente de recebimento');
assert.deepEqual(
  finance.completionReceiptPatch({ ...cash, payment_method: 'pix', source_system: 'dfl_site', site_pix_moment: 'entrega' }, '2026-12-31T14:10:00Z'),
  { is_paid: true, payment_state: 'paid', completion_receipt_at: '2026-12-31T14:10:00Z' },
  'F05: Pix na entrega preserva confirmação bilateral',
);
assert.equal(
  finance.completionReceiptPatch({ ...cash, payment_method: 'pix', source_system: 'dfl_site', site_pix_moment: 'antecipado' }, '2026-12-31T14:10:00Z'),
  null,
  'F05: Pix antecipado nunca baixa na conclusão',
);

const storeSrc = fs.readFileSync(path.join(root, 'store/useAppStore.ts'), 'utf8');
assert.match(storeSrc, /destinationNeedsCheck\(resolveDestination\(d,\s*customer\)\.state\)/, 'F07: startRoute must validate destination locations');
assert.match(storeSrc, /deliveryToUpdate\.redispatch\s*&&\s*\(!operationalRoute\.departure_ready_at\s*\|\|\s*!operationalRoute\.departure_ready_signature\)/, 'F06: second attempt completion must require confirmed checklist');

const checklistSrc = fs.readFileSync(path.join(root, 'components/routes/RouteDepartureChecklist.tsx'), 'utf8');
assert.match(checklistSrc, /disabled=\{busy\|\|!complete\|\|pixHold\.length>0\|\|unresolved>0\}/, 'F07: departure button must be disabled when unresolved > 0');

const persistSrc = fs.readFileSync(path.join(root, 'lib/integration/server/siteOrderPersistence.ts'), 'utf8');
assert.match(persistSrc, /site_order_campaign_origin/, 'F03: siteOrderPersistence must persist campaignOrigin');

const siteOrderSrc = fs.readFileSync(path.join(root, 'lib/integration/site-order.ts'), 'utf8');
assert.match(siteOrderSrc, /site_order_campaign_origin/, 'F03: site-order must map campaignOrigin');

console.log('R29.1 ENTREGAS BEHAVIORAL OK');
