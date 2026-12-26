import { getFulfillmentMode } from '@/lib/delivery-mode';
import type { Delivery } from '@/types';

/** Taxa de entrega do pedido: ausente = não informada; 0 = grátis. Já está dentro do valor: nunca soma. */
type FeeHolder = Pick<Delivery, 'charged_delivery_fee' | 'site_order_delivery_fee' | 'fulfillment_mode' | 'logistics_provider'>;

const amount = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.round(value * 100) / 100 : null;

/** Só é receita logística da loja quando a entrega é nossa. Retirada, balcão e entrega da plataforma ficam de fora. */
export function knownDeliveryFee(delivery: FeeHolder): number | null {
  if (getFulfillmentMode(delivery as Delivery) !== 'delivery') return null;
  return amount(delivery.charged_delivery_fee) ?? amount(delivery.site_order_delivery_fee);
}

/** Valor do campo no formulário: '' não informada, 'gratis', ou 'R:' seguido do valor mascarado ('R:' ainda sem valor). */
export type FeeInput = string;
export const FREE_FEE: FeeInput = 'gratis';
export const chargedFeeInput = (masked: string): FeeInput => `R:${masked}`;

export function feeFromInput(input: FeeInput): number | undefined {
  if (input === FREE_FEE) return 0;
  if (!input.startsWith('R:')) return undefined;
  const value = Number(input.slice(2).replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : undefined;
}

/** Campo a gravar no pedido: só o que a pessoa informou e apenas em entrega nossa. */
export function feeField(mode: string, input?: FeeInput): { charged_delivery_fee?: number } {
  const fee = mode === 'delivery' ? feeFromInput(input || '') : undefined;
  return fee === undefined ? {} : { charged_delivery_fee: fee };
}

export function feeInputFrom(value: number | null | undefined): FeeInput {
  const fee = amount(value);
  if (fee === null) return '';
  return fee === 0 ? FREE_FEE : chargedFeeInput(fee.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
}

export interface FeeSummary { orders: number; known: number; free: number; total: number }

/** Soma somente o que foi informado, dizendo quantos pedidos ficaram sem taxa. */
export function deliveryFeeSummary(deliveries: readonly FeeHolder[]): FeeSummary {
  const summary = { orders: 0, known: 0, free: 0, total: 0 };
  let cents = 0;
  for (const delivery of deliveries) {
    if (getFulfillmentMode(delivery as Delivery) !== 'delivery') continue;
    summary.orders += 1;
    const fee = knownDeliveryFee(delivery);
    if (fee === null) continue;
    summary.known += 1;
    if (fee === 0) summary.free += 1;
    cents += Math.round(fee * 100);
  }
  summary.total = cents / 100;
  return summary;
}
