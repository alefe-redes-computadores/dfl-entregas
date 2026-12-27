'use client';

import { LigeiroNote } from '@/components/assistant/LigeiroNote';
import { CalendarCheck2, Clock3, Info, Sparkles, TrendingDown, TrendingUp, Zap } from 'lucide-react';
import type { Delivery } from '@/types';
import { customerRelationshipScore, relationshipTrend } from '@/lib/customer-relationship-score';

const labels = { novo: 'Novo / em descoberta', frequente: 'Cliente frequente', vip: 'VIP · recorrência alta', inativo: 'Histórico inativo' } as const;

/** Sem consultas ou mutações. Ficha do cliente, não uma avaliação de risco pessoal. */
export function CustomerRelationshipPanel({deliveries,internal,onOpenLastOrder}: {deliveries: readonly Delivery[];internal:boolean;onOpenLastOrder?:()=>void}) {
  if (internal) return <section className="rounded-[24px] border border-violet-500/20 bg-violet-500/[.05] p-3.5"><div className="flex items-center gap-2 text-xs font-black text-violet-200"><Info size={15}/>Cadastro operacional interno</div><p className="mt-1 text-[11px] leading-relaxed text-zinc-400">Sem score ou benefício de fidelidade. As vendas reais continuam na contabilidade; pedidos de teste permanecem fora dos relatórios.</p></section>;
  const value = customerRelationshipScore(deliveries);
  const scored = value.completedOrders>0;
  const trend = value.completedOrders >= 3 ? relationshipTrend(deliveries) : [];
  const change = trend.length ? value.score - trend[0] : 0;
  const rating = value.score >= 80 ? 'Muito bom' : value.score >= 60 ? 'Bom' : value.score >= 40 ? 'Em desenvolvimento' : 'Inicial';
  const { onTime, late } = value.agreements, decided = onTime + late;
  const chart = trend.map((point, index) => `${(index / (trend.length - 1)) * 300},${96 - point * 0.9}`).join(' ');
  return <section aria-label="Relacionamento e fidelidade" className="rounded-3xl border border-zinc-200 bg-white p-4 dark:border-transparent dark:bg-zinc-900">
    <h2 className="flex items-center gap-2 text-base font-semibold text-zinc-900 dark:text-zinc-50"><Zap size={18} aria-hidden="true" className="text-emerald-600 dark:text-emerald-300"/>Inteligência do cliente</h2>
    <div className="mt-3 rounded-2xl bg-emerald-50 p-4 dark:bg-emerald-500/[.07]">
      <p className="text-xs text-zinc-500 dark:text-zinc-400">Relacionamento comercial · {labels[value.tier]}</p>
      {scored ? <>
        <div className="mt-2 flex items-end justify-between gap-3">
          <p className="text-4xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">{value.score}<span className="text-sm text-zinc-500">/100</span></p>
          <p className="text-right text-sm font-medium text-emerald-700 dark:text-emerald-300">{rating}
            {change !== 0 && <span className={`mt-1 flex items-center justify-end gap-1 text-xs ${change > 0 ? '' : 'text-amber-700 dark:text-amber-400'}`}>{change > 0 ? <TrendingUp size={13} aria-hidden="true"/> : <TrendingDown size={13} aria-hidden="true"/>}{change > 0 ? '+' : ''}{change} {Math.abs(change) === 1 ? 'ponto' : 'pontos'}</span>}</p>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800" role="progressbar" aria-label="Pontuação de relacionamento" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value.score}><div className="h-full rounded-full bg-emerald-500" style={{width:`${value.score}%`}}/></div>
        {trend.length > 0 && <figure className="mt-3"><figcaption className="text-xs text-zinc-500 dark:text-zinc-400">Evolução nos últimos 30 dias</figcaption>
          <svg viewBox="0 0 300 100" preserveAspectRatio="none" role="img" aria-label={`De ${trend[0]} para ${value.score} pontos`} className="mt-2 h-20 w-full overflow-visible">
            {[25, 50, 75].map(y => <line key={y} x1="0" x2="300" y1={y} y2={y} strokeDasharray="5 5" className="stroke-zinc-300 dark:stroke-white/10" vectorEffect="non-scaling-stroke"/>)}
            <polygon points={`0,100 ${chart} 300,100`} className="fill-emerald-500/10"/>
            <polyline points={chart} fill="none" strokeWidth="2.5" className="stroke-emerald-500" vectorEffect="non-scaling-stroke"/>
          </svg></figure>}
      </> : <p className="mt-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">Em formação</p>}
    </div>
    {decided > 0 && <div data-agreement-history className="mt-4"><h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Histórico de pagamentos combinados</h3>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-zinc-100 p-3 dark:bg-zinc-800/60"><CalendarCheck2 size={17} aria-hidden="true" className="text-emerald-600 dark:text-emerald-300"/><b className="mt-2 block text-2xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">{Math.round(onTime / decided * 100)}%</b><span className="text-xs text-zinc-500 dark:text-zinc-400">Pagamentos no prazo</span></div>
        <div className="rounded-2xl bg-zinc-100 p-3 dark:bg-zinc-800/60"><Clock3 size={17} aria-hidden="true" className={late ? 'text-amber-600 dark:text-amber-400' : 'text-zinc-400'}/><b className="mt-2 block text-2xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">{late}</b><span className="text-xs text-zinc-500 dark:text-zinc-400">{late === 1 ? 'Pagamento atrasado' : 'Pagamentos atrasados'}</span></div>
      </div>
      <div className="mt-3"><LigeiroNote domain="clientes" text={late === 0 ? `Este cliente cumpriu ${decided === 1 ? 'o pagamento combinado' : `os ${decided} pagamentos combinados`} até agora.` : `${late} de ${decided} ${decided === 1 ? 'pagamento combinado passou' : 'pagamentos combinados passaram'} da data.`}/></div>
    </div>}
    {onOpenLastOrder&&scored&&value.daysSinceLastPurchase!==null&&value.daysSinceLastPurchase>=30&&<div className="mt-3"><LigeiroNote domain="clientes" text={`Última compra concluída há ${value.daysSinceLastPurchase} dias.`} action="Ver o último pedido" onAction={onOpenLastOrder}/></div>}
    <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-zinc-200 pt-3 text-center dark:border-white/10">{([['Concluídos', value.completedOrders], ['Meses ativos', value.activeMonths], ['Dias sem comprar', value.daysSinceLastPurchase ?? '—']] as const).map(([label, figure]) =>
      <div key={label}><dt className="text-xs text-zinc-500 dark:text-zinc-400">{label}</dt><dd className="mt-1 text-base font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">{figure}</dd></div>)}</dl>
    <details className="mt-3 border-t border-zinc-200 text-xs leading-relaxed text-zinc-500 dark:border-white/10 dark:text-zinc-400"><summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-zinc-900 dark:text-zinc-100">Entender a pontuação</summary>
      <p>Compras concluídas: {Math.round(value.scoreParts.completions)} · meses com compra: {Math.round(value.scoreParts.months)} · compra recente: {value.scoreParts.recency} · frequência: {value.scoreParts.frequency} · pagamentos combinados: {value.scoreParts.payments > 0 ? '+' : ''}{value.scoreParts.payments}.</p>
      <p className="mt-2">Só contam fatos registrados. Valor ainda no prazo ou sem data combinada, cancelamentos e testes não reduzem a nota. Não é avaliação de crédito ou segurança, e não muda limite nem bloqueia atendimento sozinha.</p></details>
    {value.completedOrders>=5&&<p className="mt-2 flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300"><Sparkles size={14} aria-hidden="true" className="shrink-0"/>Benefícios dependem de aprovação da loja.</p>}
  </section>;
}
