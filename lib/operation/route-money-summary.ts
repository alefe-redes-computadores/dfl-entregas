/** Resumo financeiro da rota: uma só leitura, em centavos, para a tela. Pago pela plataforma nunca entra no "a receber". */
import type { Delivery } from '@/types';
import { deliveryCustomerCharge, deriveDeliveryPaymentState, isPlatformManagedPayment, platformPaymentLabel, redeliveryFeeDueCents } from '@/lib/delivery-finance';
import { deliverySplitStatus } from '@/lib/delivery-payment-split';
import { routeOutstandingPayment } from '@/lib/operation/routeCollection';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';

export type RouteMoneyMethod = 'cash' | 'pix' | 'card' | 'unknown' | 'fee';
export interface RouteMoneyRow { id: string; name: string; origin: string; label: string; cents: number; tone: 'prepaid' | 'collect' }
export interface RouteMoneySummary { ordersCents: number; prepaidCents: number; platformCents: number; receivedCents: number; toReceiveCents: number; methods: Partial<Record<RouteMoneyMethod, number>>; rows: RouteMoneyRow[] }

export const METHOD_LABEL: Record<RouteMoneyMethod, string> = { cash: 'Dinheiro', pix: 'Pix', card: 'Cartão', unknown: 'Forma a confirmar', fee: 'Taxa de nova entrega' };
const cents = (value: number) => Math.round((Number(value) || 0) * 100);
const methodOf = (method?: string | null): RouteMoneyMethod => method === 'dinheiro' ? 'cash' : method === 'pix' ? 'pix' : method?.includes('cartao') ? 'card' : 'unknown';
const originOf = (d: Delivery) => d.source_system === 'dfl_site' ? 'Site' : d.origin === 'ifood' ? 'iFood' : d.origin === 'food99' ? '99Food' : d.origin === 'keeta' ? 'Keeta' : d.manual_commercial_channel === 'whatsapp' ? 'WhatsApp' : 'Loja';

export function routeMoneySummary(deliveries: readonly Delivery[]): RouteMoneySummary {
  const out: RouteMoneySummary = { ordersCents: 0, prepaidCents: 0, platformCents: 0, receivedCents: 0, toReceiveCents: 0, methods: {}, rows: [] };
  const add = (kind: RouteMoneyMethod, value: number) => { if (value) out.methods[kind] = (out.methods[kind] || 0) + value; };
  for (const d of deliveries) {
    if (isCancelledSiteDelivery(d)) continue;
    const order = cents(deliveryCustomerCharge(d)), fee = redeliveryFeeDueCents(d), due = routeOutstandingPayment(d);
    const dueCents = due.pending ? cents(due.amount) : 0, orderDue = Math.max(0, dueCents - fee);
    out.ordersCents += order;
    out.toReceiveCents += dueCents;
    add('fee', fee);
    let label: string;
    if (!orderDue) {
      out.prepaidCents += order;
      const state = deriveDeliveryPaymentState(d);
      if (isPlatformManagedPayment(d)) out.platformCents += order; else if (state === 'paid') out.receivedCents += order;
      label = isPlatformManagedPayment(d) ? `${platformPaymentLabel(d)} · não cobrar` : state === 'paid' ? (d.payment_method === 'pix' ? 'Pix confirmado · não cobrar' : 'Pago · não cobrar') : 'Sem cobrança';
    } else {
      const split = deliverySplitStatus(d);
      if (split?.valid) { add('cash', split.cashCents); add('card', split.cardCents); add('pix', split.pixCents); label = 'Cobrar · pagamento dividido'; }
      else { const kind = methodOf(d.payment_method); add(kind, orderDue); label = kind === 'unknown' ? 'Cobrar · forma a confirmar' : `Cobrar · ${METHOD_LABEL[kind]}`; }
    }
    out.rows.push({ id: d.id, name: d.customer_name || 'Cliente', origin: originOf(d), label: fee ? `${label} · taxa de nova entrega` : label, cents: dueCents || order, tone: dueCents ? 'collect' : 'prepaid' });
  }
  return out;
}
