'use client';

import { useEffect } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAppStore } from '@/store/useAppStore';
import { markUnreadSiteOrders, readUnreadSiteOrderIds } from '@/lib/site-order-inbox';
import { notifyNewSiteOrder } from '@/lib/native/notifications';
import { shouldAlertSiteOrderNow } from '@/lib/operation/site-order-alert-policy';
import type { Delivery } from '@/types';

export function SiteOrderNotificationWatcher() {
  // UID primitivo evita reassinar o listener quando o objeto User muda sem troca de conta.
  const uid = useAppStore((state) => state.user?.uid);
  const authLoaded = useAppStore((state) => state.authLoaded);
  const hasHydrated = useAppStore((state) => state.hasHydrated);

  useEffect(() => {
    if (!uid || !authLoaded || !hasHydrated) return;

    const mountedAt = new Date(Date.now() - 5_000).toISOString();
    const seen = new Set<string>(); // servidor: evento já avaliado
    const observed = new Set<string>(); // badge: observação local não é confirmação
    const cacheIntroduced = new Set<string>();
    let cacheWasSeen = false;

    return onSnapshot(
      query(collection(db, 'deliveries'), where('updated_at', '>', mountedAt)),
      { includeMetadataChanges: true },
      (snapshot) => {
        // Um callback antigo de outra conta jamais cria alerta na sessão atual.
        if (useAppStore.getState().user?.uid !== uid) return;
        // Uma leitura local e um índice de clientes por lote. O listener continua
        // único, mas um lote grande do Site deixa de fazer trabalho N x M.
        const unreadBefore = new Set(readUnreadSiteOrderIds());
        const state = useAppStore.getState();
        let customerById: Map<string, (typeof state.customers)[number]> | undefined;
        const newUnreadIds: string[] = [];
        const notifications: Array<{ id: string; customerName?: string }> = [];

        // Na passagem cache -> servidor pode não haver alterações de conteúdo.
        // Reavaliar a coleção estreita apenas nessa transição, não a cada evento.
        const changes = !snapshot.metadata.fromCache && cacheWasSeen
          ? snapshot.docs.map(doc => ({ type: 'modified' as const, doc }))
          : snapshot.docChanges({ includeMetadataChanges: true });
        cacheWasSeen = snapshot.metadata.fromCache;
        for (const change of changes) {
          if (change.type === 'removed' || change.doc.metadata?.hasPendingWrites) continue;
          const delivery = change.doc.data() as Delivery;
          const id = delivery.id || change.doc.id;
          const pending = (delivery.site_order_status || '')
            .trim()
            .toLocaleLowerCase('pt-BR') === 'pendente';

          if (delivery.source_system !== 'dfl_site' || !pending) { cacheIntroduced.delete(id); continue; }
          if (!observed.has(id)) {
            observed.add(id);
            if (!unreadBefore.has(id)) {
              newUnreadIds.push(id);
              if (snapshot.metadata.fromCache) cacheIntroduced.add(id);
            }
          }
          if (snapshot.metadata.fromCache || seen.has(id)) continue;
          seen.add(id);
          const introducedByCache = cacheIntroduced.delete(id);
          // Um badge gravado pelo cache desta sessão não prova que o alerta
          // ocorreu. Se o operador já leu esse badge, não gerar novo aviso.
          const eligible = introducedByCache ? unreadBefore.has(id) : !unreadBefore.has(id);
          if (eligible && !snapshot.metadata.fromCache && shouldAlertSiteOrderNow(delivery, Date.now())) {
            customerById ??= new Map(state.customers.map(item => [item.id, item]));
            notifications.push({ id, customerName: customerById.get(delivery.customer_id || '')?.name });
          }
        }

        if (newUnreadIds.length) markUnreadSiteOrders(newUnreadIds);
        for (const item of notifications) {
          void notifyNewSiteOrder(
            item.id,
            item.customerName,
            state.storeSettings.notificationPreferences,
          );
        }
      },
      (error) => console.warn('[SITE ORDER WATCHER] fallback initData preservado', error),
    );
  }, [authLoaded, hasHydrated, uid]);

  return null;
}
