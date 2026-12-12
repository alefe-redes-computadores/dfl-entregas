/** Version isolation is a rollout contract, not a client-declared authorization. */
export const FINANCIAL_EPOCH=1;
export const FINANCIAL_APP_NAME='dfl-entregas-financial-epoch1';
export const FINANCIAL_CACHE_KEY='dfl-entregas-cofre-offline-epoch1';
export const financialEpochBuild=process.env.NEXT_PUBLIC_DFL_FINANCIAL_EPOCH1==='true';
export function compatibleFinancialClaims(claims: {dfl_finance_epoch?:unknown;firebase?:unknown}):boolean {
 const provider=(claims.firebase as {sign_in_provider?:unknown}|undefined)?.sign_in_provider;
 return claims.dfl_finance_epoch===FINANCIAL_EPOCH&&provider==='custom';
}
export function newFinancialEncoding(d:{payment_state?:unknown;fulfillment_mode?:unknown;payment_method?:unknown}):boolean {
 return d.payment_state==='platform_managed'||(d.fulfillment_mode==='external_delivery'&&d.payment_method===null);
}
export function enrollmentCodeValid(code:unknown):code is string {
 return typeof code==='string'&&/^[a-f0-9]{64}$/.test(code);
}
export function enrollmentEligible(value:Record<string,unknown>|undefined,uid:string,now:number):boolean {
 return Boolean(value&&value.uid===uid&&value.epoch===FINANCIAL_EPOCH&&value.used_at===null&&typeof value.expires_at_ms==='number'&&Number.isSafeInteger(value.expires_at_ms)&&value.expires_at_ms>now&&value.expires_at_ms<=now+30*60*1000);
}

/** Read-only local admission preflight, before consuming a one-use code.
 * It covers known Web Storage records on this origin, not another browser,
 * the Firestore IndexedDB mutation queue or a native filesystem. */
type CutoverStorage=Pick<Storage,'length'|'key'|'getItem'>;
export type LegacyCutoverInventory={deliveryDrafts:number;deliveryAttempts:number;inboxDays:number;purchaseDrafts:number;purchaseAttempts:number;stockCounts:number;marketLists:number;unreadable:number};
export function inventoryLegacyCutover(storage:CutoverStorage):LegacyCutoverInventory{
 const counts:LegacyCutoverInventory={deliveryDrafts:0,deliveryAttempts:0,inboxDays:0,purchaseDrafts:0,purchaseAttempts:0,stockCounts:0,marketLists:0,unreadable:0};
 const seen=new Set<string>();
 try{
  for(let i=0;i<storage.length;i++){
   const key=storage.key(i);if(!key||seen.has(key))continue;seen.add(key);
   let kind:Exclude<keyof LegacyCutoverInventory,'unreadable'>|undefined;
   if(key.startsWith('dfl:delivery-form:v1:'))kind='deliveryDrafts';
   else if(key.startsWith('dfl:delivery-creation:v1:'))kind='deliveryAttempts';
   else if(key.startsWith('dfl-delivery-inbox-v1:'))kind='inboxDays';
   else if(key.startsWith('dfl-purchase-attempt:')&&!key.includes(':recovered:'))kind='purchaseAttempts';
   else if(key.startsWith('dfl-stock-supply-draft:')||key==='dfl-stock-purchase-draft-v1'||key.startsWith('dfl-stock-purchase-draft-v1:'))kind='purchaseDrafts';
   else if((key==='dfl-stock-count-session-v2'||key.startsWith('dfl-stock-count-session-v2:'))&&!key.endsWith(':query'))kind='stockCounts';
   else if(key==='dfl-stock-market-list-v1'||key.startsWith('dfl-stock-market-list-v1:'))kind='marketLists';
   if(!kind)continue;
   const raw=storage.getItem(key);if(raw===null){counts.unreadable++;continue;}
   if(kind==='inboxDays'){
    try{
     const v=JSON.parse(raw);
     if(!v||v.version!==1||!Array.isArray(v.drafts)){counts.unreadable++;continue;}
     if(v.drafts.every((d:unknown)=>d&&typeof d==='object'&&['launched','discarded'].includes(String((d as {status?:unknown}).status))))continue;
    }catch{counts.unreadable++;continue;}
   }
   counts[kind]++;
  }
 }catch{counts.unreadable++;}
 return counts;
}
export function legacyCutoverPending(counts:LegacyCutoverInventory):number{
 return Object.values(counts).reduce((total,value)=>total+value,0);
}
export class LegacyCutoverPendingError extends Error{
 constructor(){super('Há rascunhos, tentativas ou registros locais da versão anterior que precisam de conferência. Antes do corte, conclua a recuperação e preserve os dados no aplicativo atual. Nenhuma cópia foi apagada.');this.name='LegacyCutoverPendingError';}
}
