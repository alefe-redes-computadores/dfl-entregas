'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from '@/lib/operational-toast';
import { useAppStore } from '@/store/useAppStore';
import { PageHeader } from '@/components/layout/PageHeader';
import { LigeiroNote } from '@/components/assistant/LigeiroNote';
import { PremiumButton, PremiumCard, PremiumEmptyState } from '@/components/ui/premium';
import { validPhysicalCount } from '@/lib/operation/stockCountDraft';
import { formatStockQuantity, parseStockQuantityInput } from '@/lib/stock-quantity';
import { isBeverageAutoReceipt } from '@/lib/stock-beverage-reconciliation';

/** E16/V23 — conferência física de um produto divergente. Grava uma contagem (autoridade já existente):
 *  o histórico de vendas, compras e movimentações não é reescrito. */
function Content() {
  const router = useRouter();
  const id = useSearchParams().get('id') || '';
  const product = useAppStore(s => s.stockProducts.find(p => p.id === id));
  const movements = useAppStore(s => s.stockMovements);
  const count = useAppStore(s => s.countStockProducts);
  const [raw, setRaw] = useState('');
  const [busy, setBusy] = useState(false);

  if (!product) return <div className="pb-28"><PageHeader title="Reconciliar estoque" subtitle="Gestão de estoque" to="/estoque" /><PremiumEmptyState title="Produto não encontrado." /></div>;

  const valid = validPhysicalCount(raw);
  const physical = valid ? parseStockQuantityInput(raw) : null;
  const delta = physical === null ? null : Number((physical - product.current_quantity).toFixed(4));
  const negative = product.current_quantity < 0;
  const safeTime = (value?: string) => { const parsed = Date.parse(value || ''); return Number.isFinite(parsed) ? parsed : 0; };
  const origin = movements
    .filter(m => m.product_id === product.id && isBeverageAutoReceipt(m) && m.type === 'saida' && (m.balance_after ?? 0) < 0)
    .sort((a, b) => safeTime(b.occurred_at) - safeTime(a.occurred_at))[0];
  const originOrders = (origin?.source_delivery_ids ?? []).filter(Boolean);
  const originOrder = originOrders[0];
  const originDate = origin && safeTime(origin.occurred_at) > 0
    ? new Date(safeTime(origin.occurred_at)).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
    : null;

  const confirm = async () => {
    if (busy || physical === null) return;
    setBusy(true);
    try {
      await count([{ product_id: product.id, quantity: physical, expected_quantity: product.current_quantity, reason: negative ? 'Reconciliação de saldo negativo' : 'Reconciliação por conferência física' }]);
      toast.success('Estoque reconciliado.');
      router.replace(`/estoque/detalhes?id=${encodeURIComponent(product.id)}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível reconciliar.');
    } finally { setBusy(false); }
  };

  return <div className="space-y-4 pb-28">
    <PageHeader title="Reconciliar estoque" subtitle="Gestão de estoque" to={`/estoque/detalhes?id=${encodeURIComponent(product.id)}`} />
    <div className="flex items-center justify-between gap-3">
      <p className="min-w-0"><span className="block break-words text-lg font-bold text-zinc-50">{product.name}</span><span className="text-xs text-zinc-400">{product.category || 'Sem categoria'}</span></p>
      <p className={`shrink-0 text-xl font-bold tabular-nums ${negative ? 'text-amber-300' : 'text-zinc-100'}`}>{formatStockQuantity(product.current_quantity, product.unit)}</p>
    </div>
    <LigeiroNote domain="estoque" text={negative ? 'Uma venda foi registrada sem saldo suficiente. A movimentação foi preservada; confira a quantidade física para reconciliar.' : 'Confira a quantidade na prateleira. Só a diferença vira uma nova movimentação.'}
      action={originOrder ? 'Ver o pedido que deixou o saldo negativo' : undefined} onAction={originOrder ? () => router.push(`/entregas/details?id=${encodeURIComponent(originOrder)}`) : undefined} />
    {negative && origin && <PremiumCard className="space-y-2 p-4">
      <p className="text-xs font-bold text-zinc-200">Origem da divergência</p>
      <p className="text-xs text-zinc-400">
        {originDate ? `${originDate} · ` : ''}Baixa de <span className="font-bold tabular-nums text-zinc-200">{formatStockQuantity(origin.quantity, product.unit)}</span>
        {typeof origin.balance_after === 'number' ? <> · saldo após a baixa: <span className="font-bold tabular-nums text-amber-300">{formatStockQuantity(origin.balance_after, product.unit)}</span></> : null}
      </p>
      {originOrders.length > 1 && <div className="flex flex-wrap gap-2 pt-1">
        {originOrders.map((orderId, idx) => <button key={`${orderId}-${idx}`} type="button" onClick={() => router.push(`/entregas/details?id=${encodeURIComponent(orderId)}`)}
          className="rounded-full border border-white/10 px-3 py-1 text-xs font-semibold text-zinc-200 hover:border-amber-300/40">Pedido {orderId.slice(-8).toUpperCase()}</button>)}
      </div>}
    </PremiumCard>}
    <PremiumCard className="space-y-3 p-4">
      <label className="block text-xs text-zinc-400">Quantidade física conferida ({product.unit})
        <input inputMode="decimal" value={raw} placeholder="–" onChange={e => setRaw(e.target.value.slice(0, 24))} aria-invalid={raw !== '' && !valid}
          className="mt-2 h-12 w-full rounded-full border border-zinc-700 bg-transparent px-5 text-base font-bold tabular-nums text-zinc-100 outline-none focus:border-emerald-400" /></label>
      {raw !== '' && !valid && <p role="alert" className="text-xs text-red-300">Quantidade inválida</p>}
      <p className="flex justify-between gap-3 border-t border-white/[.07] pt-3 text-sm"><span className="text-zinc-300">Ajuste necessário</span><span className={`font-bold tabular-nums ${delta === null ? 'text-zinc-500' : delta < 0 ? 'text-amber-300' : 'text-emerald-300'}`}>{delta === null ? '–' : `${delta > 0 ? '+' : ''}${formatStockQuantity(delta, product.unit)}`}</span></p>
      <p className="text-xs text-zinc-500">O histórico anterior é preservado.</p>
    </PremiumCard>
    <PremiumButton className="w-full" disabled={busy || physical === null} onClick={confirm}>{busy ? 'Salvando…' : 'Confirmar reconciliação'}</PremiumButton>
  </div>;
}

export default function ReconcileStock() {
  return <Suspense fallback={<p className="py-20 text-center text-zinc-500">Carregando...</p>}><Content /></Suspense>;
}
