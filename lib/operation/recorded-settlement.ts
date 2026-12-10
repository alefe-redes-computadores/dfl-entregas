import type { OperationalExpense } from '@/types';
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
 money('Recebido em espécie',expense.settlement_cash_in_hand);
 money('Troco registrado',expense.settlement_cash_change);
 money('Líquido em espécie',expense.settlement_cash_collected);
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
   for(const item of expense.settlement_adjustments)money((item.direction==='addition'?'Acréscimo · ':'Abatimento · ')+(item.description||'Motivo não informado'),item.amount);
   if(!expense.settlement_adjustments.length)rows.push({label:'Ajustes',value:'Nenhum no registro'});
  }else rows.push({label:'Ajustes',value:'Discriminação não registrada'});
 }
 return rows;
}
export function recordedSettlementText(expense:OperationalExpense,name:string,date:string):string{
 const label=expense.motoboy_name?.trim()||name;
 return ['*ACERTO REGISTRADO · DFL ENTREGAS*',label,date.split('-').reverse().join('/'),...recordedSettlementRows(expense,true).map(r=>r.label+': '+r.value),'Valores do registro original. Não comprovam transferência posterior. Detalhes de rota e pedidos não foram congelados neste recibo.'].join('\n');
}
