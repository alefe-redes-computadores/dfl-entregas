import type { StockSupply } from '@/types';
/** Local drafts belong to a confirmed account. Never infer ownership of old unscoped keys. */
export function purchaseDraftAccountKey(base:string,uid:string):string{
 if(!uid||!uid.trim())throw Error('Entre na conta antes de abrir o rascunho.');
 return base+':account:'+encodeURIComponent(uid);
}
export function purchaseRevisionMatches(observed:string|null,actual:string|null|undefined):boolean{
 return observed===(actual??null);
}

export type PurchaseAttempt={id:string;createdAt:string};
type DraftStorage=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
/** Persist before any network write. A restart reuses the same document ID. */
export function reservePurchaseAttempt(storage:DraftStorage,key:string,make:()=>PurchaseAttempt):PurchaseAttempt{
 const existing=storage.getItem(key);
 if(existing!==null){
  let parsed:PurchaseAttempt;
  try{parsed=JSON.parse(existing);}catch{throw Error('Tentativa anterior precisa de conferência. Não foi criada outra compra.');}
  if(!parsed||typeof parsed.id!=='string'||!/^supply-[a-zA-Z0-9-]{1,120}$/.test(parsed.id)||!Number.isFinite(Date.parse(parsed.createdAt)))throw Error('Tentativa anterior inválida. Não foi criada outra compra.');
  return parsed;
 }
 const next=make();
 storage.setItem(key,JSON.stringify(next));
 return next;
}
export function clearPurchaseAttempt(storage:DraftStorage,key:string,id:string){
 const raw=storage.getItem(key);
 if(raw&&JSON.parse(raw)?.id===id)storage.removeItem(key);
}
/** Delete draft content before retiring the retry ID. If any deletion fails,
 * the next attempt remains tied to the original document, not a new purchase. */
export function finishPurchaseAttempt(storage:DraftStorage,key:string,id:string,draftKeys:readonly string[]){
 const raw=storage.getItem(key);
 if(!raw||JSON.parse(raw)?.id!==id)return;
 for(const draftKey of draftKeys)storage.removeItem(draftKey);
 clearPurchaseAttempt(storage,key,id);
}
const stable=(value:unknown):unknown=>{
 if(Array.isArray(value))return value.map(stable);
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).filter(([,v])=>v!==undefined).sort(([a],[b])=>a.localeCompare(b,'en')).map(([k,v])=>[k,stable(v)]));
 return value;
};
/** Compare only the original business intent, not server-owned generated freight metadata.
 * A changed/received/integrated document is never overwritten or accepted as the same draft. */
export function samePurchaseCreationIntent(remote:StockSupply,requested:StockSupply):boolean{
 if(remote.stock_integrated_at||remote.stock_reversed_at)return false;
 const projection=(s:StockSupply)=>stable({
  id:s.id,created_at:s.created_at,occurred_at:s.occurred_at,status:s.status,items:s.items,
  products_amount:s.products_amount,transport_amount:s.transport_amount,other_costs:s.other_costs,total_amount:s.total_amount,
  freight_kind:s.freight_kind||'legacy',freight_motoboy_id:s.freight_kind==='motoboy'?s.freight_motoboy_id:undefined,
  supplier:s.supplier,supplier_id:s.supplier_id,purchaser_id:s.purchaser_id,purchaser_name:s.purchaser_name,
  payment_method:s.payment_method,observation:s.observation,collection_payment_state:s.collection_payment_state,collection_payment_amount:s.collection_payment_amount,
 });
 return JSON.stringify(projection(remote))===JSON.stringify(projection(requested));
}
export class PurchaseAttemptConflict extends Error{
 constructor(readonly supplyId:string){super('A tentativa já possui uma compra com dados diferentes. Consulte o registro antes de criar outra.');this.name='PurchaseAttemptConflict';}
}
