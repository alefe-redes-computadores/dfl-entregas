import type { MotoboyAdjustment, MotoboySettlementAdjustment, OperationalExpense } from '@/types';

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
