/** O que o cartão da entrega diz depois que o pedido devolvido voltou para uma rota. Só leitura. */
import { retryAttemptLabel } from '@/lib/delivery-attempts';
import { redeliveryFeeDueCents } from '@/lib/delivery-finance';
import type { Delivery } from '@/types';

export type RedeliveryCardNote = { title: string; location: boolean; reference: string; feeCents: number; feeLabel: 'due' | 'paid' | 'none' };

export function redeliveryCardNote(delivery: Delivery, routeStarted: boolean): RedeliveryCardNote | null {
  const after = delivery.redispatch?.after_attempt_id;
  if (!after || delivery.completed || delivery.return_to_store) return null;
  const request = delivery.redelivery_request?.attempt_id === after ? delivery.redelivery_request : null;
  const learned = delivery.destination_history || [];
  const due = redeliveryFeeDueCents(delivery);
  const agreed = request?.fee_state === 'accepted' ? request.fee_cents || 0 : 0;
  return {
    title: `${retryAttemptLabel(delivery)} · ${routeStarted ? 'na rua' : 'aguardando saída'}`,
    location: Boolean(request?.location) || learned.some(item => item.previous_maps_link !== String(delivery.maps_link || '')),
    reference: request?.reference || '',
    feeCents: due || agreed,
    feeLabel: due ? 'due' : agreed ? 'paid' : 'none',
  };
}
