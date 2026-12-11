// lib/delivery-finance.ts
import type { Delivery, DeliveryPaymentState, PaymentMethod } from '@/types';

/**
 * Contrato financeiro canônico.
 *
 * value = valor econômico total do pedido.
 * customer_charge = quanto o cliente efetivamente paga.
 * ifood_subsidy = parcela econômica bancada pelo iFood.
 *
 * Registros históricos não possuem customer_charge; nesses casos,
 * value continua sendo o fallback compatível.
 */
export const isPlatformManagedPayment = (input: Pick<Delivery,'fulfillment_mode'>): boolean => input.fulfillment_mode === 'external_delivery';
export const platformPaymentRecord = () => ({payment_method:null,payment_state:'platform_managed' as const,is_paid:false});
export const hasDirectPaymentPending = (input: Pick<Delivery,'fulfillment_mode'|'is_paid'|'payment_method'|'payment_state'>):boolean => {
 const state=deriveDeliveryPaymentState(input);return state==='pending'||state==='collect_on_delivery';
};
export const deriveDeliveryPaymentState = (
  input: Pick<Delivery, 'is_paid' | 'payment_method' | 'payment_state' | 'fulfillment_mode'>,
): DeliveryPaymentState => {
  // O campo booleano também é gravado por fluxos e importadores legados.
  // Uma atualização parcial pode deixar payment_state antigo após a quitação.
  // Nunca solicitar uma segunda cobrança quando a baixa is_paid já foi registrada.
  if (isPlatformManagedPayment(input)) return 'platform_managed';
  if (input.is_paid === true) return 'paid';
  if (input.payment_state && input.payment_state !== 'platform_managed') return input.payment_state;

  // Dinheiro/cartão são cobrados fisicamente na entrega.
  if (
    input.payment_method === 'dinheiro' ||
    input.payment_method === 'cartao' ||
    input.payment_method === 'cartao_credito' ||
    input.payment_method === 'cartao_debito'
  ) {
    return 'collect_on_delivery';
  }

  // Pix não recebido ainda é pendência financeira, não "troco/maquininha".
  return 'pending';
};

export const paymentStateForInput = (
  paymentMethod: PaymentMethod | null,
  isPaid: boolean,
): DeliveryPaymentState => {
  if (!paymentMethod) throw Error('Informe a forma de pagamento sob responsabilidade DFL.');
  if (isPaid) return 'paid';
  if (
    paymentMethod === 'dinheiro' ||
    paymentMethod === 'cartao' ||
    paymentMethod === 'cartao_credito' ||
    paymentMethod === 'cartao_debito'
  ) {
    return 'collect_on_delivery';
  }
  return 'pending';
};

export const deliveryPaymentStateLabel = (delivery: Delivery) => {
  const state = deriveDeliveryPaymentState(delivery);
  if (state === 'platform_managed') return 'Recebimento pela plataforma';
  if (state === 'paid') return 'Pago';
  if (delivery.completed) return 'Entregue · recebimento não confirmado';
  if (state === 'pending') return delivery.payment_method === 'pix' ? 'Pix pendente' : 'Pagamento pendente';
  if (delivery.payment_method === 'cartao' || delivery.payment_method === 'cartao_credito' || delivery.payment_method === 'cartao_debito') return 'Cartão a receber na entrega';
  if (delivery.payment_method === 'dinheiro') return 'Dinheiro a receber na entrega';
  return 'Cobrar na entrega';
};

export const deliveryEconomicValue = (delivery: Delivery): number => {
  const value = Number(delivery.value || 0);
  return Number.isFinite(value) ? Math.max(0, value) : 0;
};

export const deliveryCustomerCharge = (delivery: Delivery): number => {
  const raw =
    delivery.customer_charge !== undefined
      ? delivery.customer_charge
      : delivery.value;

  const value = Number(raw || 0);
  return Number.isFinite(value) ? Math.max(0, value) : 0;
};

export const deliveryIfoodSubsidy = (delivery: Delivery): number => {
  const explicit = Number(delivery.ifood_subsidy || 0);

  if (Number.isFinite(explicit) && explicit > 0) {
    return explicit;
  }

  /*
   * Não inventamos subsídio para registros antigos.
   * Só existe subsídio analítico quando foi salvo explicitamente.
   */
  return 0;
};

export const deliveryFinanceBreakdown = (delivery: Delivery) => ({
  economicValue: deliveryEconomicValue(delivery),
  customerCharge: deliveryCustomerCharge(delivery),
  subsidy: deliveryIfoodSubsidy(delivery),
});

export const sumDeliveryFinance = (deliveries: Delivery[]) =>
  deliveries.reduce(
    (acc, delivery) => {
      const current = deliveryFinanceBreakdown(delivery);
      acc.economicValue += current.economicValue;
      acc.customerCharge += current.customerCharge;
      acc.subsidy += current.subsidy;
      return acc;
    },
    {
      economicValue: 0,
      customerCharge: 0,
      subsidy: 0,
    },
  );
