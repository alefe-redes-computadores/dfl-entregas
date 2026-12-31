/** O que pede atenção agora, pelos mesmos sinais e autoridades das telas. Usado pela busca. */
import type { Delivery, Motoboy, Route, StockMovement, StockProduct, StockSupply } from '@/types';
import { committedStockQuantityMap, isOpenStockPurchase } from '@/lib/stock-shopping';
import { buildStockRecommendations } from '@/lib/stock-intelligence';
import { tonightRuptures, tonightText } from '@/lib/operation/stock-tonight';
import { buildReplenishmentRadar } from '@/lib/stock-replenishment-radar';
import { changeFundExcess, getMotoboyDayData } from '@/lib/motoboy-analytics';
import { routeContextSignals, stockContextSignals, type ContextualSignal } from '@/lib/operation/contextual-signals';
import { chooseContextualSignal } from '@/lib/operation/assistant-signal-priority';
import { stockLevel, stockBelowConfiguredMinimum } from '@/lib/stock';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { departureChangeShortfalls } from '@/lib/operation/departure-change';
import { isAwaitingRedelivery } from '@/lib/operation/return-to-store';
import { unroutedMinutes, waitingLabel } from '@/lib/operation/ligeiro-signals';
import { lowProductsAwaitingPosting, pendingEntryHref, pendingEntryText } from '@/lib/operation/stock-pending-entries';

/** Caixa a conferir no dia, pela mesma projeção do acerto: nenhuma conta paralela. Usado na busca e nos alertas. */
export function ligeiroCashChecks(input:{deliveries:readonly Delivery[];routes:readonly Route[];motoboys?:readonly Motoboy[];dateKey:string}):{signal:ContextualSignal;href:string}[]{
  return (input.motoboys??[]).flatMap(motoboy=>{
    const {excess}=changeFundExcess(getMotoboyDayData(motoboy,input.dateKey,[...input.routes],[...input.deliveries]));
    if(!(excess>0))return [];
    return [{signal:{id:`caixa:${motoboy.id}:${input.dateKey}`,title:`Conferir caixa de ${motoboy.name}`,message:'O troco passou do fundo. Forma de cobertura ainda não registrada.',action:'Conferir',target:'acerto',tone:'amber' as const},href:`/motoboys/acerto?id=${encodeURIComponent(motoboy.id)}&date=${input.dateKey}`}];
  });
}

export function ligeiroAttention(input:{deliveries:readonly Delivery[];routes:readonly Route[];products:readonly StockProduct[];motoboys?:readonly Motoboy[];movements?:readonly StockMovement[];supplies?:readonly StockSupply[];dateKey:string;nowMs?:number}):{signal:ContextualSignal;href:string}[]{
  // L01: quem espera rota vem primeiro; é o fato que envelhece enquanto ninguém age.
  const nowMs=input.nowMs??Date.now();
  const rows=input.deliveries.map(d=>({id:d.id,minutes:unroutedMinutes(d,nowMs)})).filter((row):row is {id:string;minutes:number}=>row.minutes!==null);
  const waiting=rows.map(row=>row.minutes);
  const semRota=waiting.length?[{signal:{id:'sem-rota',title:waiting.length===1?'1 pedido esperando rota':`${waiting.length} pedidos esperando rota`,message:`${waiting.length===1?'Aguarda':'O mais antigo aguarda'} ${waitingLabel(Math.max(...waiting))}.`,action:'Ver',target:'rotas',tone:'amber' as const},href:rows.length===1?`/entregas/details?id=${encodeURIComponent(rows[0].id)}`:'/entregas?status=pendentes'}]:[];
  const troco=departureChangeShortfalls(input.routes,input.deliveries);
  const retornos=input.deliveries.filter(isAwaitingRedelivery).length;
  const active=input.products.filter(p=>p.active);
  const committed=committedStockQuantityMap(input.supplies??[]);
  const openPurchases=(input.supplies??[]).filter(isOpenStockPurchase).length;
  const zero=active.filter(p=>stockLevel(p)==='zero').length;
  const low=active.filter(stockBelowConfiguredMinimum).length;
  // Antecipação com evidência: ainda acima do mínimo, mas o consumo registrado o alcança antes da reposição chegar.
  const soon=buildStockRecommendations([...active],[...(input.movements??[])],new Date(nowMs)).filter(r=>r.usesHistory&&r.reorderDue&&!r.minimumReached&&(!(committed.get(r.productId)??0)||(committed.get(r.productId)??0)<r.recommendedQuantity));
  const first=active.find(p=>p.id===[...soon].sort((a,b)=>(a.daysUntilMinimum??0)-(b.daysUntilMinimum??0))[0]?.productId);
  const antecipar=first?[{signal:{id:'repor',title:soon.length===1?`Repor ${first.name} em breve`:`${soon.length} produtos pedem reposição em breve`,message:'Pelo consumo registrado, o mínimo chega antes do prazo de reposição.',action:'Ver compra',target:'compras',tone:'amber' as const},href:'/estoque/compras'}]:[];
  const rupture=tonightRuptures(active,input.movements??[],nowMs)[0];
  const hoje=rupture?[{signal:{id:'ruptura-turno',title:`${rupture.name} pode faltar hoje`,message:tonightText(rupture),action:'Ver produto',target:'compras' as const,tone:'amber' as const},href:`/estoque/detalhes?id=${encodeURIComponent(rupture.productId)}&from=estoque`}]:[];
  // Mercadoria recebida e não lançada: o saldo não subiu e o alerta continua. Levar à ação, sem esconder.
  const fora=lowProductsAwaitingPosting(active,input.supplies??[])[0];
  const lancar=fora?[{signal:{id:'compra-fora-do-saldo',title:`${fora.product.name}: compra fora do estoque`,message:`Saldo ${fora.product.current_quantity.toLocaleString('pt-BR')} ${fora.product.unit}; ${pendingEntryText(fora.entry,fora.product.unit)}.`,action:'Lançar',target:'compras' as const,tone:'amber' as const},href:pendingEntryHref(fora.entry)}]:[];
  const groups:[readonly ContextualSignal[],(target:string)=>string][]=[
    [routeContextSignals({dateKey:input.dateKey,montando:0,rua:0,prontas:0,troco}),()=>troco.length===1?`/rotas/details?id=${encodeURIComponent(troco[0].id)}`:'/rotas'],
    [routeContextSignals({dateKey:input.dateKey,montando:0,rua:0,prontas:0,retornos}),()=>'/rotas'],
    [stockContextSignals({zero,low,openPurchases}).map(signal=>({...signal,message:signal.target==='compras'?signal.message:stockPriorityAdvice({products:active,movements:input.movements,committed,nowMs})||signal.message})),target=>target==='compras'?'/abastecimentos':'/estoque'],
  ];
  // Pedido aberto há mais de 30 dias: o Ligeiro só aponta; quem decide é a loja.
  const antigos=input.deliveries.filter(d=>d.completed!==true&&d.operational_dismissed_at==null&&!isCancelledSiteDelivery(d)&&
    d.developer_test!==true&&nowMs-Date.parse(typeof d.created_at==='string'?d.created_at:'')>30*86_400_000).sort((a,b)=>String(a.created_at??'').localeCompare(String(b.created_at??'')));
  const esquecidos=antigos.length?[{signal:{id:'aberto-antigo',title:antigos.length===1?'1 pedido aberto há mais de 30 dias':`${antigos.length} pedidos abertos há mais de 30 dias`,
    message:'Confira se ainda está em andamento. Nada é encerrado sozinho.',action:'Conferir',target:'rotas' as const,tone:'amber' as const},href:`/entregas/details?id=${encodeURIComponent(antigos[0].id)}`}]:[];
  const devendo=input.deliveries.filter(d=>(d.redelivery_closure?.settlement==='refund_pending'||d.order_cancellation?.settlement==='refund_pending'));
  const reembolsos=devendo.length?[{signal:{id:'reembolso',title:devendo.length===1?'1 reembolso pendente':`${devendo.length} reembolsos pendentes`,message:'Pedido encerrado com valor a devolver ao cliente.',action:'Registrar',target:'rotas' as const,tone:'amber' as const},href:'/entregas/retornos'}]:[];
  const caixa=ligeiroCashChecks(input);
  return [...semRota,...reembolsos,...caixa,...lancar,...hoje,...groups.flatMap(([signals,href])=>{
    const signal=chooseContextualSignal(signals,new Set());
    return signal?[{signal,href:href(signal.target)}]:[];
  }),...antecipar,...esquecidos];
}

/** Por onde começar a repor: zerado primeiro, depois quem o consumo registrado alcança antes, depois a maior falta.
 *  Desconta o que já está em compra aberta; sem histórico, não estima ritmo. */
export function stockPriorityAdvice(input:{products:readonly StockProduct[];movements?:readonly StockMovement[];committed?:ReadonlyMap<string,number>;nowMs?:number}):string{
  const low=input.products.filter(p=>p.active&&stockBelowConfiguredMinimum(p));
  if(!low.length)return '';
  const committed=input.committed??new Map<string,number>();
  const radar=new Map(buildReplenishmentRadar(low,committed).rows.map(row=>[row.id,row]));
  const days=new Map(buildStockRecommendations([...low],[...(input.movements??[])],new Date(input.nowMs??Date.now())).filter(r=>r.usesHistory&&r.coverageDays!==null).map(r=>[r.productId,r.coverageDays!]));
  const covered=low.filter(p=>radar.get(p.id)?.state==='covered');
  const gap=(p:StockProduct)=>{const row=radar.get(p.id);return row&&row.target>0?row.netMissing/row.target:0;};
  const queue=low.filter(p=>radar.get(p.id)?.state!=='covered').sort((a,b)=>
    Number(stockLevel(b)==='zero')-Number(stockLevel(a)==='zero')||(days.get(a.id)??Infinity)-(days.get(b.id)??Infinity)||gap(b)-gap(a)||String(a.name??'').localeCompare(String(b.name??''),'pt-BR'));
  const amount=(p:StockProduct)=>{const row=radar.get(p.id)!;return `${row.netMissing.toLocaleString('pt-BR',{maximumFractionDigits:2})} ${p.unit}`;};
  const describe=(p:StockProduct)=>{
    const cover=days.get(p.id);
    const why=stockLevel(p)==='zero'?'zerado':cover!==undefined?`dura cerca de ${Math.max(1,Math.round(cover))} ${Math.round(cover)<=1?'dia':'dias'}`:'';
    const missing=radar.get(p.id)&&radar.get(p.id)!.netMissing>0?`faltam ${amount(p)}`:'';
    const facts=[why,missing].filter(Boolean).join(', ');
    return facts?`${p.name} (${facts})`:p.name;
  };
  const parts:string[]=[];
  if(queue[0])parts.push(`Comece por ${describe(queue[0])}.`);
  if(queue[1])parts.push(`Depois ${describe(queue[1])}.`);
  if(covered.length)parts.push(covered.length===low.length?'As faltas já estão em compra aberta: acompanhe o recebimento.':`${covered.length} já ${covered.length===1?'está':'estão'} em compra aberta.`);
  return parts.join(' ');
}
