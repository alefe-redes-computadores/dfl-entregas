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
const cutoverObject=(value:unknown):value is Record<string,unknown>=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));
const onlyKeys=(v:Record<string,unknown>,allowed:readonly string[])=>Object.keys(v).every(k=>allowed.includes(k));
/** A planner can persist an empty checklist and CountPage writes a baseline
 * on mount/reset. Neither is an unconfirmed physical operation. Recognize only
 * the exact known shapes with no work; retain the original bytes untouched.
 * Unknown, malformed, changed or reviewed snapshots still block admission. */
function passiveLegacySnapshot(kind:keyof LegacyCutoverInventory,raw:string):boolean{
 if(kind!=='marketLists'&&kind!=='stockCounts')return false;
 let v:unknown;
 try{v=JSON.parse(raw);}catch{return false;}
 if(!cutoverObject(v))return false;
 if(kind==='marketLists'){
  return onlyKeys(v,['version','updatedAt','checked'])&&v.version===1&&
   typeof v.updatedAt==='string'&&Number.isFinite(Date.parse(v.updatedAt))&&
   cutoverObject(v.checked)&&Object.keys(v.checked).length===0;
 }
 if(!onlyKeys(v,['values','baseline','reviewed','reasons','memberId','category','quickFilter','onlyPending'])||
    !cutoverObject(v.values)||!cutoverObject(v.baseline)||!cutoverObject(v.reviewed)||!cutoverObject(v.reasons)||
    v.memberId!==''||typeof v.category!=='string'||typeof v.quickFilter!=='string'||typeof v.onlyPending!=='boolean')return false;
 const baseline=v.baseline;
 return Object.keys(v.values).length===Object.keys(baseline).length&&
  Object.entries(v.values).every(([id,value])=>Object.prototype.hasOwnProperty.call(baseline,id)&&
   typeof baseline[id]==='number'&&Number.isFinite(baseline[id])&&typeof value==='string'&&value===String(baseline[id]))&&
  Object.values(v.reviewed).every(value=>value===false)&&Object.values(v.reasons).every(value=>value==='');
}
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
   if(passiveLegacySnapshot(kind,raw))continue;
   counts[kind]++;
  }
 }catch{counts.unreadable++;}
 return counts;
}
export function legacyCutoverPending(counts:LegacyCutoverInventory):number{
 return Object.values(counts).reduce((total,value)=>total+value,0);
}
export function legacyCutoverSummary(...inventories:LegacyCutoverInventory[]):string{
 const labels:Record<keyof LegacyCutoverInventory,string>={deliveryDrafts:'rascunhos de pedidos',deliveryAttempts:'tentativas de pedidos',inboxDays:'dias da Caixa de Entrada',purchaseDrafts:'rascunhos de compras/coletas',purchaseAttempts:'tentativas de compras',stockCounts:'contagens de estoque',marketLists:'listas de mercado',unreadable:'registros ilegíveis'};
 return (Object.keys(labels) as (keyof LegacyCutoverInventory)[]).map(key=>({label:labels[key],total:inventories.reduce((sum,v)=>sum+v[key],0)})).filter(v=>v.total>0).map(v=>v.total+' '+v.label).join('; ');
}
export class LegacyCutoverPendingError extends Error{
 constructor(summary=''){super('Há rascunhos, tentativas ou registros locais da versão anterior que precisam de conferência. '+(summary?'Pendências: '+summary+'. ':'')+'Antes do corte, conclua a recuperação e preserve os dados no aplicativo atual. Nenhuma cópia foi apagada.');this.name='LegacyCutoverPendingError';}
}
