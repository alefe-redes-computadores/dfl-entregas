/** Resumo do Entregas para os relatórios do Site. Mesma autoridade dos relatórios e do acerto, sem cálculo
 * paralelo e sem dados de cliente. Valor desconhecido ou incompleto é `null`, nunca zero. */
import { buildReportModel } from '@/lib/reports/buildReportModel';
import { buildMotoboyLedger } from '@/lib/motoboy-ledger';
import { deliveryFeeSummary } from '@/lib/operation/delivery-fee';
import type { Customer, Delivery, Motoboy, OperationalExpense, Route } from '@/types';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
export function summaryRange(value: unknown): { from: string; to: string } | null {
  const { from, to } = (value || {}) as { from?: unknown; to?: unknown };
  if (typeof from !== 'string' || typeof to !== 'string' || !DAY.test(from) || !DAY.test(to)) return null;
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000;
  return days >= 0 && days <= 92 ? { from, to } : null;
}

const cents = (value: number) => Math.round(value * 100);
const sumAll = (values: (number | null)[]) => values.some(v => v === null) ? null : (values as number[]).reduce((a, b) => a + b, 0);

export function buildSiteSummary(input: {
  from: string; to: string; deliveries: Delivery[]; routes: Route[]; customers: Customer[];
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
      settled ? sumAll(done.map(day => typeof day.settlement![field] === 'number' ? cents(day.settlement![field]!) : null)) : null;
    return [{ name: motoboy.name, deliveries: list.length, feesCents: fee.known === fee.orders ? cents(fee.total) : null,
      payCents: money('settlement_gross_amount'), dailyCents: null as number | null,
      totalCents: money('settlement_net_payable'), changeCents: money('settlement_cash_change'), settled }];
  });

  const totals = {
    deliveries: model.metrics.totalDeliveries,
    feesCents: fees.known === fees.orders ? cents(fees.total) : null,
    driverPayCents: sumAll(drivers.map(d => d.payCents)),
    dailyCents: null as number | null,
    changeCents: sumAll(drivers.map(d => d.changeCents)),
    collectedCents: { pix: null as number | null, dinheiro: null as number | null, cartao: null as number | null },
    pendingSettlementCents: drivers.every(d => d.settled) ? 0 : null,
  };
  return { from, to, complete: false, totals, drivers: drivers.map(({ changeCents: _change, ...driver }) => driver) };
}
