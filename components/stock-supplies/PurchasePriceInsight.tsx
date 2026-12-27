'use client';
import { useState } from 'react';
import { ChevronDown, ChevronRight, Lightbulb, MinusCircle, TrendingDown, Zap } from 'lucide-react';
import { FilterSheet } from '@/components/ui/FilterSheet';
import { readPurchasePrice as read, summarizePurchasePrices, type PurchasePriceEntry } from '@/lib/purchase-price-insight';

export type { PurchasePriceEntry };

const brl = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** CP09–CP11: o Ligeiro interpreta os preços da compra; comparações e barras só sob demanda. */
export function PurchasePriceInsight({ entries }: { entries: PurchasePriceEntry[] }) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const { priced, comparable, below, potential, saved, summary } = summarizePurchasePrices(entries);
  if (!priced.length) return null;

  return <section aria-label="Análise de preços do Ligeiro" className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[.06] p-4">
    <p className="flex items-center justify-between gap-2 text-xs"><span className="flex items-center gap-1.5 font-semibold text-emerald-300"><Zap size={15} aria-hidden="true" />Ligeiro</span><span className="text-zinc-500">Análise da compra</span></p>
    <p className="mt-2 text-sm leading-relaxed text-zinc-200">{summary}</p>
    {comparable.length > 0 && <button type="button" onClick={() => setOpen(true)} className="mt-1 flex min-h-11 w-full items-center justify-between text-xs font-semibold text-emerald-300">Ver comparação de preços<ChevronRight size={16} aria-hidden="true" /></button>}
    {open && <FilterSheet title="Ligeiro" subtitle="Inteligência de compras" tone="emerald" closeLabel="Fechar comparação" headerIcon={<Zap size={20} />} onClose={() => setOpen(false)}>
      <div className="rounded-2xl bg-emerald-500/[.08] p-4">
        <p className="text-xs text-zinc-400">{saved >= 0.005 ? 'Economia identificada nesta compra' : 'Economia potencial nesta compra'}</p>
        <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-300">{brl(saved >= 0.005 ? saved : potential)}</p>
        <p className="mt-1 text-xs text-zinc-300">{saved >= 0.005 ? `Preço melhor que o de referência em ${below.map(item => item.entry.name).join(', ')}.` : potential >= 0.005 ? 'Outro fornecedor já teve preço menor para a mesma embalagem.' : 'Nenhuma economia comprovada pelo histórico.'}</p>
      </div>
      <h3 className="text-sm font-bold text-zinc-100">Comparação por produto</h3>
      <ul className="divide-y divide-white/[.07]">{priced.map(({ entry, info }) => {
        const rows = entry.comparison?.rows ?? [];
        const top = Math.max(...rows.map(row => row.unit), 0);
        const canOpen = rows.length > 1;
        const shown = expanded === entry.id;
        return <li key={entry.id} className="py-1">
          <button type="button" disabled={!canOpen} aria-expanded={canOpen ? shown : undefined} onClick={() => setExpanded(shown ? null : entry.id)} className="flex min-h-14 w-full items-center gap-3 py-2 text-left">
            {info.kind === 'abaixo' ? <TrendingDown size={18} className="shrink-0 text-emerald-300" aria-hidden="true" /> : <MinusCircle size={18} className={`shrink-0 ${info.kind === 'acima' ? 'text-amber-300' : 'text-zinc-500'}`} aria-hidden="true" />}
            <span className="min-w-0 flex-1"><span className="block break-words text-sm font-semibold text-zinc-100">{entry.name}</span><span className="block text-xs text-zinc-500">{info.kind === 'sem-historico' ? 'Sem histórico comparável' : info.kind === 'abaixo' ? `Preço atual: ${brl(entry.currentUnit)}` : info.kind === 'acima' ? 'Acima do histórico' : 'Sem economia identificada'}</span></span>
            {info.saved >= 0.005 && <span className="shrink-0 text-sm font-bold tabular-nums text-emerald-300">− {brl(info.saved)}</span>}
            {info.kind === 'acima' && <span className="shrink-0 text-sm font-bold tabular-nums text-amber-300">+ {brl(Math.max(info.above, info.potential))}</span>}
            {canOpen && <ChevronDown size={16} className={`shrink-0 text-zinc-500 ${shown ? 'rotate-180' : ''}`} aria-hidden="true" />}
          </button>
          {shown && <div className="pb-2 pl-8">
            <p className="text-xs font-semibold text-zinc-400">Comparação por fornecedor</p>
            <ul className="mt-1 space-y-2">{rows.map((row, index) => <li key={`${row.name}-${index}`} className="text-xs">
              <p className="flex justify-between gap-2"><span className={`min-w-0 break-words ${row.current ? 'font-bold text-zinc-100' : 'text-zinc-300'}`}>{row.current ? 'Compra atual' : row.name}{index === 0 && !row.current ? ' · menor' : ''}</span><span className="shrink-0 tabular-nums text-zinc-300">{brl(row.unit)}/un · {brl(row.total)}</span></p>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-zinc-800"><div className={`h-full rounded-full ${row.current ? 'bg-amber-400' : 'bg-emerald-500'}`} style={{ width: `${top > 0 ? Math.round(row.unit / top * 100) : 0}%` }} /></div>
            </li>)}</ul>
          </div>}
        </li>;
      })}</ul>
      <div className="rounded-2xl bg-emerald-500/[.06] p-3">
        <p className="flex items-center gap-2 text-sm font-semibold text-zinc-100"><Lightbulb size={16} className="shrink-0 text-emerald-300" aria-hidden="true" />Minha sugestão</p>
        <p className="mt-1 text-xs leading-relaxed text-zinc-300">Compare sempre por unidade na mesma embalagem e conversão. Antes de trocar de fornecedor, confirme disponibilidade e frete: preço antigo não garante o de hoje.</p>
      </div>
      <button type="button" onClick={() => setOpen(false)} className="min-h-12 w-full rounded-2xl bg-zinc-800 text-sm font-bold text-zinc-100">Voltar à compra</button>
    </FilterSheet>}
  </section>;
}
