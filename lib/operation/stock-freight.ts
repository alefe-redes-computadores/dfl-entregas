import type { StockSupply, Motoboy, MotoboyAdjustment, OperationalExpense } from '@/types';
import { dateKey } from '@/lib/operational-time';

export type FreightKind = 'legacy' | 'motoboy' | 'uber';
export const freightPostingId=(supplyId:string)=>`purchase-freight-${supplyId}`;
export const freightSourceId=(supplyId:string)=>`purchase-freight:${supplyId}`;
export const structuredFreight=(s:Pick<StockSupply,'freight_kind'>)=>s.freight_kind==='motoboy'||s.freight_kind==='uber';
export const freightReceived=(s:Pick<StockSupply,'status'>)=>s.status==='recebido'||s.status==='conferido';
const cents=(n:number|undefined)=>Number.isFinite(n)?Math.round(Number(n)*100):0;
export function assertFreightAmount(s:StockSupply){
  if(structuredFreight(s)&&(!Number.isFinite(s.total_amount)||cents(s.total_amount)!==cents(s.products_amount)+cents(s.transport_amount)+cents(s.other_costs)))throw Error('Confira o total da compra e os custos do frete.');
}
export function validateFreight(s:StockSupply,driver?:Motoboy){
  if(!structuredFreight(s))return;
  assertFreightAmount(s);
  if(!s.id||!s.supplier_id||!s.supplier?.trim())throw Error('Selecione o fornecedor da coleta/frete.');
  if(!Number.isFinite(s.transport_amount)||cents(s.transport_amount)<=0)throw Error('Informe o valor do frete.');
  if(!Number.isFinite(Date.parse(s.occurred_at)))throw Error('Informe a data válida do frete.');
  if(s.freight_kind==='motoboy'&&(!driver||driver.id!==s.freight_motoboy_id||!driver.active||driver.settlement_required===false))throw Error('Escolha um motoboy ativo com acerto habilitado.');
}
export function assertPostedFreightUnchanged(previous:StockSupply,next:StockSupply){
  if(!previous.freight_posted_at)return;
  assertFreightAmount(next);
  if(previous.freight_kind!==next.freight_kind||previous.freight_motoboy_id!==next.freight_motoboy_id||previous.supplier_id!==next.supplier_id||previous.occurred_at!==next.occurred_at||cents(previous.transport_amount)!==cents(next.transport_amount)||!freightReceived(next)){
    throw Error('Frete já lançado. Preserve a compra e o lançamento financeiro para correção auditável.');
  }
}
/** Plan one confirmed freight event. Never generate a commercial order or a customer delivery. */
export function planPurchaseFreight(supply:StockSupply,driver:Motoboy|undefined,now:string,actor?:{uid?:string;name?:string}):{supply:StockSupply;adjustment?:MotoboyAdjustment;expense?:OperationalExpense}{
  if(!structuredFreight(supply))return {supply};
  if(supply.freight_posted_at)return {supply};
  validateFreight(supply,driver);
  const resolved={...supply,freight_motoboy_name:supply.freight_kind==='motoboy'?driver!.name:'',freight_motoboy_id:supply.freight_kind==='motoboy'?driver!.id:''};
  if(!freightReceived(resolved))return {supply:resolved};
  const id=freightPostingId(resolved.id),amount=cents(resolved.transport_amount)/100;
  const date=dateKey(resolved.occurred_at);
  const saved={...resolved,freight_posting_id:id,freight_posted_at:now,freight_operational_date:date};
  if(saved.freight_kind==='motoboy'){
    return {supply:saved,adjustment:{id,stock_supply_id:saved.id,kind:'extra_service',direction:'addition',description:`Coleta Rota 0 · ${saved.supplier}`,amount,motoboy_id:driver!.id,motoboy_name:driver!.name,operational_date:date,status:'pending',author_uid:actor?.uid,author_name:actor?.name,created_at:now,updated_at:now}};
  }
  return {supply:saved,expense:{id,source_id:freightSourceId(saved.id),source_kind:'manual',type:'frete',description:`Uber · ${saved.supplier}`,amount,operational_date:date,occurred_at:saved.occurred_at,created_at:now,updated_at:now}};
}
/** Gross purchase stays visible. For Uber only, its separately booked expense owns that cost. */
export function stockPurchaseAccountingTotal(supply:StockSupply){
  const linkedUber=supply.freight_kind==='uber'&&Boolean(supply.freight_posted_at)&&supply.freight_posting_id===freightPostingId(supply.id);
  const gross=cents(supply.total_amount);
  return Math.max(0,gross-(linkedUber?cents(supply.transport_amount):0))/100;
}
export function pickupRouteProjection(supply:StockSupply){
  if(supply.freight_kind!=='motoboy'||!supply.freight_motoboy_id)return null;
  return {id:`rota-0:${supply.id}`,supplyId:supply.id,label:'Rota 0 · Coleta',supplierId:supply.supplier_id,supplier:supply.supplier||'Fornecedor',motoboyId:supply.freight_motoboy_id,motoboyName:supply.freight_motoboy_name||'Motoboy',amount:cents(supply.transport_amount)/100,date:dateKey(supply.occurred_at),status:supply.status,received:freightReceived(supply),posted:Boolean(supply.freight_posted_at)};
}
/** Manual dispatch only. Never imply a customer order, payment or message delivery. */
export function pickupDispatchMessage(row:NonNullable<ReturnType<typeof pickupRouteProjection>>, location:{address?:string;mapsUrl?:string|null}){
  const date=row.date.split('-').reverse().join('/');
  const lines=['*DFL · ORDEM DE COLETA / ROTA 0*','',`*Fornecedor:* ${row.supplier}`,`*Motoboy:* ${row.motoboyName}`,`*Data:* ${date}`,`*Taxa do serviço:* ${row.amount.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}`];
  if(location.address?.trim())lines.push(`*Destino:* ${location.address.trim()}`);
  else lines.push('Destino a confirmar com a loja.');
  if(location.mapsUrl)lines.push('', '*Mapa (confira o destino):*',location.mapsUrl);
  lines.push('', 'Retirar a compra no fornecedor e levar à Da Família Lanches. Avise a loja ao retornar.');
  return lines.join('\n');
}
export function assertFreightIncluded(ids:readonly string[],included:ReadonlySet<string>){
  if(ids.some(id=>!included.has(id)))throw Error('Uma coleta foi lançada no acerto. Atualize antes de fechar.');
}
