import type { Motoboy, MotoboyAdjustment, MotoboySettlementAdjustment, OperationalExpense } from '@/types';

export const settlementSourceId = (motoboyId: string, operationalDate: string) =>
  `motoboy:${motoboyId}:${operationalDate}`;

export const settlementDocumentId = (sourceId: string) => `settlement-${sourceId}`;

export const pendingAdjustmentsForSettlement = (
  adjustments: MotoboyAdjustment[],
  motoboyId: string,
  operationalDate: string,
) => adjustments.filter((item) =>
  item.motoboy_id === motoboyId &&
  item.operational_date === operationalDate &&
  item.status === 'pending',
);

export const settlementAdjustmentSnapshot = (
  adjustments: MotoboyAdjustment[],
): MotoboySettlementAdjustment[] => adjustments.map(({ id, kind, direction, category_id, category_label, description, amount,stock_supply_id }) => ({
  ...(stock_supply_id?{stock_supply_id}:{}),
  id,
  kind,
  direction,
  category_id,
  category_label,
  description,
  amount,
}));

export const isClosedSettlement = (expense?: OperationalExpense) =>
  expense?.source_kind === 'motoboy_settlement';

/** Closure must include all observed pending adjustments, not just those visible in stale UI. */
export function assertCompleteSettlementAdjustments(required:readonly string[],included:ReadonlySet<string>,exact=false){
 const pending=new Set(required);
 if([...pending].some(id=>!included.has(id))||(exact&&[...included].some(id=>!pending.has(id))))throw Error('Há ajustes novos ou alterados em outro aparelho. Atualize a conferência antes de fechar.');
}
export function samePendingAdjustmentIntent(a:MotoboyAdjustment,b:MotoboyAdjustment){
 return a.status==='pending'&&b.status==='pending'&&['id','motoboy_id','operational_date','kind','direction','amount','description','category_id','category_label','return_delivery_id','return_visit_id','return_attempt_id','author_uid'].every(key=>Object.is(a[key as keyof MotoboyAdjustment]??null,b[key as keyof MotoboyAdjustment]??null));
}
export function settlementReceiptDate(receipt:OperationalExpense):string{
 if(/^\d{4}-\d{2}-\d{2}$/.test(receipt.operational_date||''))return receipt.operational_date!;
 const parsed=new Date(receipt.occurred_at);
 return Number.isFinite(parsed.getTime())?new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(parsed):'';
}
export function assertExplicitSettlementDisposition(expense:OperationalExpense){
 if((expense.schema_version??0)<3)return;
 const balance=expense.settlement_cash_balance;
 const state=expense.settlement_balance_disposition;
 if(typeof balance!=='number'||!Number.isFinite(balance)||balance<0||expense.settlement_cash_conference_confirmed!==true||
   (balance===0?(state!=='zero'||expense.settlement_carry_forward!==false):(state!=='settled'&&state!=='carry_forward')||expense.settlement_carry_forward!==(state==='carry_forward')))
  throw Error('Confirme a conferência física e a destinação da diferença antes de registrar o acerto.');
}

/** V4 snapshots pin collection identity and the tariff read by the operator.
 * This guard runs inside the existing transaction, before any receipt/adjustment write.
 * Older receipts are immutable and not reinterpreted. */
export function assertSettlementQuotaSnapshot(expense:OperationalExpense,driver:Motoboy,remoteAdjustments:readonly MotoboyAdjustment[]){
 const zeroCollections=remoteAdjustments.filter(r=>r.stock_supply_id&&r.id==='purchase-freight-'+r.stock_supply_id&&r.kind==='extra_service'&&r.direction==='addition'&&r.amount===0);
 if(zeroCollections.length&&(!(driver.type==='fixo'&&(driver.payment_rule?.type==='fixed'||driver.payment_rule?.type==='fixed_plus_variable'))||(expense.schema_version??0)<4))throw Error('Coleta sem taxa separada exige regra fixa e acerto compatível.');
 if((expense.schema_version??0)<4)return;
 const snapshot=expense.settlement_driver_rule;
 const keys=['type','fixed_amount','threshold','extra_fee','delivery_fee','redelivery_fee'] as const;
 if(!snapshot||snapshot.type!==driver.type||keys.some(k=>(snapshot.payment_rule?.[k]??null)!==(driver.payment_rule?.[k]??null)))throw Error('Regra de pagamento alterada em outro aparelho. Atualize o acerto.');
 const rows=expense.settlement_adjustments;
 if(!Array.isArray(rows)||rows.length!==remoteAdjustments.length||new Set(rows.map(r=>r.id)).size!==rows.length||remoteAdjustments.some(r=>!rows.some(s=>s.id===r.id&&s.stock_supply_id===r.stock_supply_id&&s.amount===r.amount&&s.kind===r.kind&&(s.direction||'')===(r.direction||''))))throw Error('Ajustes do recibo não correspondem à confirmação remota.');
 const quota=driver.type==='fixo'&&(driver.payment_rule?.type==='fixed'||driver.payment_rule?.type==='fixed_plus_variable');
 const expected=quota?[...new Set(remoteAdjustments.filter(r=>r.stock_supply_id&&r.id==='purchase-freight-'+r.stock_supply_id&&r.kind==='extra_service'&&r.direction==='addition'&&Number.isFinite(r.amount)&&r.amount>=0).map(r=>r.id))].sort():[];
 const included=expense.settlement_included_collection_ids;
 const visits=expense.settlement_delivery_count;
 if(!Array.isArray(included)||JSON.stringify([...included].sort())!==JSON.stringify(expected)||typeof visits!=='number'||!Number.isSafeInteger(visits)||visits<0||expense.settlement_remunerable_count!==visits+expected.length)throw Error('Coletas e serviços remuneráveis divergentes. Atualize o acerto.');
 const gross=expense.settlement_gross_amount;
 if(typeof gross!=='number'||!Number.isFinite(gross)||gross<0||expense.amount!==gross)throw Error('Valor bruto do acerto inválido.');
 if(expected.length){
  const rule=driver.payment_rule!;
  const amount=(rule.fixed_amount||0)+(rule.type==='fixed_plus_variable'?Math.max(0,visits+expected.length-(rule.threshold||0))*(rule.extra_fee||0):0);
  if(Math.round(gross*100)!==Math.round(amount*100))throw Error('Diária divergente da franquia contratada.');
 }
 const excluded=new Set(expected);
 const additions=remoteAdjustments.filter(r=>r.direction==='addition'&&!excluded.has(r.id)).reduce((n,r)=>n+r.amount,0);
 const deductions=remoteAdjustments.filter(r=>r.direction!=='addition').reduce((n,r)=>n+r.amount,0);
 const net=Math.round(gross*100)+Math.round(additions*100)-Math.round(deductions*100);
 if(!Number.isFinite(net)||expense.settlement_net_payable!==Math.max(0,net)/100||expense.settlement_excess_deductions!==Math.max(0,-net)/100)throw Error('Líquido do acerto divergente dos ajustes confirmados.');
}
