import type { Delivery } from '@/types';
import { redeliveryFeeDueCents, deliveryCustomerCharge, deliveryEconomicValue, deriveDeliveryPaymentState } from '@/lib/delivery-finance';

/** Snapshot calculado de uma parada física (pode conter vários pedidos).
 * Valor dos pedidos ≠ valor devido ao motoboy ≠ valor ainda a cobrar.
 */
export function summarizeStopFinance(deliveries: readonly Delivery[]) {
  let economicTotal = 0;
  let customerTotal = 0;
  let collectTotal = 0;
  let pixPendingTotal = 0;
  let collectCount = 0;
  let pendingCount = 0;
  let paidCount = 0;
  let redeliveryFeeCents = 0;
  for (const delivery of deliveries) {
    const charge = deliveryCustomerCharge(delivery);
    economicTotal += deliveryEconomicValue(delivery);
    customerTotal += charge;
    redeliveryFeeCents += redeliveryFeeDueCents(delivery);
    const payment = deriveDeliveryPaymentState(delivery);
    if (payment === 'paid') paidCount++;
    else if (payment === 'collect_on_delivery') { collectTotal += charge; collectCount++; }
    else if(payment==='pending') { pixPendingTotal += charge; pendingCount++; }
  }
  return { economicTotal, customerTotal, collectTotal, pixPendingTotal, collectCount, pendingCount, paidCount,
    ...(redeliveryFeeCents ? { redeliveryFeeTotal: redeliveryFeeCents / 100 } : {}),
    hasDifferentCustomerCharge: Math.abs(economicTotal - customerTotal) >= 0.005 };
}

/** O que já saiu da cobrança numa parada: recebido pela loja e administrado pela plataforma. */
export function summarizeStopSettled(deliveries: readonly Delivery[]) {
  let receivedTotal = 0, receivedCount = 0, platformTotal = 0, platformCount = 0;
  for (const delivery of deliveries) {
    const payment = deriveDeliveryPaymentState(delivery);
    if (payment === 'paid') { receivedTotal += deliveryCustomerCharge(delivery); receivedCount++; }
    else if (payment === 'platform_managed') { platformTotal += deliveryEconomicValue(delivery); platformCount++; }
  }
  return { receivedTotal, receivedCount, platformTotal, platformCount };
}
