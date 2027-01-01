import assert from 'node:assert/strict';
import { buildReportModel } from '../../lib/reports/buildReportModel';
import { parseMoneyDraft } from '../../lib/route-cash-flow';
import { deliveryCashCollected } from '../../lib/motoboy-analytics';

// Valores digitados em pt-BR: ponto em grupos de 3 é milhar, vírgula é decimal.
assert.equal(parseMoneyDraft('1.000'), 1000);
assert.equal(parseMoneyDraft('12.500.000'), 12500000);
assert.equal(parseMoneyDraft('1.000,50'), 1000.5);
assert.equal(parseMoneyDraft('50,00'), 50);
assert.equal(parseMoneyDraft('12.5'), 12.5, 'ponto seguido de 1-2 dígitos continua decimal');
assert.equal(parseMoneyDraft('1,000'), 1, 'vírgula é decimal em pt-BR');
assert.equal(parseMoneyDraft(''), 0);

// Dinheiro físico do acerto = valor cobrado do cliente (subsídio da plataforma nunca passa pelo motoboy).
const base = { id: 'x', route_id: 'r', customer_id: 'c', origin: 'loja', is_paid: false, payment_method: 'dinheiro', address_string: '', maps_link: '', completed: true } as const;
assert.equal(deliveryCashCollected({ ...base, value: 60, customer_charge: 50, ifood_subsidy: 10 } as never), 50);
assert.equal(deliveryCashCollected({ ...base, value: 45 } as never), 45, 'legado sem customer_charge preserva value');
assert.equal(deliveryCashCollected({ ...base, value: 45, is_paid: true } as never), 0);

// Pedido cancelado no Site: fica só no recorte de situação, nunca em venda/entrega/ticket.
const now = new Date(); now.setUTCHours(15, 0, 0, 0); const at = now.toISOString();
const mk = (id: string, value: number, extra: Record<string, unknown> = {}) => ({
  id, route_id: 'r1', customer_id: 'c1', origin: 'site', value, is_paid: true, payment_method: 'pix', address_string: 'Rua A, 1', maps_link: '',
  completed: true, completed_at: at, created_at: at, createdAt: at, updated_at: at, ...extra,
}) as never;
const model = buildReportModel({
  deliveries: [mk('ok', 50), mk('cancel', 80, { source_system: 'dfl_site', site_order_status: 'cancelled', completed: false }), mk('legacy', 30, { created_at: undefined, createdAt: undefined, completed_at: undefined, updated_at: undefined })],
  routes: [{ id: 'r1', name: 'Rota 1', status: 'fechada', motoboy_name: 'M', change_money: 0 } as never], customers: [], stockSupplies: [], periodKey: 'today',
});
assert.equal(model.metrics.totalRevenue, 50);
assert.equal(model.metrics.totalCustomerCharge, 50);
assert.equal(model.metrics.totalDeliveries, 1);
assert.equal(model.metrics.averageTicket, 50);
assert.equal(Object.fromEntries(model.statuses.map(s => [s.label, s.count]))['Cancelado'], 1, 'cancelado continua visível na situação');
assert.equal(model.motoboys.reduce((sum, m) => sum + m.count, 0), 1);
// Pedido sem data não some do aviso de qualidade em períodos limitados.
assert.equal(model.metrics.ignoredDateCount, 1);
assert.equal(model.quality.find(q => q.key === 'missing-date')?.count, 1);
console.log('finance-audit: OK');
