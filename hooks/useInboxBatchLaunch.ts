'use client';
import { useRef, useState } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { useDeliveryCreationRecovery } from '@/hooks/useDeliveryCreationRecovery';
import { findInboxDuplicate, loadInboxDay, type DeliveryInboxDraft } from '@/lib/delivery-inbox';
import { buildInboxDelivery, draftOrigin, inboxAddress, planInboxLaunch, type InboxBatchResult } from '@/lib/operation/inboxBatch';
import { createManualDeliveryId } from '@/lib/operation/manual-delivery-id';
import { assertNewFinancialEncodingAuthorized } from '@/lib/operation/financial-epoch-client';
import { deliveryRegistrationBusinessFeedback } from '@/lib/operation/delivery-registration-feedback';
import { sameCustomerAddress } from '@/lib/customer-identity';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { dateKey, routeOperationalDateKey } from '@/lib/operational-time';
import { currentOpenShift } from '@/lib/operation/shift-context';

export const draftLabel = (draft: DeliveryInboxDraft) =>
  draft.parsed.customerName?.trim() || (draft.parsed.orderId ? `Pedido #${draft.parsed.orderId}` : 'Cliente não identificado');

/**
 * Lança um pedido por vez, na ordem escolhida. Cada um reserva o mesmo recibo durável do
 * cadastro individual e só sai da Caixa depois da confirmação do servidor; uma falha não
 * derruba os demais.
 */
export function useInboxBatchLaunch(onStep: () => void) {
  const owner = useAppStore(state => state.user?.uid);
  const recovery = useDeliveryCreationRecovery(owner, () => undefined);
  const flight = useRef(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  /** Rascunhos com tentativa anterior sem confirmação: nunca criar um segundo pedido. */
  const uncertain = new Set(recovery.entries.map(entry => entry.attempt.inbox?.id).filter(Boolean) as string[]);

  async function launchOne(day: string, id: string, routeId: string): Promise<InboxBatchResult> {
    const draft = loadInboxDay(day).drafts.find(item => item.id === id);
    if (!draft) return { id, label: 'Rascunho', ok: false, reason: 'Não está mais na Caixa' };
    const label = draftLabel(draft);
    const fail = (reason: string): InboxBatchResult => ({ id, label, ok: false, reason });
    const store = useAppStore.getState();
    const plan = planInboxLaunch(draft, store.storeSettings.marketplaceDeliveryModes);
    if (plan.kind !== 'batch') return fail(plan.reason);
    if (findInboxDuplicate(draft.parsed, store.deliveries, draft.source, draft.distinctFrom, draft.dayKey)) return fail('Pedido já lançado. Confira antes de repetir');
    const shift = currentOpenShift(store.storeSettings, new Date())?.date || dateKey(new Date());
    if (plan.mode === 'delivery' && !store.routes.some(route => route.id === routeId && route.status === 'aberta' && routeOperationalDateKey(route) === shift))
      return fail('A rota não está mais aberta. Escolha outra');
    let attempted = false;
    try {
      recovery.assertAvailable();
      if (plan.mode === 'external_delivery') await assertNewFinancialEncodingAuthorized();
      const { address, maps, phone, observation } = inboxAddress(draft, plan.mode);
      const name = draft.parsed.customerName?.trim() || '';
      const origin = draftOrigin(draft);
      const customerId = name ? await store.findOrCreateCustomer(name, {
        address: address || undefined, phone: phone || undefined,
        mapsLink: plan.mode === 'pickup' ? undefined : draft.parsed.mapsLink?.trim() || undefined,
        observation: observation || undefined, origin, confirmationCode: origin === 'ifood' ? draft.parsed.confirmationCode || undefined : undefined,
      }) : '';
      // Mesma parada já existente na rota escolhida (mesma regra do cadastro individual).
      const neighbor = plan.mode === 'delivery' ? useAppStore.getState().deliveries.find(item => item.route_id === routeId &&
        !item.operational_dismissed_at && !isCancelledSiteDelivery(item) && sameCustomerAddress(item.address_string, address)) : undefined;
      const stopGroupId = neighbor ? neighbor.stop_group_id || `stop-${neighbor.id}-linked` : undefined;
      const now = new Date().toISOString();
      const order = buildInboxDelivery(draft, {
        mode: plan.mode, routeId, customerId, now, stopGroupId,
        revision: 'bot-v1-' + crypto.randomUUID(), manualId: createManualDeliveryId(),
      });
      const attempt = recovery.reserve([order], null, { dayKey: draft.dayKey, id: draft.id, createdAt: draft.createdAt, source: draft.source });
      attempted = true;
      // iFood usa sempre a gravação em lote, como no formulário.
      if (origin === 'ifood') await useAppStore.getState().addDeliveries([order]);
      else await useAppStore.getState().addDelivery(order);
      if (!recovery.accountCurrent()) return fail('A conta mudou durante o envio');
      recovery.confirm(attempt);
      if (neighbor && !neighbor.stop_group_id && stopGroupId) void useAppStore.getState().updateDelivery(neighbor.id, { stop_group_id: stopGroupId }).catch(() => undefined);
      return { id, label, ok: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      const known = deliveryRegistrationBusinessFeedback(message, draftOrigin(draft));
      return fail(known?.title ?? (attempted ? 'Sem confirmação do servidor. Confira a tentativa antes de repetir' : message || 'Não foi possível preparar o pedido'));
    }
  }

  async function launch(day: string, orders: readonly { id: string; routeId: string; dayKey?: string }[]): Promise<InboxBatchResult[]> {
    if (flight.current) return [];
    flight.current = true;
    const results: InboxBatchResult[] = [];
    try {
      setProgress({ done: 0, total: orders.length });
      for (const order of orders) {
        results.push(await launchOne(order.dayKey || day, order.id, order.routeId));
        setProgress({ done: results.length, total: orders.length });
        onStep();
      }
      return results;
    } finally {
      flight.current = false;
      setProgress(null);
    }
  }

  return { launch, progress, uncertain, recovery };
}

