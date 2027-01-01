/**
 * CI-R15-08 · Importação contextual: autoridade única de consolidação.
 * Todo leitor de texto ENRIQUECE o estado atual; nunca o substitui. Preenche o vazio,
 * preserva o que já existe, expõe divergência real e calcula pendências sobre o conjunto.
 * Regra para formulários e leitores novos: ver AGENTS.md ("Importação contextual").
 */
import { orderReviewFields } from '@/lib/ifood-parser-quality';
import { importedPlatformPaid } from '@/lib/delivery-finance';
import { formatBrazilPhone } from '@/lib/phone';
import type { ParsedIfoodOrder } from '@/lib/ifood-order-parser';

export const IMPORT_LABELS = {
  orderId: 'Pedido', ifoodId: 'ID iFood', confirmationCode: 'Código', customerName: 'Cliente', phone: 'Telefone',
  address: 'Endereço', mapsLink: 'Link do mapa', value: 'Valor', payment: 'Pagamento', changeFor: 'Troco para',
  deliveryFee: 'Taxa de entrega', subsidy: 'Cupom',
} as const;
export type ImportKey = keyof typeof IMPORT_LABELS;
/** Valores como o formulário os mostra; vazio = ainda não informado. */
export type ImportState = Partial<Record<ImportKey, string>>;
export type ImportItem = { key: ImportKey; label: string; value: string };
export type ImportConflict = { key: ImportKey; label: string; current: string; incoming: string };
export type ImportPlan = {
  /** Campos a gravar (antes vazios, ou vindos da leitura que está sendo corrigida). */
  write: ImportState;
  /** Campos da leitura anterior que o texto corrigido deixou de trazer. */
  clear: ImportKey[];
  added: ImportItem[];
  preserved: ImportItem[];
  conflicts: ImportConflict[];
};

const plain = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g, ' ').trim();
const cents = (value: string) => Math.round(Number(value.replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')) * 100);
export function sameImportValue(key: ImportKey, a: string, b: string): boolean {
  if (key === 'phone') { const tail = (v: string) => v.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, ''); return tail(a) === tail(b); }
  if (key === 'value' || key === 'changeFor' || key === 'deliveryFee' || key === 'subsidy') return cents(a) === cents(b);
  if (key === 'mapsLink') return a.trim() === b.trim();
  return plain(a) === plain(b);
}

/** O mesmo texto sendo corrigido na caixa (e não uma informação complementar nova). */
export function isTextRevision(previous: string, next: string): boolean {
  const a = previous.trim(), b = next.trim();
  if (!a || !b) return false;
  let head = 0; while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0; while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  return head + tail >= Math.ceil(Math.min(a.length, b.length) * 0.6);
}

export function consolidateImport(input: { current: ImportState; incoming: ImportState; previous?: ImportState; revision?: boolean }): ImportPlan {
  const { current, incoming, previous = {}, revision = false } = input;
  const plan: ImportPlan = { write: {}, clear: [], added: [], preserved: [], conflicts: [] };
  for (const key of Object.keys(IMPORT_LABELS) as ImportKey[]) {
    const label = IMPORT_LABELS[key], now = (current[key] || '').trim(), next = (incoming[key] || '').trim();
    const fromReading = Boolean(revision && now && previous[key] && sameImportValue(key, now, previous[key]!));
    if (!next) {
      if (fromReading) plan.clear.push(key);
      else if (now) plan.preserved.push({ key, label, value: now });
      continue;
    }
    if (!now || (fromReading && !sameImportValue(key, now, next))) { plan.write[key] = next; plan.added.push({ key, label, value: next }); }
    else if (sameImportValue(key, now, next)) plan.preserved.push({ key, label, value: now });
    else plan.conflicts.push({ key, label, current: now, incoming: next });
  }
  return plan;
}

/** O pedido como ficará: o formulário prevalece sobre o texto; o texto completa o que falta. */
export function consolidatedOrder(parsed: ParsedIfoodOrder, current: ImportState): ParsedIfoodOrder {
  const value = current.value || '';
  const method = (['pix', 'cartao', 'dinheiro'] as const).find(item => (current.payment || '').startsWith(item));
  return {
    ...parsed,
    orderId: current.orderId || parsed.orderId, ifoodId: current.ifoodId || parsed.ifoodId,
    confirmationCode: current.confirmationCode || parsed.confirmationCode,
    customerName: current.customerName || parsed.customerName, identityReview: current.customerName ? false : parsed.identityReview,
    phone: current.phone || parsed.phone, address: current.address || parsed.address, mapsLink: current.mapsLink || parsed.mapsLink,
    value: value || parsed.value, customerCharge: value || parsed.customerCharge,
    financialReview: value ? false : parsed.financialReview,
    paymentMethod: method || parsed.paymentMethod, paymentReview: current.payment ? false : parsed.paymentReview,
    isPaid: parsed.isPaid || Boolean(current.payment?.includes('pago')),
    changeFor: current.changeFor || parsed.changeFor, cashChangeReview: current.changeFor ? false : parsed.cashChangeReview,
  };
}

/** Pendências efetivas do pedido consolidado, conforme origem e modalidade. */
export function consolidatedPending(parsed: ParsedIfoodOrder, current: ImportState, origin: string, mode?: string): string[] {
  const fields = orderReviewFields(consolidatedOrder(parsed, current), origin, mode);
  return current.payment ? fields.filter(field => field !== 'forma de pagamento') : fields;
}

export const paymentState = (method: string | null | undefined, paid: boolean, platform = false) =>
  platform ? 'pago pela plataforma' : method ? `${method}${paid ? ' pago' : ''}` : paid ? 'pago' : '';
export const PAYMENT_TEXT: Record<string, string> = { pix: 'Pix', cartao: 'Cartão', dinheiro: 'Dinheiro', 'pix pago': 'Pix · pago', 'cartao pago': 'Cartão · pago', 'dinheiro pago': 'Dinheiro · pago', pago: 'Pago' };
export const importValueText = (key: ImportKey, value: string) =>
  key === 'payment' ? PAYMENT_TEXT[value] || value.replace(/^pago/, 'Pago')
    : key === 'value' || key === 'changeFor' || key === 'deliveryFee' || key === 'subsidy' ? `R$ ${value}`
    : key === 'orderId' ? `#${value}` : key === 'mapsLink' ? 'Link do Maps' : value;

const digitsMoney = (raw: string) => {
  const digits = raw.replace(/\D/g, '');
  return digits ? (Number(digits) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
};

/** Leitura do texto no formato do formulário. Informação ambígua não entra. */
export function incomingFromOrder(origin: string, parsed: ParsedIfoodOrder, formatFee: (fee: string) => string = fee => fee, mode?:string): ImportState {
  const marketplaceId = origin === 'ifood';
  const charge = parsed.customerCharge || parsed.value;
  const platform = importedPlatformPaid(origin,mode,parsed);
  const state: ImportState = {
    orderId: parsed.orderId, ifoodId: marketplaceId ? parsed.ifoodId : '', confirmationCode: marketplaceId ? parsed.confirmationCode : '',
    customerName: parsed.customerName, phone: parsed.phone ? formatBrazilPhone(parsed.phone) : '', address: parsed.address, mapsLink: parsed.mapsLink,
    value: charge && !parsed.financialReview ? digitsMoney(charge) : '',
    payment: parsed.paymentReview ? '' : paymentState(parsed.paymentMethod, parsed.isPaid, platform),
    changeFor: parsed.changeFor && !parsed.cashChangeReview ? digitsMoney(parsed.changeFor) : '',
    deliveryFee: parsed.deliveryFee ? formatFee(parsed.deliveryFee) : '',
    subsidy: parsed.subsidy && !parsed.financialReview ? digitsMoney(parsed.subsidy) : '',
  };
  for (const key of Object.keys(state) as ImportKey[]) if (!state[key]) delete state[key];
  return state;
}
