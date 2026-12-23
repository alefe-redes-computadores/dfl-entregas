'use client';

import { memo, useEffect, useState } from 'react';
import { CheckCircle2, ChevronDown } from 'lucide-react';
import type { Route } from '@/types';
import { firstValidTimestamp } from '@/lib/reports/time';
import { RouteAccordion } from '@/components/home/RouteAccordion';
import { readAccordionFlag, writeAccordionFlag } from '@/lib/operation/visual-session';

/**
 * R90: a linha histórica é uma prévia barata, sem listeners, seletores de
 * deliveries ou memória de inteligência. O accordion real só monta por ação
 * explícita e volta a liberar seus recursos quando o usuário recolhe.
 */
export const LazyClosedRouteCard = memo(function LazyClosedRouteCard({ route, orderCount, orderValue, grouped=false, hideMotoboyActions=false }: { route: Route; orderCount?:number; orderValue?:number; grouped?:boolean; hideMotoboyActions?: boolean }) {
  const [showDetails, setShowDetails] = useState(false);
  const visualKey=`closed-route:${route.id}`;
  useEffect(()=>setShowDetails(readAccordionFlag(visualKey) ?? false),[visualKey]);
  const changeDetails=(next:boolean)=>{
    if(next)writeAccordionFlag(`route:${route.id}`,true);
    writeAccordionFlag(visualKey,next);
    setShowDetails(next);
  };

  if (showDetails) {
    return <RouteAccordion route={route} defaultOpen={true} hideMotoboyActions={hideMotoboyActions} onCollapse={()=>changeDetails(false)} />;
  }

  const start=firstValidTimestamp(route.started_at,route.departure_time),end=firstValidTimestamp(route.end_time);
  const minutes=start&&end&&end>=start?Math.floor((end.getTime()-start.getTime())/60000):null;
  return (
    <button
      type="button"
      aria-expanded={false}
      aria-label={`Consultar histórico da ${route.name}, entregador ${route.motoboy_name}`}
      onClick={() => changeDetails(true)}
      className="flex min-h-14 w-full items-center gap-3 px-3 py-2.5 text-left transition-colors active:bg-zinc-800/70"
    >
      <CheckCircle2 size={18} aria-hidden="true" className="shrink-0 text-emerald-400" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-black text-zinc-200">{route.name}</span>
        {/* Só fatos conhecidos: o título da seção já diz que está concluída. */}
        <span className="mt-0.5 block truncate text-[11px] text-zinc-400">{[orderCount===undefined?'':`${orderCount} ${orderCount===1?'pedido':'pedidos'}`,end?end.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'',minutes===null?'':minutes>=60?`${Math.floor(minutes/60)}h ${minutes%60}min`:`${minutes}min`,grouped?'':route.motoboy_name].filter(Boolean).join(' · ')}</span>
      </span>
      {orderValue!==undefined&&<span className="shrink-0 text-right"><span className="block text-xs font-black tabular-nums text-zinc-100">{orderValue.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}</span><span className="block text-[10px] text-zinc-500">Valor dos pedidos</span></span>}
      <ChevronDown size={15} className="shrink-0 text-zinc-500" />
    </button>
  );
});
