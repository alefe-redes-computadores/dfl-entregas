/** O que pede atenção agora, pelos mesmos sinais e autoridades das telas. Usado pela busca. */
import type { Delivery, Route, StockProduct } from '@/types';
import { routeContextSignals, stockContextSignals, type ContextualSignal } from '@/lib/operation/contextual-signals';
import { chooseContextualSignal } from '@/lib/operation/assistant-signal-priority';
import { stockLevel, stockBelowConfiguredMinimum } from '@/lib/stock';
import { departureChangeShortfalls } from '@/lib/operation/departure-change';
import { isAwaitingRedelivery } from '@/lib/operation/return-to-store';

export function ligeiroAttention(input:{deliveries:readonly Delivery[];routes:readonly Route[];products:readonly StockProduct[];dateKey:string}):{signal:ContextualSignal;href:string}[]{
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
  return groups.flatMap(([signals,href])=>{
    const signal=chooseContextualSignal(signals,new Set());
    return signal?[{signal,href:href(signal.target)}]:[];
  });
}
