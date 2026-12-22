import type { StockSupply, Motoboy, MotoboyAdjustment, OperationalExpense } from '@/types';
import { dateKey } from '@/lib/operational-time';

export type FreightKind = 'legacy' | 'motoboy' | 'uber';
export const freightPostingId=(supplyId:string)=>`purchase-freight-${supplyId}`;
export const freightSourceId=(supplyId:string)=>`purchase-freight:${supplyId}`;
export const structuredFreight=(s:Pick<StockSupply,'freight_kind'>)=>s.freight_kind==='motoboy'||s.freight_kind==='uber';
export const freightReceived=(s:Pick<StockSupply,'status'>)=>s.status==='recebido'||s.status==='conferido';
const cents=(n:number|undefined)=>Number.isFinite(n)?Math.round(Number(n)*100):0;
/** New structured postings must reconcile real, nonnegative integer cents.
 * Never turn NaN, missing product values or fractional cents into zero.
 * An absent optional legacy other_costs field still means no other cost. */
export function assertFreightAmount(s:StockSupply){
  if(!structuredFreight(s))return;
  const values=[s.total_amount,s.products_amount,s.transport_amount,s.other_costs??0];
  const valid=values.every(value=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&
    Number.isSafeInteger(cents(value))&&Math.abs(value-cents(value)/100)<=1e-8);
  const [total,products,transport,other]=values.map(cents);
  if(!valid||!Number.isSafeInteger(products+transport+other)||total!==products+transport+other)
    throw Error('Confira o total da compra e os custos do frete.');
}
export function allowsZeroCollectionFee(driver:Pick<Motoboy,'type'|'payment_rule'>|undefined){return driver?.type==='fixo'&&(driver.payment_rule?.type==='fixed'||driver.payment_rule?.type==='fixed_plus_variable');}
export function validateFreight(s:StockSupply,driver?:Motoboy){
  if(!structuredFreight(s))return;
  assertFreightAmount(s);
  if(!s.id||!s.supplier_id||!s.supplier?.trim())throw Error('Selecione o fornecedor da coleta/frete.');
  if(!Number.isFinite(s.transport_amount)||Number(s.transport_amount)<0||(!cents(s.transport_amount)&&!(s.freight_kind==='motoboy'&&allowsZeroCollectionFee(driver))))throw Error('Informe o valor do frete.');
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
  return {id:`rota-0:${supply.id}`,supplyId:supply.id,label:'Rota 0 · Coleta',supplierId:supply.supplier_id,supplier:supply.supplier||'Fornecedor',motoboyId:supply.freight_motoboy_id,motoboyName:supply.freight_motoboy_name||'Motoboy',amount:cents(supply.transport_amount)/100,date:dateKey(supply.occurred_at),status:supply.status,received:freightReceived(supply),hasItems:Array.isArray(supply.items)&&supply.items.length>0,feeOnly:Array.isArray(supply.items)&&supply.items.length===0&&supply.products_amount===0,posted:Boolean(supply.freight_posted_at),integrated:Boolean(supply.stock_integrated_at&&!supply.stock_reversed_at),reversed:Boolean(supply.stock_reversed_at),paymentState:supply.collection_payment_state||'unknown',paymentAmount:supply.collection_payment_amount||0};
}
/** Manual dispatch only. Never imply a customer order, payment or message delivery. */
export function pickupDispatchMessage(row:NonNullable<ReturnType<typeof pickupRouteProjection>>, location:{address?:string;mapsUrl?:string|null;includeFee?:boolean;fixedQuota?:boolean;driverType?:Motoboy['type'];storeAddress?:string;observation?:string;reference?:string;items?:{name:string;quantity:number;unit:string}[]}){
  const date=row.date.split('-').reverse().join('/');
  const lines=['*DFL · ORDEM DE COLETA / ROTA 0*','',`*Fornecedor:* ${row.supplier}`,`*Motoboy:* ${row.motoboyName}`,`*Data:* ${date}`];
  if(row.paymentState==='paid')lines.push('*Pagamento no fornecedor:* Já pago — apenas retirar.');
  else if(row.paymentState==='pay_on_pickup')lines.push(Number.isFinite(row.paymentAmount)&&row.paymentAmount>0?'*Pagar ao fornecedor:* '+row.paymentAmount.toLocaleString('pt-BR',{style:'currency',currency:'BRL'}):'*Pagamento no fornecedor:* Valor a confirmar com a loja antes de pagar.');
  else lines.push('*Pagamento no fornecedor:* Confirmar com a loja antes de pagar.');
  if(location.fixedQuota===true&&location.driverType==='fixo')lines.push('Remuneração: 1 serviço na diária contratada após recebimento; excedentes conforme a regra cadastrada.');
  else if(location.includeFee!==false||location.driverType==='avulso')lines.push('*Taxa do serviço:* '+row.amount.toLocaleString('pt-BR',{style:'currency',currency:'BRL'}));
  if(location.address?.trim())lines.push(`*Destino:* ${location.address.trim()}`);
  else lines.push('Destino a confirmar com a loja.');
  if(location.mapsUrl)lines.push('', '*Mapa (confira o destino):*',location.mapsUrl);
  const items=location.items?.filter(item=>item.name.trim()&&Number.isFinite(item.quantity)&&item.quantity>0);
  if(items?.length)lines.push('','*Itens para retirada:*',...items.map(item=>'- '+item.quantity.toLocaleString('pt-BR')+' '+item.unit+' · '+item.name.trim()));
  if(location.reference?.trim())lines.push('','*Referências conferidas:*',location.reference.trim());
  if(location.observation?.trim())lines.push('','*Instruções conferidas:*',location.observation.trim());
  lines.push('', '*Levar à Da Família Lanches*'+(location.driverType==='avulso'&&location.storeAddress?.trim()?' · '+location.storeAddress.trim():''));
  return lines.join('\n');
}
/** A posted Uber fee is one expense and one component of the gross purchase.
 * The stock ledger uses product-line unit costs, not transport. Correct only
 * the transport component and expense together, never quantities, items or IDs. */
export function planLinkedUberCorrection(supply:StockSupply,expense:OperationalExpense,input:{expectedUpdatedAt:string;amount:number;reason:string;now:string;actor:{uid:string;name?:string}}){
  const reason=input.reason.trim(),amountCents=cents(input.amount),oldCents=cents(expense.amount);
  if(!input.actor.uid||!Number.isFinite(Date.parse(input.now)))throw Error('Autor da correção não identificado.');
  if(!input.expectedUpdatedAt||expense.updated_at!==input.expectedUpdatedAt)throw Error('Despesa alterada em outro aparelho. Atualize antes de corrigir.');
  if(supply.freight_kind!=='uber'||!freightReceived(supply)||!supply.freight_posted_at||
     supply.freight_posting_id!==expense.id||expense.id!==freightPostingId(supply.id)||
     expense.source_id!==freightSourceId(supply.id)||expense.source_kind!=='manual'||expense.type!=='frete'||
     expense.occurred_at!==supply.occurred_at||expense.motoboy_id||
     !Number.isFinite(expense.amount)||oldCents<=0||cents(supply.transport_amount)!==oldCents)
    throw Error('Vínculo financeiro divergente. Não foi feita nenhuma alteração.');
  assertFreightAmount(supply);
  if(!Number.isFinite(input.amount)||!Number.isSafeInteger(amountCents)||amountCents<=0||Math.abs(input.amount-amountCents/100)>1e-8)
    throw Error('Informe um valor positivo com até duas casas decimais.');
  if(amountCents===oldCents)throw Error('O valor informado é igual ao atual.');
  if(reason.length<3||reason.length>300)throw Error('Informe o motivo da correção (3 a 300 caracteres).');
  const history=expense.freight_corrections??[];
  if(!Array.isArray(history)||history.length>=100)throw Error('Histórico de correções requer revisão administrativa.');
  const nextTotal=cents(supply.total_amount)-oldCents+amountCents;
  if(!Number.isSafeInteger(nextTotal)||nextTotal<amountCents)throw Error('Total financeiro inválido.');
  const amount=amountCents/100;
  const previousClock=Date.parse(expense.updated_at);
  const at=new Date(Math.max(Date.parse(input.now),Number.isFinite(previousClock)?previousClock+1:0)).toISOString();
  const supplyPatch={transport_amount:amount,total_amount:nextTotal/100,updated_at:at};
  const correction={previous_amount:oldCents/100,next_amount:amount,reason,at,actor_uid:input.actor.uid,...(input.actor.name?{actor_name:input.actor.name}:{})};
  const expensePatch={amount,updated_at:at,freight_corrections:[...history,correction]};
  const nextSupply={...supply,...supplyPatch};
  assertFreightAmount(nextSupply);
  if(stockPurchaseAccountingTotal(nextSupply)!==stockPurchaseAccountingTotal(supply))
    throw Error('A correção não preservaria o custo dos produtos.');
  return {supply:nextSupply,expense:{...expense,...expensePatch},supplyPatch,expensePatch};
}
export function assertFreightIncluded(ids:readonly string[],included:ReadonlySet<string>){
  if(ids.some(id=>!included.has(id)))throw Error('Uma coleta foi lançada no acerto. Atualize antes de fechar.');
}

/** A copy of a completed collection is evidence, never a fresh dispatch instruction.
 * Do not include settlement values, payment instructions or internal observations. */
export function pickupHistoryMessage(row:NonNullable<ReturnType<typeof pickupRouteProjection>>,location:{address?:string;mapsUrl?:string|null}){
 if(!row.received)throw Error('O recebimento ainda não foi registrado.');
 const lines=['*DFL · REGISTRO DE COLETA / ROTA 0*','Recebimento registrado · não é uma nova ordem de coleta.', '', '*Fornecedor:* '+row.supplier,'*Motoboy:* '+row.motoboyName,'*Data:* '+row.date.split('-').reverse().join('/')];
 if(location.address?.trim())lines.push('*Endereço atual do fornecedor:* '+location.address.trim());
 if(location.mapsUrl)lines.push('*Mapa de referência:* '+location.mapsUrl);
 return lines.join('\n');
}

/** Eligibility for explicitly acknowledged physical receipt, not stock integration.
 * Fee-only legacy collections are allowed only when there is no declared product value.
 * Linked catalog IDs are verified separately by the existing stock ledger. */
export function collectionReceiptReady(supply:StockSupply):boolean{
 if(!pickupRouteProjection(supply)||freightReceived(supply)||supply.freight_posted_at||supply.stock_integrated_at||supply.stock_reversed_at)return false;
 if(!['solicitado','em_compra'].includes(supply.status)||!supply.supplier_id||!supply.supplier?.trim()||!Number.isFinite(Date.parse(supply.occurred_at)))return false;
 if(!Number.isFinite(supply.transport_amount)||Number(supply.transport_amount)<0||!Number.isFinite(supply.products_amount)||supply.products_amount<0||!Number.isFinite(supply.other_costs??0)||(supply.other_costs??0)<0)return false;
 try{assertFreightAmount(supply);}catch{return false;}
 const ids=new Set<string>();
 if(!Array.isArray(supply.items))return false;
 if(!supply.items.length)return supply.products_amount===0;
 return supply.items.every(item=>{
  if(!item.id||ids.has(item.id)||!item.name?.trim()||!Number.isFinite(item.quantity)||item.quantity<=0||Number(item.quantity.toFixed(4))<=0)return false;
  ids.add(item.id);
  return [item.unit_price,item.total_price].every(n=>n===undefined||(Number.isFinite(n)&&n>=0));
 });
}
