// L14: camadas de certeza sem dupla contagem.
const fs = require('fs'), ts = require('typescript'), assert = require('assert');
const load = (file, deps) => { const m = { exports: {} }; new Function('module', 'exports', 'require', ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(m, m.exports, id => deps[id]); return m.exports; };
const { cashCertainty } = load('lib/operation/cash-certainty.ts', {
  '@/lib/delivery-finance': { deliveryCustomerCharge: d => d.value, deriveDeliveryPaymentState: d => d.platform ? 'platform_managed' : d.is_paid ? 'paid' : d.payment_method === 'pix' ? 'pending' : 'collect_on_delivery' },
  '@/lib/operational-time': { deliveryOperationalDateKey: d => d.day || 'hoje', routeStartedAt: r => r.started },
  '@/lib/integration/site-order': { isCancelledSiteDelivery: d => d.cancelled },
  '@/lib/payment-evidence': load('lib/payment-evidence.ts', {}),
});
const d = (id, extra) => ({ id, value: 10, payment_method: 'dinheiro', route_id: 'r', ...extra });
const layers = cashCertainty([
  d('pago', { payment_method: 'pix', is_paid: true }), d('copiado', { payment_method: 'pix' }), d('rota', {}),
  d('entregue', { completed: true }), d('parado', { route_id: undefined }), d('ontem', { day: 'ontem' }),
  d('plataforma', { platform: true }), d('cancelado', { cancelled: true }),
  d('dividido', { payment_splits: [{ method: 'pix', amountCents: 400 }, { method: 'dinheiro', amountCents: 600 }] }),
], [{ id: 'r', status: 'aberta', started: true }], 'hoje');
const by = Object.fromEntries(layers.map(l => [l.id, [l.cents, l.orders.map(o => o.id)]]));
assert.deepStrictEqual(by, { pix_confirmed: [1000, ['pago']], on_route: [1600, ['rota', 'dividido']], delivered_open: [1000, ['entregue']], awaiting: [1400, ['copiado', 'dividido']] });
assert.ok(!JSON.stringify(layers).includes('total'));
console.log('OK: L14 caixa por certeza');
