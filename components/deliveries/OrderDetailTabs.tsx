'use client';

import type { ReactNode } from 'react';

export type OrderDetailTab = 'pedido' | 'cliente' | 'mensagens';

const labels: Record<OrderDetailTab, string> = { pedido: 'Pedido', cliente: 'Cliente', mensagens: 'Mensagens' };

/** Abas do detalhe do pedido (EN14 / E01-D03). Nenhum painel é desmontado: o estado dos formulários persiste. */
export function OrderDetailTabBar({ value, onChange, available, attention }: {
  value: OrderDetailTab;
  onChange: (tab: OrderDetailTab) => void;
  available: readonly OrderDetailTab[];
  /** Abas com pendência crítica recebem indicador, mesmo fora de foco. */
  attention?: readonly OrderDetailTab[];
}) {
  return (
    <div role="tablist" aria-label="Seções do pedido" className="flex gap-1.5">
      {available.map(tab => (
        <button
          key={tab}
          type="button"
          role="tab"
          id={`order-tab-${tab}`}
          aria-selected={value === tab}
          aria-controls={`order-pane-${tab}`}
          onClick={() => onChange(tab)}
          className={`relative min-h-11 rounded-full px-4 text-sm font-bold transition-colors ${value === tab ? 'bg-zinc-800 text-zinc-50' : 'text-zinc-500 hover:text-zinc-300'}`}
        >
          {labels[tab]}
          {attention?.includes(tab) && value !== tab && (
            <span aria-label="Pendência" className="absolute right-2 top-2 h-2 w-2 rounded-full bg-amber-400" />
          )}
        </button>
      ))}
    </div>
  );
}

export function OrderDetailPane({ tab, active, children }: { tab: OrderDetailTab; active: OrderDetailTab; children: ReactNode }) {
  return (
    <div role="tabpanel" id={`order-pane-${tab}`} aria-labelledby={`order-tab-${tab}`} hidden={active !== tab} className={active === tab ? 'contents' : undefined}>
      {children}
    </div>
  );
}
