'use client';
import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, PackageCheck, ShoppingBag } from 'lucide-react';
import { pendingStockPurchases, stockPostingHref } from '@/lib/operation/stock-pending-entries';
import { money, supplyDate, supplyTotal } from '@/lib/stock-supply';
import type { StockSupply } from '@/types';

/** Desenhos 03/04: pendências de estoque de qualquer mês, num quadro só, recolhidas até o toque. */
export function PendingStockPurchases({ supplies, open: openPurchase }: { supplies: StockSupply[]; open: (href: string) => void }) {
  const pending = useMemo(() => pendingStockPurchases(supplies), [supplies]);
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(8);
  if (!pending.length) return null;
  const count = pending.length;
  return <section data-unposted-purchases aria-label="Compras aguardando estoque" className="rounded-2xl border border-amber-500/25 bg-amber-500/[.05]">
    <button type="button" aria-expanded={open} onClick={() => setOpen(value => !value)} className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left">
      <PackageCheck size={20} className="shrink-0 text-amber-300" aria-hidden="true" />
      <span className="min-w-0 flex-1"><span className="block text-xs font-semibold text-amber-300">Aguardando estoque</span><span className="block text-lg font-bold text-zinc-100">{count} {count === 1 ? 'compra' : 'compras'}</span></span>
      <ChevronDown size={18} className={`shrink-0 text-amber-300 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
    </button>
    {open && <ul className="space-y-2 px-3 pb-3">
      {pending.slice(0, shown).map(({ supply, note }) => <li key={supply.id} className="rounded-xl bg-zinc-900/80">
        <button type="button" onClick={() => openPurchase(stockPostingHref(supply.id))} className="block w-full p-3 text-left">
          <span className="flex items-start gap-3">
            <ShoppingBag size={17} className="mt-0.5 shrink-0 text-amber-300" aria-hidden="true" />
            <span className="min-w-0 flex-1"><span className="block break-words text-sm font-bold text-zinc-100">{supply.supplier || 'Compra sem fornecedor'}</span><span className="mt-0.5 block text-xs text-zinc-500">{supplyDate(supply).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long' })}</span></span>
            <span className="shrink-0 text-sm font-bold text-zinc-100">{money(supplyTotal(supply))}</span>
          </span>
          <span className="mt-3 flex min-h-6 items-center justify-between gap-2 border-t border-white/[.07] pt-2 text-xs"><span className="min-w-0 text-amber-300">{note}</span><span className="flex shrink-0 items-center gap-1 font-bold text-emerald-300">Conferir compra<ChevronRight size={14} aria-hidden="true" /></span></span>
        </button>
      </li>)}
      {count > shown && <li><button type="button" onClick={() => setShown(value => value + 20)} className="min-h-11 w-full text-xs font-bold text-amber-200">Mostrar mais {Math.min(20, count - shown)}</button></li>}
    </ul>}
  </section>;
}
