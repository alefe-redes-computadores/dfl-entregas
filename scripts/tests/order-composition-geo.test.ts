import assert from 'node:assert/strict';
import { compositionLine, componentLabel, extraLabel } from '../../lib/operation/order-composition';
import { preparationItems } from '../../lib/preparation-checklist';
import { chooseGeoCandidate, sameStreet, type GeoCandidate } from '../../lib/operation/geo-validation';

const item = (patch: object) => ({ name: 'Item', quantity: 1, line_total: 10, selected_addons: [], ...patch }) as never;
const patty = { id: 'h', name: 'Hambúrguer Extra', price: 3 };

// HF08: produto simples sem adicional; descrição com ingredientes e quantidades não cria nada.
const plain = compositionLine(item({ detailsTitle: 'O que vem?', detailsItems: ['4 hambúrgueres', 'Bacon'], includedExtras: 'Molho da casa' }));
assert.deepEqual([plain.components, plain.extras], [[], []]);
assert.deepEqual(plain.announced, ['O que vem?', '4 hambúrgueres', 'Bacon', 'Molho da casa']);
// Combo com componentes, bebida inclusa e adicionais escolhidos.
const combo = compositionLine(item({ name: 'Combo', components: [{ id: 'a', name: 'Lanche', quantity: 4, category: 'tradicionais' }, { id: 'b', name: 'Guaraná 2L', quantity: 1, category: 'bebidas', note: 'Composição legada reconhecida no catálogo' }], selected_addons: [patty, patty, patty, patty] }));
assert.deepEqual(combo.components.map(componentLabel), ['4x Lanche', '1x Guaraná 2L · incluída']);
assert.deepEqual(combo.extras.map(extraLabel), ['4x Hambúrguer Extra']);
assert.equal(combo.lineTotal, 10, 'composição não altera o valor comercial');
// Preparo: adicional agrupado, nunca repetido, e nada do texto do anúncio.
const rows = preparationItems({ site_order_commercial: { items: [{ name: 'Combo', quantity: 1, detailsItems: ['4 lanches'], selected_addons: [patty, patty] }], order_note: 'Sem talher' } } as never);
assert.deepEqual(rows[0].details, ['Adicional: 2x Hambúrguer Extra']);
assert.deepEqual(rows.map(row => row.kind), [undefined, 'note']);

// HF12: outra cidade, rua diferente e centro de bairro não viram ponto.
const at = (patch: Partial<GeoCandidate>): GeoCandidate => ({ point: { lat: -18.58, lng: -46.51 }, level: 'address', city: 'Patos de Minas', street: 'Rua das Acácias', number: '10', ...patch });
const query = { address: 'Rua das Acácias, 10 - Centro' };
assert.equal(chooseGeoCandidate(query, [at({ city: 'Uberlândia' })]), null);
assert.equal(chooseGeoCandidate(query, [at({ street: 'Rua das Flores' })]), null);
assert.equal(chooseGeoCandidate(query, [at({ level: 'area' })]), null);
assert.equal(chooseGeoCandidate(query, [at({})])?.precision, 'exact');
assert.equal(chooseGeoCandidate(query, [at({ number: '99' })])?.precision, 'approximate');
// Não é o primeiro que vence: o número certo vence.
assert.equal(chooseGeoCandidate(query, [at({ number: undefined, level: 'street' }), at({ point: { lat: -18.59, lng: -46.52 } })])?.point.lat, -18.59);
// Mesma rua distante, sem número: ambíguo.
assert.equal(chooseGeoCandidate({ address: 'Rua das Acácias' }, [at({ level: 'street' }), at({ level: 'street', point: { lat: -18.64, lng: -46.51 } })]), null);
assert.ok(sameStreet('R. das Acacias', 'Rua das Acácias'));
console.log('order composition + geographic validation: OK');

// HF11: padrão da loja só em pedido manual novo, sem escolha do operador.
import { effectiveFeeInput, feeField, manualFeeDefault } from '../../lib/operation/delivery-fee';
assert.equal(manualFeeDefault(undefined), 'gratis');
assert.equal(manualFeeDefault('lixo'), 'gratis');
assert.equal(effectiveFeeInput(null, 'loja', undefined), 'gratis');
assert.equal(effectiveFeeInput(null, 'loja', 'R:5,00'), 'R:5,00');
assert.equal(effectiveFeeInput(null, 'loja', ''), '');
// Plataforma e taxa desconhecida de importação nunca viram grátis.
assert.equal(effectiveFeeInput(null, 'ifood', 'gratis'), '');
assert.equal(effectiveFeeInput('', 'loja', 'gratis'), '');
assert.deepEqual(feeField('delivery', effectiveFeeInput('', 'loja', 'gratis')), {});
assert.deepEqual(feeField('delivery', 'gratis'), { charged_delivery_fee: 0 });
assert.deepEqual(feeField('pickup', 'gratis'), {});
console.log('store default delivery fee: OK');

// Combo Armaria (dados sintéticos): 4 adicionais legítimos nunca viram 1; distribuição só quando o Site persistiu.
import { commercialSnapshotFromSite as fromSite } from '../../lib/integration/site-order';
import { compositionLine as lineOf } from '../../lib/operation/order-composition';
const comboRow = (extra: object) => ({ id: 'c', name: 'Combo Armaria + Kuat', quantity: 1, unitPrice: 79.95,
  components: [{ id: 'l', name: 'Armaria', quantity: 4 }, { id: 'k', name: 'Kuat Guaraná 2L', quantity: 1, category: 'bebidas' }],
  selectedAddons: Array.from({ length: 4 }, () => ({ id: 'h56', name: 'Hambúrguer tradicional 56g', price: 2.99 })), ...extra });
const readCombo = (extra: object) => lineOf(fromSite({ itens: [comboRow(extra)], subtotal: 79.95, taxaEntrega: 0, desconto: 0, total: 79.95 } as never).items[0]);
assert.deepEqual(readCombo({}).extras.map(e => [e.name, e.quantity]), [['Hambúrguer tradicional 56g', 4]]);
assert.equal(readCombo({}).distribution, undefined, 'pedido sem distribuição persistida não é reinterpretado');
assert.equal(readCombo({ addonDistribution: { mode: 'one_per_unit', units: 4 } }).distribution, '1 em cada lanche');
assert.equal(readCombo({ addonDistribution: { mode: 'one_per_unit', units: 3 } }).distribution, undefined, 'quantidades que não conferem não afirmam distribuição');
console.log('combo personalization: OK');
