'use client';
import { useMemo } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { navigationDestinationPoint } from '@/lib/maps';
import { deliveryPoint } from '@/lib/route-intelligence';
import { storedOriginPoint } from '@/lib/store-origin';
import { routeInsertions } from '@/lib/operation/route-cost';
import type { Route } from '@/types';

/** L05: o mesmo cálculo no lançamento e na edição. */
export function useRouteInsertions(routes: readonly Route[], address: string, mapsLink: string, ignoreDeliveryId?: string) {
  const deliveries = useAppStore(state => state.deliveries);
  const customers = useAppStore(state => state.customers);
  const settings = useAppStore(state => state.storeSettings);
  return useMemo(() => {
    const byId = new Map(customers.map(customer => [customer.id, customer]));
    return routeInsertions({
      origin: storedOriginPoint(settings), destination: { point: navigationDestinationPoint(mapsLink), address },
      routes, deliveries, ignoreDeliveryId, pointOf: delivery => deliveryPoint(delivery, byId.get(delivery.customer_id)),
    });
  }, [routes, deliveries, customers, settings, address, mapsLink, ignoreDeliveryId]);
}
