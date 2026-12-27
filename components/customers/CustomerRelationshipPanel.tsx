'use client';

import { LigeiroNote } from '@/components/assistant/LigeiroNote';
import { CalendarCheck2, ChevronRight, Heart, History, Info, MapPin, RefreshCw, Sparkles, TrendingDown, TrendingUp, Zap } from 'lucide-react';
import type { Delivery } from '@/types';
import { customerRelationshipScore, relationshipTrend } from '@/lib/customer-relationship-score';
import { relationshipFindings, relationshipHeadline } from '@/lib/customer-relationship-findings';

const findingIcons = { frequency: RefreshCw, preference: Heart, delivery: MapPin, agreement: CalendarCheck2 } as const;

/** Sem consultas ou mutações. Ficha do cliente, não uma avaliação de risco pessoal. */
export function CustomerRelationshipPanel({deliveries,internal,onOpenLastOrder,totals,onOpenHistory}: {deliveries: readonly Delivery[];internal:boolean;onOpenLastOrder?:()=>void;totals?:{total:string;average:string;onOpen:()=>void};onOpenHistory?:()=>void}) {
  if (internal) return <section className="rounded-[24px] border border-violet-500/20 bg-violet-500/[.05] p-3.5"><div className="flex items-center gap-2 text-xs font-black text-violet-200"><Info size={15}/>Cadastro operacional interno</div><p className="mt-1 text-[11px] leading-relaxed text-zinc-400">Sem score ou benefício de fidelidade. As vendas reais continuam na contabilidade; pedidos de teste permanecem fora dos relatórios.</p></section>;
  const value = customerRelationshipScore(deliveries);
  const scored = value.completedOrders>0;
  const trend = value.completedOrders >= 3 ? relationshipTrend(deliveries) : [];
  const change = trend.length ? value.score - trend[0] : 0;
  const rating = value.score >= 80 ? 'Muito bom' : value.score >= 60 ? 'Bom' : value.score >= 40 ? 'Em desenvolvimento' : 'Inicial';
  const headline = relationshipHeadline(deliveries), findings = relationshipFindings(deliveries);
  const chart = trend.map((point, index) => `${(index / (trend.length - 1)) * 300},${96 - point * 0.9}`).join(' ');
  return <section aria-label="Relacionamento e fidelidade" className="rounded-3xl border border-zinc-200 bg-white p-4 dark:border-transparent dark:bg-zinc-900">
    <h2 className="flex items-center gap-2 text-base font-semibold text-zinc-900 dark:text-zinc-50"><Zap size={18} aria-hidden="true" className="text-emerald-600 dark:text-emerald-300"/>Inteligência do cliente</h2>
    <div className="mt-3 rounded-2xl bg-emerald-50 p-4 dark:bg-emerald-500/[.07]">
      <p className="text-xs text-zinc-500 dark:text-zinc-400">Relacionamento comercial</p>
      <p data-relationship-headline className="mt-2 text-2xl font-semibold text-emerald-700 dark:text-emerald-300">{scored ? headline.title : 'Em formação'}</p>
      <p className="mt-2 text-sm text-zinc-700 dark:text-zinc-200">{headline.text}</p>
      {scored && <div className="mt-3 border-t border-emerald-900/10 pt-3 dark:border-white/10">
        <p className="flex items-baseline justify-between gap-3 text-xs text-zinc-500 dark:text-zinc-400"><span>{rating}{change !== 0 && <span className={`ml-2 inline-flex items-center gap-1 ${change > 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-400'}`}>{change > 0 ? <TrendingUp size={13} aria-hidden="true"/> : <TrendingDown size={13} aria-hidden="true"/>}{change > 0 ? '+' : ''}{change} em 30 dias</span>}</span>
          <span><b className="text-lg font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">{value.score}</b>/100</span></p>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800" role="progressbar" aria-label="Pontuação de relacionamento" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value.score}><div className="h-full rounded-full bg-emerald-500" style={{width:`${value.score}%`}}/></div>
      </div>}
    </div>
    {totals && <div className="mt-2 grid grid-cols-2 gap-2">{([['Total comprado', totals.total], ['Valor médio', totals.average]] as const).map(([label, figure]) =>
      <button key={label} type="button" onClick={totals.onOpen} className="rounded-2xl bg-zinc-100 p-4 text-left dark:bg-zinc-800/60"><span className="block text-xs text-zinc-500 dark:text-zinc-400">{label}</span><span className="mt-3 block text-xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">{figure}</span></button>)}</div>}
    {findings.length > 0 && <div data-relationship-findings className="mt-4"><h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">O que o Ligeiro identificou</h3>
      <ul className="mt-1 divide-y divide-zinc-200 dark:divide-white/10">{findings.map(item => { const Icon = findingIcons[item.kind]; return <li key={item.kind} className="flex gap-3 py-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-zinc-100 dark:bg-zinc-800"><Icon size={19} aria-hidden="true" className={item.kind === 'delivery' ? 'text-sky-600 dark:text-sky-300' : 'text-emerald-600 dark:text-emerald-300'}/></span>
        <span className="min-w-0"><span className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100">{item.title}</span><span className="mt-1 block text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">{item.text}</span></span></li>; })}</ul></div>}
    {onOpenLastOrder&&scored&&value.daysSinceLastPurchase!==null&&value.daysSinceLastPurchase>=30&&<div className="mt-3"><LigeiroNote domain="clientes" text={`Última compra concluída há ${value.daysSinceLastPurchase} dias.`} action="Ver o último pedido" onAction={onOpenLastOrder}/></div>}
    {onOpenHistory && <button type="button" onClick={onOpenHistory} className="mt-1 flex min-h-12 w-full items-center gap-3 border-t border-zinc-200 text-sm text-zinc-900 dark:border-white/10 dark:text-zinc-100"><History size={17} aria-hidden="true" className="text-zinc-400"/><span className="flex-1 text-left">Histórico de acontecimentos</span><ChevronRight size={17} aria-hidden="true" className="text-zinc-400"/></button>}
    <details className="border-t border-zinc-200 text-xs leading-relaxed text-zinc-500 dark:border-white/10 dark:text-zinc-400"><summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-zinc-900 dark:text-zinc-100">Entender a pontuação</summary>
      <p>Compras concluídas: {Math.round(value.scoreParts.completions)} · meses com compra: {Math.round(value.scoreParts.months)} · compra recente: {value.scoreParts.recency} · frequência: {value.scoreParts.frequency} · pagamentos combinados: {value.scoreParts.payments > 0 ? '+' : ''}{value.scoreParts.payments}.</p>
      {trend.length > 0 && <figure className="mt-3"><figcaption>Evolução nos últimos 30 dias</figcaption>
        <svg viewBox="0 0 300 100" preserveAspectRatio="none" role="img" aria-label={`De ${trend[0]} para ${value.score} pontos`} className="mt-2 h-20 w-full overflow-visible">
          {[25, 50, 75].map(y => <line key={y} x1="0" x2="300" y1={y} y2={y} strokeDasharray="5 5" className="stroke-zinc-300 dark:stroke-white/10" vectorEffect="non-scaling-stroke"/>)}
          <polygon points={`0,100 ${chart} 300,100`} className="fill-emerald-500/10"/>
          <polyline points={chart} fill="none" strokeWidth="2.5" className="stroke-emerald-500" vectorEffect="non-scaling-stroke"/>
        </svg></figure>}
      <p className="mt-2">Só contam fatos registrados. Valor ainda no prazo ou sem data combinada, cancelamentos e testes não reduzem a nota. Não é avaliação de crédito ou segurança, e não muda limite nem bloqueia atendimento sozinha.</p></details>
    <p className="mt-2 text-xs text-zinc-500">Informações identificadas automaticamente a partir dos registros da operação.</p>
    {value.completedOrders>=5&&<p className="mt-2 flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300"><Sparkles size={14} aria-hidden="true" className="shrink-0"/>Benefícios dependem de aprovação da loja.</p>}
  </section>;
}
