/** Texto sugerido para o operador conferir antes de falar com o cliente. O app nunca envia. */
import type { Delivery } from '@/types';
import { currentRedeliveryRequest } from '@/lib/operation/redelivery-request';
import { deliveryCommercialNumber } from '@/lib/delivery-presentation';

export function redeliveryMessage(delivery: Delivery, customerName = ''): string {
  const first = (delivery.customer_name || customerName).trim().split(/\s+/)[0];
  const number = deliveryCommercialNumber(delivery);
  const request = currentRedeliveryRequest(delivery);
  const fee = request && request.fee_state !== 'none' && request.fee_cents
    ? (request.fee_cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '';
  return [
    `Olá${first ? `, ${first}` : ''}! Aqui é da Da Família Lanches.`,
    `Não conseguimos concluir a entrega do seu pedido${number ? ` #${number}` : ''} e ele voltou para a loja.`,
    !fee ? 'Podemos combinar uma nova tentativa?'
      : request!.fee_state === 'accepted' ? `Nova tentativa combinada, com taxa de ${fee}.`
      : `A nova tentativa tem taxa de ${fee}. Você confirma?`,
    'Pode conferir o endereço e um ponto de referência?',
  ].join('\n');
}
