// hooks/useStoreDashboard.ts
'use client';

import { useMemo } from 'react';
import { useAppStore } from '@/store/useAppStore';
import {
  dateKey,
  deliveryDate,
  routeDate,
} from '@/lib/operational-time';
import type { Delivery, Route } from '@/types';
import { operationalRouteIndex, orderOperationalDate, ordersForContext } from '@/lib/operation/contextual-orders';
import { routeOperationalDateKey } from '@/lib/operational-time';
import { isDeliveryFulfillment } from '@/lib/delivery-mode';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { deriveDeliveryPaymentState, deliveryEconomicValue } from '@/lib/delivery-finance';

export interface StoreDashboardData {
  selectedDate: Date;
  selectedDateKey: string;
  setSelectedDateKey: (key: string) => void;
  goToPreviousDay: () => void;
  goToNextDay: () => void;
  formattedDateLabel: string;

  selectedDateOrderCount: number;
  selectedDateOrders: Delivery[];
  selectedDateAllOrders: Delivery[];
  selectedDateDeliveries: Delivery[];
  selectedDateRoutes: Route[];
  datesWithOperation: Set<string>;

  totalEntregas: number;
  completedDeliveries: number;
  pendingDeliveries: number;

  faturamentoTotal: number;
  receivedTotal: number;
  pendingTotal: number;
  platformTotal: number;
  ticketMedio: number;

  revenueByMethod: Record<string, number>;

  routesSummary: Array<{
    name: string;
    motoboy: string;
    status: Route['status'];
    deliveries: Delivery[];
  }>;
}

export function useStoreDashboard(): StoreDashboardData {
  const deliveries = useAppStore((state) => state.deliveries);
  const routes = useAppStore((state) => state.routes);

  /*
   * Home, Loja e modais passam a compartilhar a MESMA data operacional.
   * Antes a Loja mantinha um useState próprio enquanto a Home usava Zustand.
   */
  const selectedDate = useAppStore((state) => state.selectedDate);
  const setSelectedDate = useAppStore((state) => state.setSelectedDate);
  const goToPreviousDay = useAppStore(
    (state) => state.goToPreviousDay,
  );
  const goToNextDay = useAppStore(
    (state) => state.goToNextDay,
  );

  const selectedDateKey = dateKey(selectedDate);

  const operation = useMemo(() => {
    const index=operationalRouteIndex(routes);
    const selectedDateRoutes=[...index.values()].filter(r=>routeOperationalDateKey(r)===selectedDateKey);
    const datesWithOperation=new Set([...index.values()].map(routeOperationalDateKey).filter(Boolean));
    for(const delivery of deliveries){const key=orderOperationalDate(delivery,index);if(key)datesWithOperation.add(key);}
    const selectedDateAllOrders=ordersForContext(deliveries,index,selectedDateKey);
    const selectedDateOrderCount=selectedDateAllOrders.length;
    const selectedDateOrders=selectedDateAllOrders.filter(d=>!isCancelledSiteDelivery(d));
    const selectedDateDeliveries=selectedDateOrders.filter(isDeliveryFulfillment);

    let completedDeliveries = 0;
    let faturamentoTotal = 0;
    let receivedTotal = 0;
    let platformTotal=0;

    const revenueByMethod: Record<string, number> = {};

    for (const delivery of selectedDateDeliveries) {
      if (delivery.completed) completedDeliveries += 1;
    }

    for (const order of selectedDateOrders) {
      if (isCancelledSiteDelivery(order)) continue;
      const value = deliveryEconomicValue(order);

      faturamentoTotal += value;

      // Entrega concluída é fato logístico, NÃO confirmação financeira.
      const payment=deriveDeliveryPaymentState(order);
      if (payment === 'paid') receivedTotal += value;
      else if(payment==='platform_managed')platformTotal+=value;

      const method = payment==='platform_managed'?'platform':order.payment_method||'unknown';
      revenueByMethod[method] =
        (revenueByMethod[method] || 0) + value;
    }

    const deliveriesByRoute = new Map<string, Delivery[]>();

    for (const delivery of selectedDateDeliveries) {
      if (!delivery.route_id) continue;

      const bucket =
        deliveriesByRoute.get(delivery.route_id) || [];

      bucket.push(delivery);
      deliveriesByRoute.set(delivery.route_id, bucket);
    }

    const routesSummary = selectedDateRoutes.map((route) => ({
      name: route.name,
      motoboy: route.motoboy_name,
      status: route.status,
      deliveries: deliveriesByRoute.get(route.id) || [],
    }));

    const totalEntregas = selectedDateDeliveries.length;
    const pendingDeliveries = Math.max(
      0,
      totalEntregas - completedDeliveries,
    );

    const pendingTotal = Math.max(
      0,
      faturamentoTotal - receivedTotal - platformTotal,
    );

    const validOrderCount = selectedDateOrders.filter((order) => !isCancelledSiteDelivery(order)).length;
    const ticketMedio = validOrderCount
      ? faturamentoTotal / validOrderCount
      : 0;

    return {
      selectedDateOrderCount,
      selectedDateOrders,
      selectedDateAllOrders,
      selectedDateRoutes,
      selectedDateDeliveries,
      datesWithOperation,
      totalEntregas,
      completedDeliveries,
      pendingDeliveries,
      faturamentoTotal,
      receivedTotal,
      pendingTotal,
      platformTotal,
      ticketMedio,
      revenueByMethod,
      routesSummary,
    };
  }, [deliveries, routes, selectedDateKey]);

  const formattedDateLabel =
    selectedDateKey === dateKey(new Date())
      ? 'Hoje'
      : selectedDate.toLocaleDateString('pt-BR', {
          timeZone: 'America/Sao_Paulo',
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        });

  return {
    selectedDate,
    selectedDateKey,

    setSelectedDateKey: (key) => {
      setSelectedDate(
        new Date(`${key}T12:00:00-03:00`),
      );
    },

    goToPreviousDay,
    goToNextDay,
    formattedDateLabel,

    ...operation,
  };
}
