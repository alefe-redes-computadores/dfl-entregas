import type {StockSupply} from '@/types';
export type PurchaseRelation='supplier'|'product'|'buyer';
/** Exact, non-empty IDs only. Historical names do not establish a relation.
 * A duplicated purchase identity is ambiguous; never show an arbitrary row. */
export function relatedPurchases(rows:readonly StockSupply[],kind:PurchaseRelation,id:string):StockSupply[]{
 if(!id||!id.trim())return [];
 const counts=new Map<string,number>();
 for(const row of rows){if(row.id)counts.set(row.id,(counts.get(row.id)||0)+1);}
 const at=(row:StockSupply)=>{const stamp=Date.parse(row.occurred_at||row.created_at||'');return Number.isFinite(stamp)?stamp:0;};
 return rows.filter(row=>counts.get(row.id)===1&&(kind==='supplier'?row.supplier_id===id:kind==='buyer'?row.purchaser_id===id:Array.isArray(row.items)&&row.items.some(item=>item.stock_product_id===id))).sort((a,b)=>at(b)-at(a)||a.id.localeCompare(b.id));
}
