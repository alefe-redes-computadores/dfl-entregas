'use client';

import { useState } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { toast } from '@/lib/operational-toast';
import { decideRedelivery } from '@/lib/operation/redelivery-request';
import { acceptManualFee, destinationPatch, pointLink } from '@/lib/operation/redelivery-destination';

type Choice = { decision: 'confirmed' | 'declined'; feeCents?: number | null };

/** Autoridade única da decisão de nova tentativa: fila de retornos e card expandido. */
export function useRedeliveryDecision() {
  const updateDelivery = useAppStore((state) => state.updateDelivery);
  const [deciding, setDeciding] = useState<string | null>(null);
  const failure = (e: unknown, fallback: string) => ['unavailable', 'deadline-exceeded', 'aborted', 'cancelled'].includes(String((e as { code?: string })?.code || ''))
    ? 'O servidor não confirmou. Confira o pedido antes de repetir.' : e instanceof Error ? e.message : fallback;
  // Sem conexão a decisão não é mostrada como feita: outro aparelho pode ter decidido antes.
  const online = () => { if (typeof navigator === 'undefined' || navigator.onLine !== false) return true; toast.warning('Sem conexão: a decisão não foi registrada. Tente de novo quando a internet voltar.'); return false; };
  const current = (id: string) => useAppStore.getState().deliveries.find((x) => x.id === id);

  const onDecide = async (id: string, choice: Choice) => {
    const delivery = current(id);
    if (deciding || !delivery || !online()) return;
    setDeciding(id);
    try {
      const at = new Date().toISOString(), decided = decideRedelivery(delivery,choice,at);
      // Confirmado: o ponto e a referência passam a valer em card, mapas e cópia de rota; o anterior fica guardado.
      const destination = choice.decision === 'confirmed' ? destinationPatch(delivery, { mapsLink: decided.location ? pointLink(decided.location) : '', reference: decided.reference }, decided.channel || 'site', at) : null;
      await updateDelivery(id,{...destination,redelivery_request:decided},undefined,delivery.updated_at??null);
      toast.success(choice.decision === 'declined' ? 'Pedido do cliente recusado.' : choice.feeCents ? 'Taxa proposta. A saída espera o aceite do cliente.' : 'Nova tentativa confirmada, sem cobrança.');
    } catch (e) { toast.error(failure(e, 'Não foi possível registrar a decisão.')); }
    finally { setDeciding(null); }
  };

  const onAccepted = async (id: string) => {
    const delivery = current(id);
    if (deciding || !delivery || !online()) return;
    setDeciding(id);
    try { await updateDelivery(id,{redelivery_request:acceptManualFee(delivery)},undefined,delivery.updated_at??null); toast.success('Aceite registrado. A taxa será cobrada na entrega.'); }
    catch (e) { toast.error(failure(e, 'Não foi possível registrar o aceite.')); }
    finally { setDeciding(null); }
  };

  return { deciding, onDecide, onAccepted };
}
