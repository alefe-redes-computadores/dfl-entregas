import type { OperationalExpense, MotoboyAdjustment, Motoboy, StockSupply } from '@/types';
import {collectionUsesFixedQuota,fixedQuotaCollectionIds,operationalDateKey} from '@/lib/motoboy-analytics';
import { pendingAdjustmentsForSettlement, settlementSourceId } from '@/lib/motoboy-settlement-authority';
import {settlementMessageText,type SettlementEntry} from '@/lib/operation/settlement-message';
export type RecordedSettlementRow={label:string;value:string};
/** A receipt is not a calculation with today's rules. Missing fields remain unknown. */
export function recordedSettlementRows(expense:OperationalExpense,detailed=false):RecordedSettlementRow[]{
 const rows:RecordedSettlementRow[]=[];
 const money=(label:string,value:unknown)=>{if(typeof value==='number'&&Number.isFinite(value)&&value>=0)rows.push({label,value:value.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})});};
 const count=(label:string,value:unknown)=>{if(typeof value==='number'&&Number.isSafeInteger(value)&&value>=0)rows.push({label,value:String(value)});};
 money(typeof expense.settlement_gross_amount==='number'?'Custo bruto registrado':'Valor original registrado',expense.settlement_gross_amount??expense.amount);
 money('Líquido registrado',expense.settlement_net_payable);
 money('Abatimentos excedentes',expense.settlement_excess_deductions);
 money('Saldo anterior da loja',expense.settlement_prior_store_credit);
 money('Saldo anterior do motoboy',expense.settlement_prior_motoboy_credit);
 count('Rotas registradas',expense.settlement_route_count);
 count('Visitas registradas',expense.settlement_delivery_count);
 if(Array.isArray(expense.settlement_included_collection_ids))count('Coletas incluídas na diária',expense.settlement_included_collection_ids.length);
 count('Serviços na regra registrada',expense.settlement_remunerable_count);
 money('Recebido dos clientes',expense.settlement_cash_in_hand);
 money('Troco registrado',expense.settlement_cash_change);
 money('Total dos pedidos em dinheiro',expense.settlement_cash_collected);
 money('Devolvido à loja',expense.settlement_cash_handed_over_amount);
 money('Retido pelo motoboy',expense.settlement_cash_retained);
 money(expense.settlement_direction==='store_credit'?'Diferença a devolver à loja':expense.settlement_direction==='motoboy_credit'?'Diferença a pagar ao motoboy':'Diferença calculada no registro',expense.settlement_cash_balance);
 if(expense.settlement_cash_conference_confirmed===true)rows.push({label:'Conferência de caixa',value:'Confirmada pelo operador'});
 if(expense.settlement_balance_disposition==='settled')rows.push({label:'Quitação da diferença',value:'Declarada pelo operador; sem comprovante bancário automático'});
 if(expense.settlement_balance_disposition==='zero')rows.push({label:'Diferença',value:'Zero no registro confirmado'});
 if(expense.settlement_carry_forward===true){
  money('Saldo da loja transportado',expense.settlement_store_credit);
  money('Saldo do motoboy transportado',expense.settlement_motoboy_credit);
  rows.push({label:'Condição original',value:'Saldo transportado; conferir conciliação posterior'});
 }else if(expense.settlement_carry_forward===false)rows.push({label:'Condição original',value:'Sem transporte de saldo no registro'});
 else rows.push({label:'Condição original',value:'Transporte de saldo não informado'});
 if(detailed){
  if(Array.isArray(expense.settlement_adjustments)){
   const included=new Set(expense.settlement_included_collection_ids||[]);
   for(const item of expense.settlement_adjustments){
     if(included.has(item.id))rows.push({label:item.description||'Coleta Rota 0',value:'1 serviço na diária · sem acréscimo separado'});
     else money((item.direction==='addition'?'Acréscimo · ':'Abatimento · ')+(item.description||'Motivo não informado'),item.amount);
   }
   if(!expense.settlement_adjustments.length)rows.push({label:'Ajustes',value:'Nenhum no registro'});
  }else rows.push({label:'Ajustes',value:'Discriminação não registrada'});
 }
 return rows;
}
/** Itens do recibo que mudam o líquido; coleta dentro da franquia não vira acréscimo. */
export function recordedSettlementEntries(expense:OperationalExpense):SettlementEntry[]{
 const included=new Set(expense.settlement_included_collection_ids||[]);
 return (expense.settlement_adjustments||[]).filter(item=>!included.has(item.id))
  .map(item=>({label:item.description?.trim()||item.category_label||(item.direction==='addition'?'Acréscimo':'Abatimento'),amount:item.amount,direction:item.direction==='addition'?'addition' as const:'deduction' as const}));
}
export function recordedSettlementText(expense:OperationalExpense,name:string,date:string):string{
 const direction=expense.settlement_direction,carried=expense.settlement_carry_forward===true,settled=expense.settlement_balance_disposition==='settled';
 const open=!carried&&!settled&&expense.settlement_balance_disposition!=='zero';
 const carriedAmount=direction==='store_credit'?expense.settlement_store_credit:direction==='motoboy_credit'?expense.settlement_motoboy_credit:undefined;
 const notes=[
  Array.isArray(expense.settlement_adjustments)?'':'Acréscimos e abatimentos não foram detalhados neste registro.',
  carried||expense.settlement_carry_forward===false?'':'Este registro não informa se ficou saldo para depois.',
 ].filter(Boolean);
 return settlementMessageText({
  name:expense.motoboy_name?.trim()||name,date,
  routes:expense.settlement_route_count,stops:expense.settlement_delivery_count,
  collections:expense.settlement_included_collection_ids?.length,
  dailyFee:expense.settlement_gross_amount,
  entries:recordedSettlementEntries(expense),
  net:expense.settlement_net_payable,recordedAmount:expense.settlement_gross_amount??expense.amount,
  excessDeductions:expense.settlement_excess_deductions,
  priorStoreCredit:expense.settlement_prior_store_credit,priorRiderCredit:expense.settlement_prior_motoboy_credit,
  cashReceived:expense.settlement_cash_in_hand,cashChange:expense.settlement_cash_change,
  cashReturned:expense.settlement_cash_handed_over_amount,cashKept:expense.settlement_cash_retained,
  due:open&&(direction==='store_credit'||direction==='motoboy_credit')&&typeof expense.settlement_cash_balance==='number'?{to:direction==='store_credit'?'store':'rider',amount:expense.settlement_cash_balance}:undefined,
  carried:carried&&carriedAmount!==undefined?{from:direction==='store_credit'?'store':'rider',amount:carriedAmount}:undefined,
  settled,notes,
 });
}

/** Read-only projection for CTX02. Never use the current tariff to reconstruct a receipt,
 * and never treat an outstanding calculated difference as an executed payment. */
export function driverSettlementContext(expenses:readonly OperationalExpense[],adjustments:MotoboyAdjustment[],driverId:string,date:string,driver?:Motoboy){
 const sourceId=settlementSourceId(driverId,date);
 const candidates=expenses.filter(e=>e.source_kind==='motoboy_settlement'&&e.source_id===sourceId);
 const valid=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)&&value>=0?value:null;
 const sum=(rows:readonly {amount:number}[])=>{
  if(rows.some(r=>valid(r.amount)===null))return null;
  const cents=rows.reduce((total,r)=>total+Math.round(r.amount*100),0);
  return Number.isSafeInteger(cents)?cents/100:null;
 };
 const conflict=candidates.length>1||candidates.some(e=>e.motoboy_id!==driverId||(e.operational_date!=null&&e.operational_date!==date));
 const receipt=!conflict&&candidates.length===1?candidates[0]:undefined;
 const pending=pendingAdjustmentsForSettlement(adjustments,driverId,date);
 const rows=receipt?receipt.settlement_adjustments:pending;
 const unique=Array.isArray(rows)&&new Set(rows.map(r=>r.id)).size===rows.length;
 const advances=unique?sum(rows!.filter(r=>r.kind==='advance'&&r.direction==='deduction')):null;
 const deductions=unique?sum(rows!.filter(r=>r.direction!=='addition')):null;
 const included=new Set(receipt?(receipt.settlement_included_collection_ids||[]):driver?fixedQuotaCollectionIds(driver,pending):[]);
 const additions=unique?sum(rows!.filter(r=>r.direction==='addition'&&!included.has(r.id))):null;
 const carried=receipt?.settlement_carry_forward===true;
 const disposition=receipt?.settlement_balance_disposition;
 const carryAmount=carried&&receipt?.settlement_direction==='store_credit'?valid(receipt.settlement_store_credit):carried&&receipt?.settlement_direction==='motoboy_credit'?valid(receipt.settlement_motoboy_credit):null;
 const state=conflict?'conflict':!receipt?'unconfirmed':carried?'carried':disposition==='settled'&&receipt.settlement_cash_conference_confirmed===true?'declared_settled':disposition==='zero'&&receipt.settlement_cash_conference_confirmed===true&&receipt.settlement_cash_balance===0?'zero':'recorded';
 return {state,receipt,net:valid(receipt?.settlement_net_payable),gross:valid(receipt?.settlement_gross_amount??receipt?.amount),advances,deductions,additions,carryAmount,carryDirection:carried?receipt?.settlement_direction:undefined,recordedStops:valid(receipt?.settlement_delivery_count),recordedRoutes:valid(receipt?.settlement_route_count)};
}

/** One collection presentation authority. A closed receipt takes precedence over
 * the current driver's tariff; a missing/conflicting link is never a payment. */
export function collectionCompensationContext(supply:StockSupply,driver:Motoboy|undefined,expenses:readonly OperationalExpense[]){
 const id=supply.freight_posting_id||'purchase-freight-'+supply.id;
 const date=supply.freight_operational_date||(Number.isFinite(Date.parse(supply.occurred_at))?operationalDateKey(supply.occurred_at):'');
 const exact=expenses.filter(e=>e.source_kind==='motoboy_settlement'&&e.source_id===settlementSourceId(supply.freight_motoboy_id||'',date));
 const quota=Boolean(driver&&driver.id===supply.freight_motoboy_id&&collectionUsesFixedQuota(driver));
 const amount=typeof supply.transport_amount==='number'&&Number.isFinite(supply.transport_amount)&&supply.transport_amount>=0?supply.transport_amount:null;
 const money=(v:number|null)=>v===null?'Valor não confirmado':v.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
 const unknown={mode:'unknown' as const,label:'Conferir remuneração',value:'Não confirmada',detail:'Vínculo do acerto não comprovado; consulte o registro original.',closed:exact.length>0,quota:false};
 if(!date||!supply.freight_motoboy_id||supply.freight_kind!=='motoboy')return unknown;
 if(exact.length){
  if(exact.length!==1||exact[0].motoboy_id!==supply.freight_motoboy_id||(exact[0].operational_date&&exact[0].operational_date!==date)||!supply.freight_posted_at||id!=='purchase-freight-'+supply.id)return unknown;
  const receipt=exact[0],matches=receipt.settlement_adjustments?.filter(a=>a.id===id&&a.stock_supply_id===supply.id&&a.direction==='addition');
  if(matches?.length!==1)return unknown;
  if(receipt.settlement_included_collection_ids?.includes(id))return {mode:'quota' as const,label:'Remuneração registrada',value:'1 serviço na diária',detail:'Incluída na franquia no recibo original, sem taxa separada. Não comprova pagamento.',closed:true,quota:true};
  const saved=matches[0].amount;
  if(!Number.isFinite(saved)||saved<=0)return unknown;
  return {mode:'separate' as const,label:'Taxa no recibo original',value:money(Number.isFinite(saved)&&saved>=0?saved:null),detail:'Acréscimo registrado no acerto original. Não comprova pagamento.',closed:true,quota:false};
 }
 if(!driver||driver.id!==supply.freight_motoboy_id)return {...unknown,closed:false};
 if(quota)return {mode:'quota' as const,label:'Regra de remuneração',value:'1 serviço na diária',detail:supply.freight_posted_at?'Coleta registrada para conferência da franquia; não é pagamento.':'Entra na franquia após recebimento. Excedente pela regra individual.',closed:false,quota:true};
 return {mode:'separate' as const,label:'Taxa de coleta',value:money(amount),detail:supply.freight_posted_at?'Taxa registrada para o acerto; não comprova pagamento.':'Taxa separada após confirmação do recebimento.',closed:false,quota:false};
}
