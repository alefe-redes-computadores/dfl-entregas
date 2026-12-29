/** Contagem fisica: digitacao humana nao e alteracao remota de saldo. */
import { parseStockQuantityInput } from '@/lib/stock-quantity';

type CountProduct = Readonly<{ id: string; current_quantity: number }>;
export type StockDraftState = Readonly<{
  quantity: number;
  expectedQuantity: number;
  display: string;
  touched: boolean;
  changed: boolean;
  conflict: boolean;
  valid: boolean;
}>;

export function stockCountDraftState(
  current: number,
  raw?: string,
  expected?: number,
): StockDraftState {
  const validReference = typeof expected === 'number' && Number.isFinite(expected);
  const reference = validReference ? expected! : current;
  // Saldo negativo é só o registro: ninguém conta "-1" na prateleira, então o campo começa vazio.
  const untyped = raw === undefined || (current < 0 && raw === String(current));
  const valid=untyped||validPhysicalCount(raw!);
  const quantity = untyped||!valid ? current : parseStockQuantityInput(raw!);
  const touched = !untyped && (!valid || quantity !== reference);
  // Entrada nao editada acompanha o saldo mais recente. Nao vira movimento ficticio.
  const expectedQuantity = touched ? reference : current;
  return {
    quantity: touched ? quantity : current,
    expectedQuantity,
    display: touched ? raw! : current < 0 ? '' : String(current),
    touched,
    changed: valid && touched && quantity !== current,
    conflict: touched && (!validReference || current !== reference),
    valid,
  };
}

export function reviewStockCountDraft<T extends CountProduct>(
  products: readonly T[],
  values: Readonly<Record<string, string>>,
  baseline: Readonly<Record<string, number>>,
) {
  const changed: T[] = [];
  const conflicts: T[] = [];
  const invalid:T[]=[];
  for (const product of products) {
    const state = stockCountDraftState(product.current_quantity, values[product.id], baseline[product.id]);
    if(!state.valid)invalid.push(product);
    if (state.changed) changed.push(product);
    if (state.conflict) conflicts.push(product);
  }
  return { changed, conflicts, invalid };
}

/** Never turn blank, malformed or negative input into a physical zero. */
export function validPhysicalCount(raw:string):boolean{
 const v=raw.trim();
 return /^(?:\d+(?:[.,]\d{1,4})?|[.,]\d{1,4})$/.test(v)&&Number.isFinite(Number(v.replace(',','.')));
}
export function validCountReason(value:unknown):boolean{
 return typeof value==='string'&&value.trim().length>=3&&value.trim().length<=180;
}
export function reviewedStockCount<T extends CountProduct>(products:readonly T[],values:Readonly<Record<string,string>>,baseline:Readonly<Record<string,number>>,reviewed:Readonly<Record<string,boolean>>){
 const result:Record<string,boolean>={};
 for(const p of products){
  const state=stockCountDraftState(p.current_quantity,values[p.id],baseline[p.id]);
  if(reviewed[p.id]&&state.valid&&!state.conflict&&baseline[p.id]===p.current_quantity&&state.quantity>=0)result[p.id]=true;
 }
 return result;
}
export const STOCK_COUNT_SESSION_BASE='dfl-stock-count-session-v2';
