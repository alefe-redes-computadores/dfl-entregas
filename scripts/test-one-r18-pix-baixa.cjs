// R18 P0-02: baixa humana direta registra o recebimento; Pix antecipado e evento do Site não.
const assert = require('node:assert/strict'), fs = require('node:fs');
const load = require('./helpers/load-ts.cjs');
const { completionReceiptPatch } = load('lib/delivery-finance.ts');
const base = { id: 'd', value: 40, payment_method: 'pix', is_paid: false, fulfillment_mode: 'delivery', completed: false, source_system: 'dfl_site' };
assert.equal(completionReceiptPatch({ ...base, site_pix_moment: 'antecipado' }, 'T'), null, 'antecipado só com confirmação');
assert.equal(completionReceiptPatch({ ...base, fulfillment_mode: 'pickup', site_pix_moment: 'antecipado' }, 'T'), null, 'retirada também');
assert.ok(completionReceiptPatch({ ...base, site_pix_moment: 'entrega' }, 'T'), 'Pix na entrega: baixa humana com aviso registra');
for (const file of ['lib/integration/server/siteOrderPersistence.ts', 'app/api/integration/diagnostic/repair-site-finalization/route.ts'])
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /completionReceiptPatch/, file + ': evento logístico não inventa pagamento');
for (const file of ['components/home/DeliveryCard.tsx', 'app/confirmar/page.tsx', 'components/customers/ReceiveLaterChoice.tsx'])
  assert.match(fs.readFileSync(file, 'utf8'), /<CompletionReceiptNote /, file + ': quem conclui vê que registra o recebimento');
console.log('OK: quitação só por ato humano explícito; Site e Pix antecipado não são quitados pela baixa');
