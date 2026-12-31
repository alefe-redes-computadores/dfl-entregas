/** Resumo do Entregas para os relatórios do Site. Mesma autoridade dos relatórios e do acerto, sem cálculo
 * paralelo e sem dados de cliente. Valor desconhecido ou incompleto é `null`, nunca zero. */
import { buildReportModel } from '@/lib/reports/buildReportModel';
import { buildMotoboyLedger } from '@/lib/motoboy-ledger';
import { deliveryFeeSummary } from '@/lib/operation/delivery-fee';
import { deliveryCustomerCharge, isPlatformManagedPayment } from '@/lib/delivery-finance';
import { reportOrderStatus } from '@/lib/reports/report-order-status';
import { operationalDateKey } from '@/lib/motoboy-analytics';
import type { Customer, Delivery, Motoboy, OperationalExpense, Route } from '@/types';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** `all` = histórico inteiro, sem o limite de 92 dias; o início é o primeiro dia com dado. */
export function summaryRange(value: unknown): { from: string; to: string; all?: boolean } | null {
  const { from, to, all } = (value || {}) as { from?: unknown; to?: unknown; all?: unknown };
  if (all === true) return typeof to === 'string' && DAY.test(to) && !Number.isNaN(Date.parse(to)) ? { from: '2000-01-01', to, all: true } : null;
  if (typeof from !== 'string' || typeof to !== 'string' || !DAY.test(from) || !DAY.test(to)) return null;
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000;
  return days >= 0 && days <= 92 ? { from, to } : null;
}

const cents = (value: number) => Math.round(value * 100);
const recordedCents = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? cents(value) : null;
const sumAll = (values: (number | null)[]) => values.some(v => v === null) ? null : (values as number[]).reduce((a, b) => a + b, 0);

/** Recebido pela loja por forma, só de pedidos concluídos e pagos; plataforma recebe por conta dela.
 * Um pedido pago sem forma reconhecida torna o total desconhecido. */
function collectedByMethod(deliveries: readonly Delivery[]) {
  const total = { pix: 0, dinheiro: 0, cartao: 0 };
  for (const d of deliveries) {
    if (d.completed !== true || d.is_paid !== true || reportOrderStatus(d) === 'Cancelado' || isPlatformManagedPayment(d)) continue;
    const parts = d.payment_splits?.length ? d.payment_splits.map(p => ({ method: String(p.method), value: p.amountCents }))
      : [{ method: String(d.payment_method || ''), value: cents(deliveryCustomerCharge(d)) }];
    for (const part of parts) {
      const key = part.method.startsWith('cartao') ? 'cartao' : part.method;
      if (key !== 'pix' && key !== 'dinheiro' && key !== 'cartao') return { pix: null, dinheiro: null, cartao: null };
      total[key] += part.value;
    }
  }
  return total as { pix: number | null; dinheiro: number | null; cartao: number | null };
}

/** Diária é a parte fixa da regra gravada no próprio acerto; sem a regra gravada, é desconhecida. */
function dailyOf(settlement: OperationalExpense) {
  const rule = settlement.settlement_driver_rule?.payment_rule;
  if (!rule) return null;
  return rule.type === 'per_delivery' ? 0 : recordedCents(rule.fixed_amount);
}

export function buildSiteSummary(input: {
  from: string; to: string; all?: boolean; deliveries: Delivery[]; routes: Route[]; customers: Customer[];
  motoboys: Motoboy[]; expenses: OperationalExpense[];
}) {
  const { from, to } = input;
  const model = buildReportModel({ deliveries: input.deliveries, routes: input.routes, customers: input.customers,
    motoboys: input.motoboys, stockSupplies: [], periodKey: 'custom', customRange: { startKey: from, endKey: to } });
  const fees = model.metrics.deliveryFees!;

  const drivers = input.motoboys.flatMap(motoboy => {
    const days = buildMotoboyLedger({ motoboy, routes: input.routes, deliveries: input.deliveries, expenses: input.expenses })
      .days.filter(day => day.key >= from && day.key <= to);
    const done = days.map(day => ({ settlement: day.settlement, list: day.deliveries.filter(d => d.completed === true) }))
      .filter(day => day.list.length || day.settlement);
    if (!done.length) return [];
    const settled = done.every(day => day.settlement);
    const list = done.flatMap(day => day.list);
    const fee = deliveryFeeSummary(list);
    const money = (field: 'settlement_gross_amount' | 'settlement_net_payable' | 'settlement_cash_change') =>
      settled ? sumAll(done.map(day => recordedCents(day.settlement![field]))) : null;
    const additions = settled ? sumAll(done.map(day => {
      const entries = day.settlement!.settlement_adjustments;
      if (!Array.isArray(entries)) return null;
      const included = new Set(day.settlement!.settlement_included_collection_ids ?? []);
      return sumAll(entries.filter(entry => entry.direction === 'addition' && !included.has(entry.id)).map(entry => recordedCents(entry.amount)));
    })) : null;
    const daily = settled ? sumAll(done.map(day => dailyOf(day.settlement!))) : null;
    const gross = money('settlement_gross_amount');
    const variable = gross !== null && daily !== null && gross >= daily ? gross - daily : null;
    return [{ name: motoboy.name, deliveries: list.length, feesCents: fee.known === fee.orders ? cents(fee.total) : null,
      payCents: gross, dailyCents: daily, variableCents: variable, additionsCents: additions,
      totalCents: money('settlement_net_payable'), changeCents: money('settlement_cash_change'), settled }];
  });

  // Entrega DFL concluída sem motorista reconhecido não pode virar remuneração zero.
  const unassigned = model.logisticsDeliveries.some(d => d.completed === true && !input.motoboys.some(m => m.id === d.route?.motoboy_id));
  const totals = {
    deliveries: model.metrics.totalDeliveries,
    feesCents: fees.known === fees.orders ? cents(fees.total) : null,
    driverPayCents: unassigned ? null : sumAll(drivers.map(d => d.payCents)),
    dailyCents: unassigned ? null : sumAll(drivers.map(d => d.dailyCents)),
    variableCents: unassigned ? null : sumAll(drivers.map(d => d.variableCents)),
    additionsCents: unassigned ? null : sumAll(drivers.map(d => d.additionsCents)),
    netSettlementCents: unassigned ? null : sumAll(drivers.map(d => d.totalCents)),
    changeCents: unassigned ? null : sumAll(drivers.map(d => d.changeCents)),
    collectedCents: collectedByMethod(model.deliveries),
    pendingSettlementCents: !unassigned && drivers.every(d => d.settled) ? 0 : null,
  };
  const complete = [totals.feesCents, totals.driverPayCents, totals.dailyCents, totals.changeCents,
    totals.pendingSettlementCents, totals.variableCents, totals.additionsCents, totals.netSettlementCents, ...Object.values(totals.collectedCents)].every(value => value !== null);
  const first = input.all ? [...model.deliveries.map(d => d.created_at), ...input.expenses.map(e => e.operational_date || e.occurred_at)]
    .filter(value => Boolean(value) && !Number.isNaN(Date.parse(value as string)))
    .map(value => operationalDateKey(value as string)).filter(key => key <= to).sort()[0] : undefined;
  return { from: input.all ? first || to : from, to, complete, totals, drivers: drivers.map(({ changeCents: _change, ...driver }) => driver) };
}
