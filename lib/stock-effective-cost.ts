/** EI03/EI04 — custo efetivo e comparação. Precisão interna total; arredondamento só na exibição. */
export type EffectiveCostInput = { quantity: number; unitPrice: number; freight?: number; otherCosts?: number; discount?: number };
const nonnegativeFinite = (n: number) => Number.isFinite(n) && n >= 0;
const positiveFinite = (n: number) => Number.isFinite(n) && n > 0;
export const effectiveCost = (input: EffectiveCostInput) => {
  const { quantity, unitPrice } = input;
  const freight = input.freight ?? 0;
  const otherCosts = input.otherCosts ?? 0;
  const discount = input.discount ?? 0;
  if (!positiveFinite(quantity) || ![unitPrice, freight, otherCosts, discount].every(nonnegativeFinite)) return null;
  const total = quantity * unitPrice + freight + otherCosts - discount;
  const unit = total / quantity;
  // A purchase cannot be a negative or non-finite cost. Do not emit a
  // misleading historical reference when the current input is invalid.
  if (!nonnegativeFinite(total) || !nonnegativeFinite(unit)) return null;
  return { total, unit };
};
/** Diferença contra uma referência histórica (nunca oferta atual). `saving` só é potencial. */
export const compareToReference = (unit: number, referenceUnit: number, quantity: number) => {
  if (!positiveFinite(referenceUnit) || !positiveFinite(quantity) || !nonnegativeFinite(unit)) return null;
  const perUnit = unit - referenceUnit;
  const absolute = perUnit * quantity;
  const percent = (perUnit / referenceUnit) * 100;
  const potentialSaving = Math.max(0, perUnit) * quantity;
  if (![absolute, percent, potentialSaving].every(Number.isFinite)) return null;
  return { absolute, percent, potentialSaving };
};

/** Compare prices already expressed per displayed unit (kg/L rather than g/ml). */
export function compareDisplayedReference(unit:number,reference:number,quantity:number,displayUnit:string){
  if(!['kg','l','g','ml'].includes(displayUnit)&&!Number.isSafeInteger(quantity))return null;
  return compareToReference(unit,reference,quantity);
}
/** Only coherent received purchase totals justify effective landed-cost allocation.
 * Missing or unreconciled line values return no estimate, never a zero freight assumption. */
export function effectiveSupplyUnitCosts(supply:{
  items:readonly {quantity:number;total_price?:number}[];
  products_amount:number;transport_amount?:number;other_costs?:number;total_amount:number
}):number[]|null {
  const net=supply.products_amount,freight=supply.transport_amount??0,other=supply.other_costs??0,total=supply.total_amount;
  if(!positiveFinite(net)||![freight,other,total].every(nonnegativeFinite)||!supply.items.length)return null;
  if(supply.items.some(i=>!positiveFinite(i.quantity)||typeof i.total_price!=='number'||!positiveFinite(i.total_price)))return null;
  const subtotal=supply.items.reduce((sum,i)=>sum+i.total_price!,0);
  if(!Number.isFinite(subtotal)||Math.abs(subtotal-net)>.015||Math.abs(net+freight+other-total)>.015)return null;
  const result=supply.items.map(i=>effectiveCost({quantity:i.quantity,unitPrice:i.total_price!/i.quantity,freight:freight*i.total_price!/subtotal,otherCosts:other*i.total_price!/subtotal})?.unit);
  return result.every((x):x is number=>typeof x==='number'&&positiveFinite(x))?result:null;
}
