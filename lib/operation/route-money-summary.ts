/** Resumo financeiro da rota: uma só leitura, em centavos, para a tela. Pago pela plataforma nunca entra no "a receber". */
import type { Delivery } from '@/types';
import { deliveryCustomerCharge, deriveDeliveryPaymentState, isPlatformManagedPayment, platformPaymentLabel, redeliveryFeeDueCents } from '@/lib/delivery-finance';
import { deliverySplitStatus } from '@/lib/delivery-payment-split';
import { routeOutstandingPayment } from '@/lib/operation/routeCollection';
import { retryAttemptLabel } from '@/lib/delivery-attempts';
import { isAwaitingRedelivery } from '@/lib/operation/return-to-store';
import { isCancelledSiteDelivery, isSitePixAwaitingAdvance } from '@/lib/integration/site-order';

export type RouteMoneyMethod = 'cash' | 'pix' | 'card' | 'unknown' | 'fee';
export interface RouteMoneyRow { id: string; name: string; origin: string; label: string; cents: number; tone: 'prepaid' | 'collect' }
export interface RouteMoneySummary { ordersCents: number; prepaidCents: number; platformCents: number; receivedCents: number; toReceiveCents: number; feeCents: number; totalCents: number; laterCents: number; methods: Partial<Record<RouteMoneyMethod, number>>; rows: RouteMoneyRow[] }

export const METHOD_LABEL: Record<RouteMoneyMethod, string> = { cash: 'Dinheiro', pix: 'Pix', card: 'Cartão', unknown: 'Forma a confirmar', fee: 'Taxa de nova entrega' };
const cents = (value: number) => Math.round((Number(value) || 0) * 100);
const methodOf = (method?: string | null): RouteMoneyMethod => method === 'dinheiro' ? 'cash' : method === 'pix' ? 'pix' : method?.includes('cartao') ? 'card' : 'unknown';
const originOf = (d: Delivery) => d.source_system === 'dfl_site' ? 'Site' : d.origin === 'ifood' ? 'iFood' : d.origin === 'food99' ? '99Food' : d.origin === 'keeta' ? 'Keeta' : d.manual_commercial_channel === 'whatsapp' ? 'WhatsApp' : 'Loja';

export function routeMoneySummary(deliveries: readonly Delivery[]): RouteMoneySummary {
  const out: RouteMoneySummary = { ordersCents: 0, prepaidCents: 0, platformCents: 0, receivedCents: 0, toReceiveCents: 0, feeCents: 0, totalCents: 0, laterCents: 0, methods: {}, rows: [] };
  const add = (kind: RouteMoneyMethod, value: number) => { if (value) out.methods[kind] = (out.methods[kind] || 0) + value; };
  for (const d of deliveries) {
    if (isCancelledSiteDelivery(d)) continue;
    const order = cents(deliveryCustomerCharge(d)), fee = redeliveryFeeDueCents(d), due = routeOutstandingPayment(d);
    const dueCents = due.pending ? cents(due.amount) : 0, orderDue = Math.max(0, dueCents - fee);
    out.ordersCents += order;
    // Taxas de tentativas anteriores já recebidas continuam na conta: entram no total e em "já recebido".
    const feeReceived = (d.redelivery_fee_receipts || []).reduce((sum, item) => sum + item.amount_cents, 0);
    out.toReceiveCents += dueCents;
    out.feeCents += fee + feeReceived;
    out.receivedCents += feeReceived;
    out.totalCents += order + fee + feeReceived;
    if (dueCents) add('fee', fee); else out.laterCents += fee;
    let label: string;
    if (!orderDue) {
      const state = deriveDeliveryPaymentState(d), platform = isPlatformManagedPayment(d), paid = !platform && state === 'paid';
      if (platform) out.platformCents += order; else if (paid) out.receivedCents += order; else out.laterCents += order;
      if (platform || paid) out.prepaidCents += order;
      label = platform ? `${platformPaymentLabel(d)} · não cobrar` : paid ? (d.payment_method === 'pix' ? 'Pix confirmado · não cobrar' : 'Pago · não cobrar')
        : d.deferred_payment ? 'Receber depois · não cobrar agora' : isAwaitingRedelivery(d) ? 'Voltou à loja · a receber depois' : 'Sem cobrança nesta saída';
      if (dueCents) label = `${label.replace(' · não cobrar', '')} · cobrar só a taxa`;
    } else {
      const split = deliverySplitStatus(d);
      if (split?.valid) { add('cash', split.cashCents); add('card', split.cardCents); add('pix', split.pixCents); label = 'Cobrar · pagamento dividido'; }
      else { const kind = methodOf(d.payment_method); add(kind, orderDue); label = isSitePixAwaitingAdvance(d) ? 'Pix antecipado · aguardando confirmação' : kind === 'unknown' ? 'Cobrar · forma a confirmar' : `Cobrar · ${METHOD_LABEL[kind]}`; }
    }
    const retry = retryAttemptLabel(d);
    if (fee && orderDue) label = `${label} · taxa de nova entrega`;
    out.rows.push({ id: d.id, name: d.customer_name || 'Cliente', origin: originOf(d), label: retry ? `${retry} · ${label}` : label, cents: dueCents || order + fee, tone: dueCents ? 'collect' : 'prepaid' });
  }
  return out;
}
