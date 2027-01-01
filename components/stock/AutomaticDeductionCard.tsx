'use client';
import { CircleCheck, Package } from 'lucide-react';
import { LigeiroNote } from '@/components/assistant/LigeiroNote';
import { isBeverageAutoReceipt } from '@/lib/stock-beverage-reconciliation';
import { formatStockQuantity } from '@/lib/stock-quantity';
import type { StockMovement, StockProduct } from '@/types';

/** V15 — a última venda que baixou sozinha, com o saldo antes e depois.
 *  Só aparece enquanto ela for o movimento mais recente: depois disso o "saldo atual" seria outro. */
export const showsAutomaticDeduction = (product: StockProduct, latest?: StockMovement) =>
  Boolean(latest && latest.type === 'saida' && isBeverageAutoReceipt(latest) && latest.balance_after === product.current_quantity);

export function AutomaticDeductionCard({ product, latest, onCheck }: { product: StockProduct; latest?: StockMovement; onCheck: () => void }) {
  if (!latest || !showsAutomaticDeduction(product, latest)) return null;
  const negative = latest.balance_after < 0;
  const columns = [
    { label: 'Saldo anterior', value: formatStockQuantity(latest.balance_before, product.unit), tone: 'text-zinc-100' },
    { label: 'Venda', value: '−' + formatStockQuantity(latest.quantity, product.unit), tone: 'text-zinc-100' },
    { label: 'Saldo atual', value: formatStockQuantity(latest.balance_after, product.unit), tone: negative ? 'text-amber-300' : 'text-emerald-300' },
  ];
  return (
    <section aria-label="Baixa automática" className="mt-3 rounded-[24px] bg-zinc-900/70 p-4">
      <p className="flex items-center gap-2 text-sm font-black text-zinc-100"><Package size={17} className="text-emerald-300" aria-hidden="true" />Movimentação automática</p>
      <dl className="mt-3 grid grid-cols-3 gap-2 border-y border-white/[.07] py-3 text-center">
        {columns.map(column => <div key={column.label} className="min-w-0"><dt className="text-[11px] text-zinc-400">{column.label}</dt><dd className={'mt-1 break-words text-lg font-black tabular-nums ' + column.tone}>{column.value}</dd></div>)}
      </dl>
      <p className="mt-3 flex items-start gap-2 text-xs text-zinc-400"><CircleCheck size={16} className="shrink-0 text-emerald-300" aria-hidden="true" /><span><strong className="block text-zinc-100">Baixa registrada</strong>A venda está no histórico de movimentações.</span></p>
      {negative && <LigeiroNote domain="estoque" text="O saldo registrado está negativo. Confira a quantidade física para reconciliar o estoque." action="Conferir estoque" onAction={onCheck} />}
    </section>
  );
}
