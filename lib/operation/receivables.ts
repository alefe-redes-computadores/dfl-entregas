/** Recebimento posterior autorizado: saldo, extrato por mês da venda, rateio de um recebimento, resumo
 * manual para o cliente e contrato futuro do Finanças. Tudo em centavos e derivado do próprio pedido:
 * não há segundo livro de dívidas. */
import type { Customer, DeferredReceipt, Delivery } from '@/types';
import { deliveryCustomerCharge, deriveDeliveryPaymentState, isPlatformManagedPayment } from '@/lib/delivery-finance';

const cents = (value: number) => Math.round((Number(value) || 0) * 100);

export const receivedCents = (delivery: Delivery): number =>
  (delivery.deferred_payment?.receipts ?? []).reduce((sum, receipt) => sum + receipt.cents, 0);

/** Saldo em aberto. Zero para quem não foi combinado para depois ou já quitou. */
export const balanceCents = (delivery: Delivery): number =>
  !delivery.deferred_payment || delivery.is_paid === true ? 0 : Math.max(0, cents(deliveryCustomerCharge(delivery)) - receivedCents(delivery));

export const canReceiveLater = (customer: Customer | undefined, delivery: Delivery): boolean =>
  Boolean(customer && !customer.merged_into && customer.receivable_authority?.allowed === true && delivery.customer_id === customer.id &&
    !delivery.deferred_payment && !isPlatformManagedPayment(delivery) && !delivery.payment_splits?.length &&
    deriveDeliveryPaymentState(delivery) !== 'paid' && cents(deliveryCustomerCharge(delivery)) > 0);

export const newDeferredPayment = (customerId: string, actorUid: string, at: string) =>
  ({ at, actor_uid: actorUid, customer_id: customerId, receipts: [] as DeferredReceipt[] });

/** Acrescenta um recebimento ao pedido. Repetir o mesmo `id` não soma de novo. */
export function applyReceipt(delivery: Delivery, receipt: DeferredReceipt): Partial<Delivery> | null {
  const deferred = delivery.deferred_payment;
  if (!deferred) throw Error('Este pedido não está combinado para receber depois.');
  if (deferred.receipts.some(item => item.id === receipt.id)) return null;
  if (!Number.isSafeInteger(receipt.cents) || receipt.cents <= 0) throw Error('Informe o valor recebido.');
  const open = balanceCents(delivery);
  if (receipt.cents > open) throw Error('O valor passa do saldo deste pedido. Atualize e confira.');
  const settled = receipt.cents === open;
  return { deferred_payment: { ...deferred, receipts: [...deferred.receipts, receipt] }, is_paid: settled, payment_state: settled ? 'paid' : 'pending' };
}

/** Distribui um valor entre os pedidos escolhidos, do mais antigo para o mais novo. */
export function allocateReceipt(selected: readonly Delivery[], amountCents: number): { id: string; cents: number }[] {
  const total = selected.reduce((sum, item) => sum + balanceCents(item), 0);
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) throw Error('Informe o valor recebido.');
  if (amountCents > total) throw Error('O valor é maior que o saldo dos pedidos escolhidos.');
  let left = amountCents;
  return [...selected].sort((a, b) => saleTime(a) - saleTime(b)).flatMap(item => {
    const part = Math.min(left, balanceCents(item));
    left -= part;
    return part ? [{ id: item.id, cents: part }] : [];
  });
}

const saleTime = (delivery: Delivery): number => {
  const raw = delivery.created_at || delivery.completed_at || delivery.deferred_payment?.at || '';
  const time = Date.parse(raw);
  return Number.isFinite(time) ? time : 0;
};
const format = (time: number, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', ...options }).format(new Date(time));
export const orderLabel = (delivery: Delivery): string => delivery.order_id ? `Pedido #${delivery.order_id}` : 'Pedido da loja';

export interface ReceivableOrder { delivery: Delivery; balanceCents: number; originalCents: number; receivedCents: number; time: number; day: string; month: string; monthLabel: string; dueDate: string | null }
export interface ReceivableStatement {
  totalCents: number;
  openCount: number;
  months: { key: string; label: string; totalCents: number; orders: ReceivableOrder[] }[];
  settled: ReceivableOrder[];
  receipts: (DeferredReceipt & { delivery: Delivery })[];
  /** Data prevista mais próxima entre os pedidos em aberto, com o total combinado para ela. */
  nextDue: { date: string; cents: number } | null;
}

/** Extrato do cliente: só pedidos que ele foi autorizado a pagar depois, no mês em que a venda aconteceu. */
export function customerStatement(customerId: string, deliveries: readonly Delivery[]): ReceivableStatement {
  const own = deliveries.filter(item => item.deferred_payment && item.customer_id === customerId);
  const rows: ReceivableOrder[] = own.map(delivery => {
    const time = saleTime(delivery);
    const label = format(time, { month: 'long', year: 'numeric' });
    return {
      delivery, time, balanceCents: balanceCents(delivery), originalCents: cents(deliveryCustomerCharge(delivery)), receivedCents: receivedCents(delivery),
      day: format(time, { day: 'numeric', month: 'long' }),
      month: format(time, { year: 'numeric', month: '2-digit' }).split('/').reverse().join('-'),
      monthLabel: label.charAt(0).toUpperCase() + label.slice(1),
      dueDate: delivery.deferred_payment!.due_date || null,
    };
  }).sort((a, b) => b.time - a.time);
  const open = rows.filter(row => row.balanceCents > 0);
  const months: ReceivableStatement['months'] = [];
  for (const row of open) {
    let month = months.find(item => item.key === row.month);
    if (!month) months.push(month = { key: row.month, label: row.monthLabel, totalCents: 0, orders: [] });
    month.totalCents += row.balanceCents;
    month.orders.push(row);
  }
  const nextDate = open.flatMap(row => row.dueDate ?? []).sort()[0];
  return {
    nextDue: nextDate ? { date: nextDate, cents: open.filter(row => row.dueDate === nextDate).reduce((sum, row) => sum + row.balanceCents, 0) } : null,
    totalCents: open.reduce((sum, row) => sum + row.balanceCents, 0), openCount: open.length, months,
    settled: rows.filter(row => row.balanceCents === 0),
    receipts: own.flatMap(delivery => delivery.deferred_payment!.receipts.map(receipt => ({ ...receipt, delivery })))
      .sort((a, b) => b.at.localeCompare(a.at)),
  };
}

export const brl = (value: number): string => 'R$ ' + (value / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Texto que o operador compartilha à mão. Só o que o cliente precisa: pedidos, datas e valores. */
export function statementShareText(customerName: string, statement: ReceivableStatement, storeName = 'Da Família Lanches'): string {
  const first = customerName.trim().split(/\s+/)[0] || 'tudo bem';
  const lines = [`*${storeName}*`, `Oi, ${first}! Segue o resumo do que está em aberto 👇`];
  for (const month of statement.months) {
    lines.push('', `*${month.label}*`);
    for (const row of month.orders) {
      lines.push(`• ${format(row.time, { day: '2-digit', month: '2-digit' })} · ${orderLabel(row.delivery)} · ${brl(row.balanceCents)}${row.receivedCents ? ` (restante de ${brl(row.originalCents)})` : ''}`);
    }
  }
  lines.push('', `💰 *Total em aberto: ${brl(statement.totalCents)}*`, '', 'Qualquer dúvida, é só responder por aqui. Obrigado! 🙌');
  return lines.join('\n');
}

/** Contrato versionado para a integração futura com o DFL Finanças. Nada é transmitido por este código. */
export function financeReceivableContract(delivery: Delivery) {
  const deferred = delivery.deferred_payment;
  if (!deferred) return null;
  const balance = balanceCents(delivery);
  return {
    version: 1 as const,
    /** Recebível comercial: pertence somente ao contexto Empresa do Finanças, nunca ao Pessoal. */
    context: 'business' as const,
    due_date: deferred.due_date || null,
    idempotency_key: `dfl-entregas:receivable:${delivery.id}`,
    customer_id: deferred.customer_id,
    order_id: delivery.id,
    order_number: delivery.order_id || null,
    original_cents: cents(deliveryCustomerCharge(delivery)),
    balance_cents: balance,
    state: balance === 0 ? 'settled' as const : receivedCents(delivery) ? 'partial' as const : 'open' as const,
    sold_at: delivery.created_at || null,
    agreed_at: deferred.at,
    receipts: deferred.receipts.map(receipt => ({ id: receipt.id, cents: receipt.cents, at: receipt.at })),
    revision: delivery.updated_at || deferred.at,
  };
}

export interface LimitCheck { limitCents: number; balanceCents: number; orderCents: number; newBalanceCents: number; overCents: number }

export const openBalanceCents = (customerId: string, deliveries: readonly Delivery[]): number =>
  deliveries.reduce((sum, item) => item.customer_id === customerId ? sum + balanceCents(item) : sum, 0);

/** Só limita a concessão de um novo "receber depois"; venda paga na hora nunca passa por aqui. */
export function limitCheck(customer: Customer, delivery: Delivery, deliveries: readonly Delivery[]): LimitCheck | null {
  const limit = customer.receivable_authority?.limit_cents;
  if (limit === undefined || limit === null) return null;
  const balance = openBalanceCents(customer.id, deliveries.filter(item => item.id !== delivery.id));
  const order = cents(deliveryCustomerCharge(delivery));
  return { limitCents: limit, balanceCents: balance, orderCents: order, newBalanceCents: balance + order, overCents: Math.max(0, balance + order - limit) };
}

const REMINDER_MAX_ATTEMPTS = 3;
const dayNumber = (date: string) => Math.floor(Date.parse(date + 'T12:00:00Z') / 86400000);

/** Contrato de lembrete futuro: diz se HOJE caberia um aviso e com qual chave única. Não envia nada. */
export function reminderPlan(customer: Customer, delivery: Delivery, today: string, attempts = 0): { key: string; cents: number } | null {
  const policy = customer.receivable_authority;
  const due = delivery.deferred_payment?.due_date;
  const open = balanceCents(delivery);
  if (!policy?.allowed || !policy.reminders || !due || !open || attempts >= REMINDER_MAX_ATTEMPTS) return null;
  const late = dayNumber(today) - dayNumber(due);
  const every = policy.reminder_interval_days || 0;
  if (late < 0 || (late > 0 && (!every || late % every !== 0))) return null;
  return { key: `dfl-entregas:reminder:${delivery.id}:${due}:${today}`, cents: open };
}
