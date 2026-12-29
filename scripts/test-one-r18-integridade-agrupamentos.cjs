// R18 A01: grafias de um mesmo bairro/pessoa somam uma barra, sem perder nem contar em dobro.
const assert = require('node:assert/strict'), fs = require('node:fs');
const load = require('./helpers/load-ts.cjs');
const { buildReportModel } = load('lib/reports/buildReportModel.ts');
const { textIdentityKey, canonicalPersonLabels } = load('lib/operation/text-identity.ts');
const { groupSuppliers } = load('lib/supplier-groups.ts');

const at = '2026-12-20T22:00:00.000Z';
const hoods = [...Array(13).fill('Jardim Quebec'), 'Jardim Quebec •', 'jardim  quebec ', ...Array(6).fill('Centro'), ...Array(3).fill('Vila Nova'), 'Jardim Quebec 2'];
const names = ['João Silva', 'joao silva •', 'JOÃO  SILVA'];
const customers = hoods.map((neighborhood, i) => ({ id: 'c' + i, name: 'Cliente ' + i, neighborhood, address: 'Rua ' + i }));
const routes = hoods.map((_, i) => ({ id: 'r' + i, name: 'Rota ' + i, date: '2026-12-20', status: 'concluida', motoboy_id: i % 3 ? 'm1' : undefined, motoboy_name: names[i % 3], created_at: at }));
const deliveries = hoods.map((_, i) => ({ id: 'd' + i, order_id: String(i + 1), customer_id: 'c' + i, route_id: 'r' + i, value: 10, payment_method: 'pix', is_paid: true, completed: true, completed_at: at, created_at: at, fulfillment_mode: 'delivery', origin: 'whatsapp' }));
const run = (list) => buildReportModel({ deliveries: list, customers, routes, stockSupplies: [], motoboys: [], periodKey: 'all', now: new Date('2026-12-21T12:00:00Z') });

assert.equal(hoods.length, 25);
for (const list of [deliveries, [...deliveries].reverse()]) {
  const model = run(list);
  const bars = Object.fromEntries(model.neighborhoods.map(item => [item.label, item.count]));
  assert.deepEqual(bars, { 'Jardim Quebec': 15, Centro: 6, 'Vila Nova': 3, 'Jardim Quebec 2': 1 }, JSON.stringify(bars));
  assert.equal(model.neighborhoods.reduce((sum, item) => sum + item.count, 0), 25, 'total conservado');
  assert.equal(model.neighborhoods.find(item => item.label === 'Jardim Quebec').revenue, 150, 'valor conservado');
  assert.deepEqual(model.motoboys.map(item => [item.label, item.count]), [['João Silva', 25]]);
}
assert.equal(customers[13].neighborhood, 'Jardim Quebec •', 'original intacto');
assert.equal(routes[1].motoboy_name, 'joao silva •', 'original intacto');

assert.equal(textIdentityKey('Atacadão • 🛒'), textIdentityKey('atacadao'));
assert.notEqual(textIdentityKey('Loja 1'), textIdentityKey('Loja 2'));
const label = canonicalPersonLabels([{ id: 'a', name: 'Maria' }, { id: 'b', name: 'Maria' }]);
assert.notEqual(label('a', 'Maria'), label('b', 'Maria'), 'homônimos com id próprio não se fundem');
const supplier = (id, name, address) => ({ id, name, address, active: true, type: 'supermercado', created_at: at, updated_at: at });
assert.equal(groupSuppliers([supplier('1', 'Atacadão'), supplier('2', 'atacadao •')], []).length, 1);
assert.equal(groupSuppliers([supplier('1', 'Atacadão', 'Rua A'), supplier('2', 'Atacadão', 'Rua B')], []).length, 2, 'filiais separadas');
assert.match(fs.readFileSync('lib/delivery-intelligence/buildOperationalIntelligence.ts', 'utf8'), /preferredNeighborhoodLabels/, 'Ligeiro usa a mesma junção');
console.log('OK: 13+2 = 15 de 25 (60%), pessoas e fornecedores sem duplicidade falsa nem fusão falsa');

// Idempotência, determinismo e volume grande (5 mil pedidos, centenas de grafias).
const { preferredNeighborhoodLabels } = load('lib/operation/neighborhood-intelligence.ts');
const many = Array.from({ length: 5000 }, (_, i) => hoods[i % 25] + (i % 7 === 0 ? ' •' : '') + (i % 11 === 0 ? ' ' + (i % 300) : ''));
const started = Date.now();
const first = preferredNeighborhoodLabels(many), once = many.map(first);
const again = preferredNeighborhoodLabels(once), twice = once.map(again);
assert.deepEqual(twice, once, 'normalizar de novo não muda nada');
assert.deepEqual(many.map(preferredNeighborhoodLabels([...many].reverse())), once, 'ordem de entrada não muda o resultado');
assert.ok(Date.now() - started < 5000, 'volume grande sem travar: ' + (Date.now() - started) + 'ms');
console.log('OK: idempotente, determinístico, ' + (Date.now() - started) + 'ms para 5 mil pedidos');
