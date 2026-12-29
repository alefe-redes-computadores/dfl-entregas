'use client';

import type { Delivery } from '@/types';
import { useAppStore } from '@/store/useAppStore';
import { isSuperadminUid } from '@/lib/access/roles';
import { currentRedeliveryRequest } from '@/lib/operation/redelivery-request';
import { useRedeliveryDecision } from '@/hooks/useRedeliveryDecision';
import { RedeliveryRequestPanel } from '@/components/operation/RedeliveryRequestPanel';

/** Só aparece enquanto há decisão pendente; o resumo já resolvido continua na linha do card. */
export function CardRedeliveryDecision({ delivery }: { delivery: Delivery }) {
  const isOwner = isSuperadminUid(useAppStore((state) => state.user?.uid));
  const { deciding, onDecide, onAccepted } = useRedeliveryDecision();
  const request = currentRedeliveryRequest(delivery);
  if (!isOwner || !request || !(request.status === 'requested' || request.fee_state === 'proposed')) return null;
  return (
    <div data-no-card-swipe="true" onClick={(event) => event.stopPropagation()}>
      <RedeliveryRequestPanel request={request} disabled={deciding !== null} onDecide={(choice) => void onDecide(delivery.id, choice)} onAccepted={() => void onAccepted(delivery.id)} />
    </div>
  );
}
