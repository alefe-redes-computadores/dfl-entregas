import type { StockSupplyItem } from '@/types';
import {moneyToNumber,numberToBRLInput} from '@/lib/money-input';

export type ShoppingSessionDraft = {
  checked: Record<string, boolean>;
  prices: Record<string, string>;
  signatures: Record<string, string>;
  reviewRequired?:Record<string,boolean>;
};

/** IDs não bastam: editar quantidade/conversão invalida uma conferência antiga. */
export function shoppingItemSignature(item: StockSupplyItem): string {
  return JSON.stringify([
    item.id, item.stock_product_id || '', item.name,
    item.quantity, item.unit, item.purchase_quantity ?? null,
    item.conversion_quantity ?? null, item.presentation_id || '',
    item.purchase_unit || '', item.purchase_unit_price??null,item.unit_price??null,item.total_price??null,
    ...(item.receipt_evidence?['receipt-net-v1',item.receipt_evidence]:[]),
  ]);
}

export function shoppingSupplySignature(items: readonly StockSupplyItem[]): string {
  return JSON.stringify(items.map(shoppingItemSignature));
}

export function reconcileShoppingDraft(
  items: readonly StockSupplyItem[],
  previous: Partial<ShoppingSessionDraft> | null | undefined,
  basePrices: Readonly<Record<string, string>>,
): ShoppingSessionDraft {
  const checked: Record<string, boolean> = {};
  const prices: Record<string, string> = {};
  const signatures: Record<string, string> = {};
  const reviewRequired:Record<string,boolean>={};
  for (const item of items) {
    const id = item.id;
    const signature = shoppingItemSignature(item);
    const storedSignature = previous?.signatures?.[id];
    signatures[id] = signature;
    const price = previous?.prices?.[id];
    const receiptModeChanged=Boolean(item.receipt_evidence&&storedSignature&&!storedSignature.includes('receipt-net-v1'));
    const hasDraftPrice=typeof price==='string'&&price.length<=64&&!receiptModeChanged;
    // Keep manual entries but invalidate the confirmation when material fields change.
    reviewRequired[id]=Boolean(previous?.reviewRequired?.[id]||((hasDraftPrice||previous?.checked?.[id])&&storedSignature!==signature));
    checked[id] = previous?.checked?.[id] === true && storedSignature === signature && !reviewRequired[id];
    prices[id] = hasDraftPrice ? price : basePrices[id] ?? 'R$ 0,00';
  }
  return { checked, prices, signatures, reviewRequired };
}

/** Transfer only explicit cart checks with the exact same physical/commercial item signature.
 * A planning check never establishes a price, payment or physical stock receipt. */
export function shoppingDraftFromMarket(items:readonly StockSupplyItem[],rows:readonly {id:string;signature:string;supplyItem:StockSupplyItem}[],checked:Readonly<Record<string,string>>):ShoppingSessionDraft {
  const byId=new Map(rows.map(row=>[row.id,row]));
  const matching=items.filter(item=>{const row=byId.get(item.id);return row&&checked[row.id]===row.signature&&shoppingItemSignature(row.supplyItem)===shoppingItemSignature(item);});
  return reconcileShoppingDraft(items,{checked:Object.fromEntries(matching.map(item=>[item.id,true])),signatures:Object.fromEntries(matching.map(item=>[item.id,shoppingItemSignature(item)]))},{});
}

/** For fiscal rows the persisted input is the net total, not a rounded average price. */
export function receiptShoppingInput(item:StockSupplyItem):string{
  return typeof item.total_price==='number'&&Number.isFinite(item.total_price)&&item.total_price>=0?numberToBRLInput(item.total_price):'';
}
export function projectReceiptShoppingItem(item:StockSupplyItem,raw:string):StockSupplyItem{
  const total=moneyToNumber(raw),quantity=Number(item.quantity),purchaseQty=Number(item.purchase_quantity??item.quantity);
  const valid=/^\s*(?:R\$\s*)?[\d.]+,\d{2}\s*$/.test(raw)&&Number.isSafeInteger(Math.round(total*100))&&total>=0&&Number.isFinite(quantity)&&quantity>0&&Number.isFinite(purchaseQty)&&purchaseQty>0;
  return {...item,total_price:valid?total:undefined,purchase_unit_price:valid?Number((total/purchaseQty).toFixed(4)):undefined,unit_price:valid?Number((total/quantity).toFixed(4)):undefined};
}
export function shoppingPriceKnown(item:StockSupplyItem):boolean{
  return typeof item.total_price==='number'&&Number.isFinite(item.total_price)&&(item.receipt_evidence?item.total_price>=0:item.total_price>0);
}
