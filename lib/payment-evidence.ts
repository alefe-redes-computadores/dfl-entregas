// Situação do pagamento (payment_state), forma (payment_method), origem e grau de confirmação.
// Uma forma apenas sugerida pelo app (ex.: "pago" no iFood → Pix) nunca conta como comprovada.
import type { Delivery } from '@/types';

type Evidence = Pick<Delivery, 'payment_method' | 'payment_method_assumed' | 'payment_splits' | 'is_paid' | 'payment_state' | 'site_payment_confirmed_at' | 'manual_pix_confirmed_at'>;

export const isPaymentMethodSuggested = (d: Partial<Evidence>): boolean =>
  d.payment_method_assumed === true && Boolean(d.payment_method) && !d.payment_splits?.length &&
  !d.site_payment_confirmed_at && !d.manual_pix_confirmed_at;

/** Forma que pode ser afirmada em totais, comprovantes e integrações; null quando só sugerida. */
export const provenPaymentMethod = (d: Partial<Evidence>): Delivery['payment_method'] | null =>
  isPaymentMethodSuggested(d) ? null : d.payment_method ?? null;

export const SUGGESTED_PAYMENT_LABEL = 'Pago · Pix sugerido';
