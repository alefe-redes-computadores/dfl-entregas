'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import type { Delivery, Route } from '@/types';
import { CERTAINTY_LABEL, cashCertainty } from '@/lib/operation/cash-certainty';
import { dateKey } from '@/lib/operational-time';
import { useAppStore } from '@/store/useAppStore';

const TONE = { pix_confirmed: 'text-emerald-300', on_route: 'text-sky-300', delivered_open: 'text-amber-300', awaiting: 'text-amber-300' } as const;

/** L14: camadas lado a lado, sem total somado. Camada vazia não aparece. */
export function CashCertainty({ routes, deliveries }: { routes: Route[]; deliveries: Delivery[] }) {
  const privateMode = useAppStore(state => state.isPrivacyMode);
  const layers = useMemo(() => cashCertainty(deliveries, routes, dateKey(new Date())), [deliveries, routes]);
  if (!layers.length) return null;
  const money = (cents: number) => privateMode ? 'R$ •••' : (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  return (
    <div data-dfl-cash-certainty="true" aria-label="Dinheiro de hoje por certeza" className="mb-2 border-b border-zinc-800/70 px-1 pb-2">
      <p className="text-xs font-black text-zinc-100">Hoje, por certeza</p>
      {layers.map(layer => <details key={layer.id} className="group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-xs">
          <span className="flex min-w-0 items-center gap-1 text-zinc-400"><ChevronDown size={13} className="shrink-0 transition-transform group-open:rotate-180" />{CERTAINTY_LABEL[layer.id]} · {layer.orders.length}</span>
          <strong className={`shrink-0 tabular-nums ${TONE[layer.id]}`}>{money(layer.cents)}</strong>
        </summary>
        <ul className="pb-1 pl-4">
          {layer.orders.map((order, index) => <li key={`${order.id}-${index}`}><Link href={`/entregas/details?id=${encodeURIComponent(order.id)}`} className="flex min-h-11 items-center justify-between gap-3 text-[11px] text-zinc-300"><span className="min-w-0 truncate">{order.name}</span><span className="shrink-0 tabular-nums">{money(order.cents)}</span></Link></li>)}
        </ul>
      </details>)}
    </div>
  );
}
