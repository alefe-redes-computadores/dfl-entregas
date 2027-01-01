'use client';

import { useEffect, useState } from 'react';
import type { Delivery } from '@/types';
import { useAppStore } from '@/store/useAppStore';
import { resolveDestination } from '@/lib/operation/destination-authority';
import { GEO_EVIDENCE_EVENT, geoEvidence, geoKey } from '@/lib/operation/geo-evidence';
import { geocodeAddressDetailed } from '@/lib/store-geocoding';
import { isDeliveryFulfillment } from '@/lib/delivery-mode';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';

/** Teto por abertura do aplicativo: protege a cota do serviço de mapas. */
const SESSION_LIMIT = 40;
const attempted = new Set<string>();

/** Versão que muda quando um diagnóstico novo é gravado, para as telas se atualizarem. */
export function useGeoEvidenceVersion() {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const bump = () => setVersion(value => value + 1);
    window.addEventListener(GEO_EVIDENCE_EVENT, bump);
    return () => window.removeEventListener(GEO_EVIDENCE_EVENT, bump);
  }, []);
  return version;
}

/**
 * AD13: confere o endereço quando o pedido entra, de qualquer origem, sem travar o cadastro.
 * Um por vez, só para pedido em andamento sem localização salva. Falha de serviço não vira diagnóstico.
 */
export function useDestinationEvaluation(deliveries: readonly Delivery[]) {
  const getCustomerById = useAppStore(state => state.getCustomerById);
  useEffect(() => {
    const queue = deliveries.flatMap(delivery => {
      if (delivery.completed || isCancelledSiteDelivery(delivery) || !isDeliveryFulfillment(delivery)) return [];
      const address = String(delivery.address_string || '').trim(), key = geoKey(address);
      if (!key || attempted.has(key) || geoEvidence(address)) return [];
      const state = resolveDestination(delivery, delivery.customer_id ? getCustomerById(delivery.customer_id) : undefined).state;
      return state === 'search' ? [{ key, address }] : [];
    });
    if (!queue.length) return;
    let alive = true;
    void (async () => {
      for (const item of queue) {
        if (!alive || !navigator.onLine || attempted.size >= SESSION_LIMIT) return;
        if (attempted.has(item.key)) continue;
        attempted.add(item.key);
        try { await geocodeAddressDetailed(item.address); } catch { /* o diagnóstico, quando houver, já foi gravado */ }
      }
    })();
    return () => { alive = false; };
  }, [deliveries, getCustomerById]);
}
