'use client';

import { useEffect, useRef } from 'react';
import { toast } from '@/lib/operational-toast';
import { useAppStore } from '@/store/useAppStore';
import { planBeverageAutoDeductions } from '@/lib/stock-beverage-auto';

/** EI01 — aplica a baixa/reversão de bebidas derivada do estado efetivado dos pedidos.
 *  Usa addStockMovement (transação, id determinístico): reprocessar ou dois aparelhos não duplicam.
 *  Saldo insuficiente → alerta explícito, sem bloquear o app nem a efetivação do pedido. */
/** Nova referência de lista para reexecutar o planejamento puro (sem gravar nada). */
const reevaluate = () => useAppStore.setState(state => ({ stockMovements: [...state.stockMovements] }));

export function BeverageAutoDeduction() {
  const uid = useAppStore(s => s.user?.uid);
  const deliveries = useAppStore(s => s.deliveries);
  const products = useAppStore(s => s.stockProducts);
  const movements = useAppStore(s => s.stockMovements);
  const running = useRef(false);
  const pending = useRef(false); // mudança chegou durante uma execução: reavaliar ao terminar
  const alerted = useRef(new Map<string, number | undefined>()); // id -> saldo no momento do alerta

  useEffect(() => {
    if (!uid || !products.length) return;
    if (running.current) { pending.current = true; return; }
    const drafts = planBeverageAutoDeductions(deliveries, products, movements).filter(d => {
      // Saldo insuficiente: não insiste nem repete o alerta até o saldo do produto mudar (ex.: compra recebida).
      if (!alerted.current.has(d.id)) return true;
      return alerted.current.get(d.id) !== products.find(p => p.id === d.product_id)?.current_quantity;
    });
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
              alerted.current.set(draft.id, useAppStore.getState().stockProducts.find(p => p.id === draft.product_id)?.current_quantity);
              toast.error(`Baixa automática de ${draft.product_name} não aplicada: ${message}`);
            } else break; // sem conexão/conflito: tenta de novo na próxima mudança ou ao reconectar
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
