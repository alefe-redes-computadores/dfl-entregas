import assert from 'node:assert/strict';
import { buildReportModel } from '../../lib/reports/buildReportModel';
// Fixtures controladas: pedidos a N dias de hoje (meio-dia de São Paulo, evita fronteira de data).
const day = (n: number) => { const d = new Date(); d.setUTCHours(15, 0, 0, 0); d.setUTCDate(d.getUTCDate() - n); return d.toISOString(); };
const mk = (id: string, daysAgo: number, value: number, origin: string, payment = 'pix') => ({
  id, route_id: 'r1', customer_id: 'c1', origin, value, is_paid: true, payment_method: payment,
  address_string: 'Rua A, 1', maps_link: '', completed: true, completed_at: day(daysAgo), created_at: day(daysAgo), createdAt: day(daysAgo), updated_at: day(daysAgo),
}) as never;
const deliveries = [
  mk('a', 0, 50, 'loja'), mk('b', 1, 30, 'ifood'), mk('c', 6, 20, 'loja', 'dinheiro'),
  mk('d', 7, 40, 'loja'), mk('e', 10, 25, 'ifood'), mk('f', 29, 60, 'loja'), mk('g', 30, 15, 'loja'), mk('h', 45, 99, 'loja'),
];
const run = (periodKey: '7d' | '30d' | 'today') => buildReportModel({ deliveries, routes: [{ id: 'r1', name: 'Rota 1', status: 'fechada', motoboy_name: 'M', change_money: 0 } as never], customers: [], stockSupplies: [], periodKey });
const today = run('today'), w7 = run('7d'), w30 = run('30d');
// 7 datas de calendário incluindo hoje: dias 0..6
assert.deepEqual(w7.deliveries.map(d => d.id).sort(), ['a', 'b', 'c']);
assert.equal(w7.metrics.totalDeliveries, 3);
assert.equal(w7.metrics.totalRevenue, 100);
assert.equal(Math.round(w7.metrics.averageTicket * 100) / 100, 33.33);
// 30 datas: dias 0..29
assert.deepEqual(w30.deliveries.map(d => d.id).sort(), ['a', 'b', 'c', 'd', 'e', 'f']);
assert.equal(w30.metrics.totalRevenue, 225);
assert.deepEqual(today.deliveries.map(d => d.id), ['a']);
// distribuição por origem do período de 7 dias
const origin = Object.fromEntries(w7.origins.map(o => [o.label, o.count]));
assert.equal(origin['Loja'], 2); assert.equal(origin['iFood'], 1);
// período anterior comparável (7 dias anteriores = dias 7..13)
assert.deepEqual(w7.previousDeliveries.map(d => d.id).sort(), ['d', 'e']);
console.log('report-periods: OK');
