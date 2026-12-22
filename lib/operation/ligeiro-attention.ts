/** O que pede atenção agora, pelos mesmos sinais e autoridades das telas. Usado pela busca. */
import type { Delivery, Motoboy, Route, StockProduct } from '@/types';
import { changeFundExcess, getMotoboyDayData } from '@/lib/motoboy-analytics';
import { routeContextSignals, stockContextSignals, type ContextualSignal } from '@/lib/operation/contextual-signals';
import { chooseContextualSignal } from '@/lib/operation/assistant-signal-priority';
import { stockLevel, stockBelowConfiguredMinimum } from '@/lib/stock';
import { departureChangeShortfalls } from '@/lib/operation/departure-change';
import { isAwaitingRedelivery } from '@/lib/operation/return-to-store';

/** Caixa a conferir no dia, pela mesma projeção do acerto: nenhuma conta paralela. Usado na busca e nos alertas. */
export function ligeiroCashChecks(input:{deliveries:readonly Delivery[];routes:readonly Route[];motoboys?:readonly Motoboy[];dateKey:string}):{signal:ContextualSignal;href:string}[]{
  return (input.motoboys??[]).flatMap(motoboy=>{
    const {excess}=changeFundExcess(getMotoboyDayData(motoboy,input.dateKey,[...input.routes],[...input.deliveries]));
    if(!(excess>0))return [];
    return [{signal:{id:`caixa:${motoboy.id}:${input.dateKey}`,title:`Conferir caixa de ${motoboy.name}`,message:'O troco passou do fundo. Forma de cobertura ainda não registrada.',action:'Conferir',target:'acerto',tone:'amber' as const},href:`/motoboys/acerto?id=${encodeURIComponent(motoboy.id)}&date=${input.dateKey}`}];
  });
}

export function ligeiroAttention(input:{deliveries:readonly Delivery[];routes:readonly Route[];products:readonly StockProduct[];motoboys?:readonly Motoboy[];dateKey:string}):{signal:ContextualSignal;href:string}[]{
  const troco=departureChangeShortfalls(input.routes,input.deliveries);
  const retornos=input.deliveries.filter(isAwaitingRedelivery).length;
  const active=input.products.filter(p=>p.active);
  const zero=active.filter(p=>stockLevel(p)==='zero').length;
  const low=active.filter(stockBelowConfiguredMinimum).length;
  const groups:[readonly ContextualSignal[],(target:string)=>string][]=[
    [routeContextSignals({dateKey:input.dateKey,montando:0,rua:0,prontas:0,troco}),()=>troco.length===1?`/rotas/details?id=${encodeURIComponent(troco[0].id)}`:'/rotas'],
    [routeContextSignals({dateKey:input.dateKey,montando:0,rua:0,prontas:0,retornos}),()=>'/rotas'],
    [stockContextSignals({zero,low,openPurchases:0}),()=>'/estoque'],
  ];
  const caixa=ligeiroCashChecks(input);
  return [...caixa,...groups.flatMap(([signals,href])=>{
    const signal=chooseContextualSignal(signals,new Set());
    return signal?[{signal,href:href(signal.target)}]:[];
  })];
}
