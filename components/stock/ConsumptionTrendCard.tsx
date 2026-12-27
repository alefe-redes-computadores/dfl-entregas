'use client';
import { useState } from 'react';
import { ShoppingCart, Zap } from 'lucide-react';
import type { ConsumptionTrend } from '@/lib/stock-consumption-trend';

export function ConsumptionTrendCard({ trend, onOpenList }: { trend: ConsumptionTrend; onOpenList: () => void }) {
  const [explain, setExplain] = useState(false);
  const { product, weeks, growthPercent, estimatedDemand, suggested } = trend;
  const max = Math.max(...weeks, 1);
  const amount = (value: number) => `${value.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ${product.unit}`;
  return <section aria-label="Saída mais rápida" data-consumption-trend className="rounded-3xl border border-emerald-500/20 bg-emerald-500/[.07] p-4">
    <div className="flex items-center justify-between gap-2"><h2 className="flex items-center gap-2 text-xs font-semibold text-emerald-300"><Zap size={15} aria-hidden="true"/>Ligeiro</h2><span className="text-xs text-zinc-500">Últimas 4 semanas</span></div>
    <p className="mt-2 text-base font-bold text-zinc-100">{product.name} está saindo mais rápido</p>
    <p className="mt-1 text-xs leading-relaxed text-zinc-300">A saída das duas últimas semanas subiu {growthPercent}% sobre as duas anteriores. No ritmo da última semana, o saldo atual não cobre os próximos 7 dias.</p>
    <ol aria-label="Saídas por semana" className="mt-3 grid h-28 grid-cols-4 items-end gap-3">
      {weeks.map((value, index) => <li key={index} className="flex h-full flex-col items-center justify-end gap-1">
        <span className="text-xs tabular-nums text-zinc-200">{value.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}</span>
        <span aria-hidden="true" className={`w-full max-w-10 rounded-md ${index === 3 ? 'bg-emerald-300' : 'bg-emerald-700'}`} style={{ height: `${Math.max(4, value / max * 68)}%` }}/>
        <span className="text-xs text-zinc-500">Sem. {index + 1}</span>
      </li>)}
    </ol>
    <dl className="mt-3 space-y-2 border-t border-emerald-500/15 pt-3 text-xs">
      <div className="flex justify-between gap-3"><dt className="text-zinc-400">Estoque atual</dt><dd className="font-bold text-zinc-100">{amount(product.current_quantity)}</dd></div>
      <div className="flex justify-between gap-3"><dt className="text-zinc-400">Saída estimada em 7 dias</dt><dd className="font-bold text-zinc-100">{amount(estimatedDemand)}</dd></div>
      <div className="flex justify-between gap-3 text-emerald-300"><dt>Reposição sugerida</dt><dd className="font-bold">{amount(suggested)}</dd></div>
    </dl>
    <button type="button" onClick={onOpenList} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500/15 text-sm font-bold text-emerald-300"><ShoppingCart size={17} aria-hidden="true"/>Abrir na lista de compras</button>
    <button type="button" aria-expanded={explain} onClick={() => setExplain(value => !value)} className="min-h-11 text-xs font-semibold text-zinc-400">Entender esta recomendação</button>
    {explain && <p className="text-xs leading-relaxed text-zinc-400">Conta só as saídas registradas no estoque. A estimativa repete a última semana e desconta o saldo atual e o que já está em compra aberta. A compra é decisão sua.</p>}
  </section>;
}
