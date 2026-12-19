'use client';

import { useEffect, useRef } from 'react';
import { toast } from '@/lib/operational-toast';
import { useAppStore } from '@/store/useAppStore';
import { planBeverageAutoDeductions } from '@/lib/stock-beverage-auto';

/** EI01 — aplica a baixa/reversão de bebidas derivada do estado efetivado dos pedidos.
 *  Usa addStockMovement (transação, id determinístico): reprocessar ou dois aparelhos não duplicam.
 *  Saldo insuficiente → alerta explícito, sem bloquear o app nem a efetivação do pedido. */
export function BeverageAutoDeduction() {
  const uid = useAppStore(s => s.user?.uid);
  const deliveries = useAppStore(s => s.deliveries);
  const products = useAppStore(s => s.stockProducts);
  const movements = useAppStore(s => s.stockMovements);
  const running = useRef(false);
  const alerted = useRef(new Set<string>());
  const tick = useRef(0);

  useEffect(() => {
    if (!uid || !products.length || running.current) return;
    const drafts = planBeverageAutoDeductions(deliveries, products, movements).filter(d => !alerted.current.has(d.id));
    if (!drafts.length) return;
    running.current = true;
    void (async () => {
      try {
        for (const draft of drafts) {
          try {
            await useAppStore.getState().addStockMovement(draft as never);
          } catch (error) {
            const message = error instanceof Error ? error.message : '';
            if (/Saldo insuficiente|Não há saldo|pequena demais/.test(message)) {
              alerted.current.add(draft.id);
              toast.error(`Baixa automática de ${draft.product_name} não aplicada: ${message}`);
            } else break; // sem conexão/conflito: tenta de novo na próxima mudança ou ao reconectar
          }
        }
      } finally {
        running.current = false;
        tick.current += 1;
      }
    })();
  }, [uid, deliveries, products, movements]);

  useEffect(() => {
    const retry = () => useAppStore.setState(state => ({ stockMovements: [...state.stockMovements] }));
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, []);
  return null;
}
