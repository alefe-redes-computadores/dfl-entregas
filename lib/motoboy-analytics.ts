// lib/motoboy-analytics.ts
import { isPlatformManagedPayment } from '@/lib/delivery-finance';
import { amountBR } from '@/lib/format-money';
import type { Delivery, Motoboy, MotoboyPaymentRule, MotoboySettlementAdjustment, Route } from '@/types';
import { groupDeliveriesByStop } from '@/lib/route-stops';
import { activeRouteDeliveries } from '@/lib/route-closure-eligibility';
import { routeCashFlow, redeliveryFeeCashCents } from '@/lib/route-cash-flow';
import { confirmedAttemptVisits } from '@/lib/operation/return-to-store';

export type ValeInput = MotoboySettlementAdjustment;
export const normalizeName=(value?:string)=>(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLocaleLowerCase('pt-BR');
const operationalDateFormatter = new Intl.DateTimeFormat('en-CA', {timeZone:'America/Sao_Paulo', year:'numeric', month:'2-digit', day:'2-digit'});
export const operationalDateKey=(value:Date|string)=>operationalDateFormatter.format(new Date(value));
// A competência é fixada na criação da rota, nunca no horário de saída/conclusão.
// Os eventos preservam seus timestamps próprios para auditoria.
export const routeOperationalDate=(route:Route)=>route.operational_date
  ? `${route.operational_date}T12:00:00-03:00`
  : route.created_at||route.started_at||route.departure_time||route.updated_at;

export function routeBelongsToMotoboy(route:Route,motoboy:Motoboy):boolean {
  if(route.motoboy_id)return route.motoboy_id===motoboy.id;
  return normalizeName(route.motoboy_name)===normalizeName(motoboy.name);
}

export function getMotoboyRoutes(motoboy:Motoboy,routes:Route[]):Route[]{return routes.filter(route=>routeBelongsToMotoboy(route,motoboy));}

export function calculateMotoboyFee(rule:MotoboyPaymentRule|undefined,deliveryCount:number){
  if(!rule)return {amount:0,description:'Regra de pagamento não configurada'};
  if(rule.type==='fixed')return {amount:rule.fixed_amount||0,description:`Diária fixa: R$ ${amountBR(rule.fixed_amount||0)}`};
  if(rule.type==='per_delivery'){const rate=rule.delivery_fee||0;return {amount:deliveryCount*rate,description:`${deliveryCount} ${deliveryCount===1?'parada':'paradas'} × R$ ${amountBR(rate)}`};}
  const fixed=rule.fixed_amount||0;const threshold=rule.threshold||0;const extraFee=rule.extra_fee||0;const extras=Math.max(0,deliveryCount-threshold);
  return {amount:fixed+(extras*extraFee),description:extras?`Base R$ ${amountBR(fixed)} + ${extras} extras × R$ ${amountBR(extraFee)}`:`Base até ${threshold} ${threshold===1?'entrega':'entregas'}: R$ ${amountBR(fixed)}`};
}

/** Only a posted, relational collection can consume a fixed driver's contracted quota.
 * No order or route is synthesized. The original freight amount stays as source evidence. */
export function collectionUsesFixedQuota(driver:Pick<Motoboy,'type'|'payment_rule'>){
  return driver.type==='fixo'&&(driver.payment_rule?.type==='fixed_plus_variable'||driver.payment_rule?.type==='fixed');
}
export function fixedQuotaCollectionIds(driver:Pick<Motoboy,'type'|'payment_rule'>,adjustments:readonly ValeInput[]){
  if(!collectionUsesFixedQuota(driver))return [];
  return [...new Set(adjustments.filter(item=>item.stock_supply_id&&item.id==='purchase-freight-'+item.stock_supply_id&&item.kind==='extra_service'&&item.direction==='addition'&&Number.isFinite(item.amount)&&item.amount>=0).map(item=>item.id))].sort();
}
export function deliveryCashCollected(delivery:Delivery){
  if((delivery.is_paid&&!delivery.completion_receipt_at)||delivery.deferred_payment||isPlatformManagedPayment(delivery))return 0;
  // Para pagamento dividido, o valor economico nao equivale ao dinheiro fisico.
  if(delivery.payment_splits?.length) return routeCashFlow([delivery]).customerCharges;
  if(delivery.payment_method!=='dinheiro')return 0;
  // Dinheiro físico = valor cobrado do cliente (subsídio de plataforma nunca passa pela mão do motoboy).
  // Legado sem customer_charge recai em value, preservando o cálculo antigo (mesma regra de deliveryCustomerCharge).
  const charge=Number((delivery.customer_charge!==undefined?delivery.customer_charge:delivery.value)||0);
  return Number.isFinite(charge)?Math.max(0,charge):0;
}

/** Fundo de troco do dia e quanto o troco dos pedidos passou dele. Autoridade do acerto e do Ligeiro. */
export function changeFundExcess(day:{routes:readonly Pick<Route,'change_money'>[];cashChange:number}):{bagFund:number;excess:number}{
  const fund=day.routes.reduce((sum,route)=>sum+Math.round(Math.max(0,Number(route.change_money)||0)*100),0);
  return {bagFund:fund/100,excess:fund>0?Math.max(0,Math.round(day.cashChange*100)-fund)/100:0};
}

export function getMotoboyDayData(
  motoboy:Motoboy,
  date:string,
  routes:Route[],
  deliveries:Delivery[],
  vales:ValeInput[]=[],
  cashHandedOver:boolean|number=true,
  carry:{storeCredit?:number;motoboyCredit?:number}={},
  includePendingForSimulation=false,
){
  const dayRoutes=getMotoboyRoutes(motoboy,routes).filter(route=>route.operational_date?route.operational_date===date:(routeOperationalDate(route)?operationalDateKey(routeOperationalDate(route)! as string)===date:false));
  const routeIds=new Set(dayRoutes.map(route=>route.id));
  // Prévia hipotética por parâmetro explícito; o acerto normal só considera entregas concluídas.
  const completedDeliveries=activeRouteDeliveries(deliveries).filter(delivery=>routeIds.has(delivery.route_id)&&(delivery.completed===true||includePendingForSimulation));
  const completedByRoute=new Map<string,Delivery[]>();
  for(const delivery of completedDeliveries){
    const group=completedByRoute.get(delivery.route_id);
    if(group)group.push(delivery);else completedByRoute.set(delivery.route_id,[delivery]);
  }
  // Uma mesma morada em duas rotas são duas paradas físicas distintas.
  const completedStops=dayRoutes.flatMap(route=>
    groupDeliveriesByStop(completedByRoute.get(route.id)||[])
  );
  const attemptVisits=confirmedAttemptVisits(deliveries,routeIds,date,motoboy);
  const attemptVisitCount=attemptVisits.length;
  const physicalDeliveryCount=completedStops.length+attemptVisitCount;
  const orderCount=completedDeliveries.length;
  const groupedOrderCount=Math.max(0,orderCount-completedStops.length);
  const routeBreakdown=dayRoutes.map((route,index)=>{
    const routeDeliveries=completedByRoute.get(route.id)||[];
    const routeStops=groupDeliveriesByStop(routeDeliveries);
    return {
      routeId:route.id,
      label:route.name?.trim()||`Rota ${index+1}`,
      orderCount:routeDeliveries.length,
      physicalDeliveryCount:routeStops.length+attemptVisits.filter(v=>v.routeId===route.id).length,
      attemptVisitCount:attemptVisits.filter(v=>v.routeId===route.id).length,
      groupedOrderCount:Math.max(0,routeDeliveries.length-routeStops.length),
    };
  }).filter(item=>item.orderCount>0 || item.attemptVisitCount>0);
  const cashDeliveries=completedDeliveries.filter(delivery=>(!delivery.is_paid||delivery.completion_receipt_at) && !delivery.deferred_payment && (delivery.payment_splits?.length ? routeCashFlow([delivery]).cashOrders.length > 0 : delivery.payment_method==='dinheiro'));
  // Taxa de nova tentativa recebida em dinheiro também está com o motoboy, mesmo em pedido já pago.
  const feeCash=completedDeliveries.reduce((sum,delivery)=>sum+(delivery.redelivery_fee_receipts?.length?redeliveryFeeCashCents(delivery):0),0)/100;
  const cashCollected=cashDeliveries.reduce((sum,delivery)=>sum+deliveryCashCollected(delivery),0)+feeCash;
  const cashTendered=cashDeliveries.reduce((sum,delivery)=>{
    if (delivery.payment_splits?.length) return sum + routeCashFlow([delivery]).tenderedCash;
    const charge=deliveryCashCollected(delivery);
    return sum+Math.max(charge,Number(delivery.change_for)||0);
  },0)+feeCash;
  const cashChange=Math.max(0,cashTendered-cashCollected);
  // Regra operacional da DFL: o troco é resolvido pela loja. No acerto, a
  // responsabilidade física do motoboy é tudo que ele recebeu dos clientes,
  // e não apenas o valor econômico dos pedidos.
  const cashInHand=cashTendered;
  const freightOnly=physicalDeliveryCount===0&&vales.some(item=>Boolean(item.stock_supply_id))&&dayRoutes.length===0;
  const includedCollectionIds=fixedQuotaCollectionIds(motoboy,vales);
  const includedCollectionSet=new Set(includedCollectionIds);
  const remunerableCount=physicalDeliveryCount+includedCollectionIds.length;
  const fee=freightOnly&&!includedCollectionIds.length?{amount:0,description:'Somente coleta Rota 0 · sem diária de entrega automática'}:calculateMotoboyFee(motoboy.payment_rule,remunerableCount);
  if(includedCollectionIds.length)fee.description+=' · '+physicalDeliveryCount+' visitas + '+includedCollectionIds.length+' '+(includedCollectionIds.length===1?'coleta':'coletas')+' Rota 0 na regra contratada';
  const deductions=vales.filter(item=>item.direction!=='addition').reduce((sum,item)=>sum+item.amount,0);
  const additions=vales.filter(item=>item.direction==='addition'&&!includedCollectionSet.has(item.id)).reduce((sum,item)=>sum+item.amount,0);
  const totalVales=deductions;
  const totalAdditions=additions;
  const signedRemuneration=(Math.round(fee.amount*100)-Math.round(deductions*100)+Math.round(additions*100))/100;
  const liquidFee=Math.max(0,signedRemuneration);
  const excessDeductions=Math.max(0,-signedRemuneration);
  const cashHandedOverAmount=typeof cashHandedOver==='number'
    ? Math.min(cashInHand,Math.max(0,Number(cashHandedOver)||0))
    : cashHandedOver?cashInHand:0;
  const retainedCash=Math.max(0,cashInHand-cashHandedOverAmount);
  const priorStoreCredit=Math.max(0,Number(carry.storeCredit)||0);
  const priorMotoboyCredit=Math.max(0,Number(carry.motoboyCredit)||0);
  const difference=(Math.round(retainedCash*100)+Math.round(priorStoreCredit*100)+Math.round(excessDeductions*100)-Math.round(liquidFee*100)-Math.round(priorMotoboyCredit*100))/100;
  const storeCredit=Math.max(0,difference);
  const motoboyCredit=Math.max(0,-difference);
  const settlementDirection:'store_credit'|'motoboy_credit'|'settled'=storeCredit>0?'store_credit':motoboyCredit>0?'motoboy_credit':'settled';
  return {
    routes:dayRoutes,
    completedRoutes:dayRoutes.filter(route=>route.status==='fechada').length,
    deliveries:completedDeliveries,
    completedStops,
    attemptVisits,
    attemptVisitCount,
    physicalDeliveryCount,
    remunerableCount,
    includedCollectionIds,
    orderCount,
    groupedOrderCount,
    routeBreakdown,
    cashCollected,
    cashTendered,
    cashChange,
    cashInHand,
    cashHandedOverAmount,
    retainedCash,
    fee,
    totalVales,
    totalAdditions,
    liquidFee,
    excessDeductions,
    priorStoreCredit,
    priorMotoboyCredit,
    storeCredit,
    motoboyCredit,
    settlementDirection,
    mustReturn:storeCredit>0,
    balance:storeCredit||motoboyCredit,
  };
}
