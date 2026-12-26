'use client';

import { ChevronRight, ListOrdered, Undo2 } from 'lucide-react';
import type { Delivery, Route } from '@/types';
import { useAppStore } from '@/store/useAppStore';
import { useOptimizedDeliveries } from '@/hooks/useOptimizedDeliveries';
import { useRouteOrganizer } from '@/hooks/useRouteOrganizer';

/** RT-GO5: os Detalhes da rota usam a mesma organização do Início. */
export function RouteOrganizeEntry({ route, deliveries }: { route: Route; deliveries: Delivery[] }) {
  const customers = useAppStore((state) => state.customers);
  const getCustomerById = useAppStore((state) => state.getCustomerById);
  const { pendingDeliveries, pendingStopGroups } = useOptimizedDeliveries(deliveries, getCustomerById, customers);
  const organizer = useRouteOrganizer(route, pendingDeliveries, pendingStopGroups);
  if (route.status !== 'aberta' || pendingStopGroups.length < 2) return organizer.sheet;
  return <>
    <button type="button" onClick={organizer.openManual} disabled={organizer.busy} className="mb-2 flex min-h-16 w-full items-center gap-3 border-y border-zinc-800 py-2 text-left disabled:opacity-50">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-sky-500/10 text-sky-300"><ListOrdered size={19} aria-hidden="true" /></span>
      <span className="min-w-0 flex-1"><strong className="block text-sm font-black text-zinc-100">Organizar entregas</strong><small className="block text-[11px] text-zinc-400">Manual ou com Ligeiro</small></span>
      <ChevronRight size={16} className="shrink-0 text-zinc-500" aria-hidden="true" />
    </button>
    {organizer.canUndo && <button type="button" onClick={organizer.undo} className="mb-2 flex min-h-11 items-center gap-2 text-xs font-black text-amber-300"><Undo2 size={14} aria-hidden="true" />Desfazer organização</button>}
    {organizer.sheet}
  </>;
}
