/** Contagens do dia com universo declarado. Início e Ligeiro leem daqui; quando um número deixa algo de fora
 * (cancelado, retirado da operação, fora dos relatórios), a tela diz, em vez de igualar à força. Só leitura. */
import type { Customer, Delivery } from '@/types';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { isOpenOrder } from '@/lib/operation/active-orders';
import { excludedFromReports } from '@/lib/operation/report-eligibility';
import { routeOutstandingPayment } from '@/lib/operation/routeCollection';

export function dayOrderIndicators(orders: readonly Delivery[], customers: readonly Customer[] = []) {
  const byId = new Map(customers.map(customer => [customer.id, customer]));
  const valid = orders.filter(order => !isCancelledSiteDelivery(order));
  return {
    valid: valid.length,
    completed: valid.filter(order => order.completed === true).length,
    pending: valid.filter(isOpenOrder).length,
    dismissed: valid.filter(order => order.completed !== true && Boolean(order.operational_dismissed_at)).length,
    outsideReports: valid.filter(order => excludedFromReports(order, byId.get(order.customer_id))).length,
  };
}

export function dayIndicatorNote(counts: Pick<ReturnType<typeof dayOrderIndicators>, 'dismissed' | 'outsideReports'>): string {
  return [
    counts.dismissed ? `${counts.dismissed} ${counts.dismissed === 1 ? 'retirado' : 'retirados'} da operação` : '',
    counts.outsideReports ? `${counts.outsideReports} ${counts.outsideReports === 1 ? 'fica' : 'ficam'} fora dos Relatórios` : '',
  ].filter(Boolean).join(' · ');
}

/** A receber pela mesma regra da conferência da rota: inclui taxa aceita, não inclui quem voltou à loja nem "receber depois". */
export function outstandingCents(order: Delivery): number {
  const due = routeOutstandingPayment(order);
  return due.pending ? Math.round(due.amount * 100) : 0;
}
