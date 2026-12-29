'use client';

import { useEffect, useRef } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { planBeverageAutoDeductions } from '@/lib/stock-beverage-auto';

/** EI01 — aplica a baixa/reversão de bebidas derivada do estado efetivado dos pedidos.
 *  Usa addStockMovement (transação, id determinístico): reprocessar ou dois aparelhos não duplicam.
 *  Falta de saldo não impede a baixa (E13); a divergência aparece nas pendências, sem aviso repetido (E15).
 *  Falha de gravação continua registrada pelo recibo de sincronização e é tentada de novo. */
/** Nova referência de lista para reexecutar o planejamento puro (sem gravar nada). */
const reevaluate = () => useAppStore.setState(state => ({ stockMovements: [...state.stockMovements] }));

export function BeverageAutoDeduction() {
  const uid = useAppStore(s => s.user?.uid);
  const deliveries = useAppStore(s => s.deliveries);
  const products = useAppStore(s => s.stockProducts);
  const movements = useAppStore(s => s.stockMovements);
  const running = useRef(false);
  const pending = useRef(false); // mudança chegou durante uma execução: reavaliar ao terminar

  useEffect(() => {
    if (!uid || !products.length) return;
    if (running.current) { pending.current = true; return; }
    const drafts = planBeverageAutoDeductions(deliveries, products, movements);
    if (!drafts.length) return;
    running.current = true;
    void (async () => {
      try {
        for (const draft of drafts) {
          try {
            await useAppStore.getState().addStockMovement(draft as never);
          } catch (error) {
            // Um produto com quantidade impossível não segura os demais; sem conexão/conflito, tenta de novo depois.
            if (!(error instanceof Error && /pequena demais/.test(error.message))) break;
          }
        }
      } finally {
        running.current = false;
        if (pending.current) { pending.current = false; reevaluate(); }
      }
    })();
  }, [uid, deliveries, products, movements]);

  useEffect(() => {
    window.addEventListener('online', reevaluate);
    return () => window.removeEventListener('online', reevaluate);
  }, []);
  return null;
}
