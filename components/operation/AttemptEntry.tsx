'use client';
import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { DeliveryCard } from '@/components/home/DeliveryCard';
import { routeStartedAt } from '@/lib/operational-time';
import { pendingOperationalStopDeliveries } from '@/lib/delivery-stop-pending';
import { useAppStore } from '@/store/useAppStore';
import type { Delivery, Route } from '@/types';

/** Caminho para "não consegui entregar" fora do Início; usa o mesmo registro do cartão da parada. */
export function AttemptEntry({ route, deliveries }: { route: Route; deliveries: Delivery[] }) {
  const [open, setOpen] = useState(false);
  const customer = useAppStore(state => state.getCustomerById(deliveries[0]?.customer_id || ''));
  const pending = pendingOperationalStopDeliveries(deliveries);
  if (route.status !== 'aberta' || !routeStartedAt(route) || !pending.length || pending[0].completed) return null;
  return <>
    <button type="button" onClick={() => setOpen(true)} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-amber-500/25 bg-amber-500/[.07] px-3 text-xs font-bold text-amber-200">
      <AlertTriangle size={14} /> Não consegui entregar
    </button>
    {open && <DeliveryCard attemptOnly={{ onClose: () => setOpen(false) }} delivery={pending[0]} stopDeliveries={deliveries} customer={customer} route={route} />}
  </>;
}
