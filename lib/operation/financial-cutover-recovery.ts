import {inventoryLegacyCutover,legacyCutoverPending} from './financial-epoch';
import {listDeliveryAttempts} from './delivery-creation-recovery';

type LocalStore=Pick<Storage,'length'|'key'|'getItem'|'setItem'|'removeItem'>;
type Source={store:LocalStore;area:'local'|'session';key:string;raw:string};
const epochPrefix='dfl-epoch1:';
export const CUTOVER_ARCHIVE_PREFIX='dfl-cutover-archive:v1:';
const ownerKey=(uid:string)=>encodeURIComponent(uid);
function draftOwned(key:string,uid:string):boolean{
 const owner=ownerKey(uid);
 if(key.startsWith('dfl:delivery-form:v1:'))return key.startsWith('dfl:delivery-form:v1:'+owner+':');
 if(key==='dfl-stock-purchase-draft-v1')return true;
 if(key.startsWith('dfl-stock-supply-draft:')||key.startsWith('dfl-stock-purchase-draft-v1:')){
  // An unscoped draft is archived only, never imported as this account's data.
  return key.includes(':account:')?key.endsWith(':account:'+owner):key.startsWith('dfl-stock-supply-draft:');
 }
 return false;
}
function readEntries(store:LocalStore,area:Source['area']):Source[]{
 const result:Source[]=[];
 const seen=new Set<string>();
 for(let i=0;i<store.length;i++){
  const key=store.key(i);
  if(!key||seen.has(key))throw Error('O armazenamento mudou. Confira novamente.');
  seen.add(key);
  const raw=store.getItem(key);
  if(raw===null)throw Error('O armazenamento mudou. Confira novamente.');
  result.push({store,area,key,raw});
 }
 return result;
}
function putExact(store:LocalStore,key:string,raw:string){
 const prior=store.getItem(key);
 if(prior!==null&&prior!==raw)throw Error('Existe outra versão local. Nenhuma versão será sobrescrita.');
 if(prior===null)store.setItem(key,raw);
 if(store.getItem(key)!==raw)throw Error('Não foi possível conferir a cópia local.');
}
/** Explicit owner action on the admission screen. No network writes or order
 * replay. Archive original bytes before retiring legacy keys; validated
 * creation receipts keep their identity in the new operational namespace.
 * Unknown work remains a hard blocker. This does not inspect IndexedDB. */
export function archiveDraftsAndCarryAttempts(local:LocalStore,session:LocalStore,uid:string,archiveId:string){
 if(!uid.trim()||uid.length>256||!/^[a-f0-9-]{36}$/i.test(archiveId))throw Error('Contexto de recuperação inválido.');
 const inventories=[inventoryLegacyCutover(local),inventoryLegacyCutover(session)];
 if(inventories.some(v=>v.inboxDays||v.purchaseAttempts||v.stockCounts||v.marketLists||v.unreadable))throw Error('Há outros registros pendentes que não fazem parte desta autorização. Preserve-os para conferência.');
 const entries=[...readEntries(local,'local'),...readEntries(session,'session')];
 const drafts=entries.filter(e=>draftOwned(e.key,uid));
 if(drafts.length!==inventories.reduce((n,v)=>n+v.deliveryDrafts+v.purchaseDrafts,0))throw Error('Há rascunhos de outro contexto. Nenhuma cópia foi removida.');
 const legacy=listDeliveryAttempts(local,uid,false);
 if(legacy.length!==inventories.reduce((n,v)=>n+v.deliveryAttempts,0))throw Error('Há tentativas de outro contexto. Nenhuma cópia foi removida.');
 const sources:Source[]=[...drafts,...legacy.map(e=>({store:local,area:'local' as const,key:e.key,raw:e.raw}))];
 const existing=listDeliveryAttempts(local,uid,true);
 if(existing.some(e=>!legacy.some(l=>epochPrefix+l.key===e.key&&l.raw===e.raw))&&legacy.length)throw Error('Já existe outra tentativa na nova versão. Confira antes de transferir.');
 const targets=new Map<string,string>();
 for(const receipt of legacy){
  targets.set(epochPrefix+receipt.key,receipt.raw);
  if(receipt.attempt.inbox){
   const key='dfl-delivery-inbox-v1:'+receipt.attempt.inbox.dayKey;
   const raw=local.getItem(key);
   if(raw!==null){
    const day=JSON.parse(raw),link=receipt.attempt.inbox;
    if(day.version!==1||day.dayKey!==link.dayKey||!Array.isArray(day.drafts))throw Error('A Caixa vinculada precisa de conferência.');
    const matches=day.drafts.filter((d:{id?:string})=>d?.id===link.id);
    if(matches.length>1||matches.some((d:{createdAt?:string;source?:string})=>d.createdAt!==link.createdAt||d.source!==link.source))throw Error('O vínculo da Caixa mudou.');
    targets.set(epochPrefix+key,raw);
   }
  }
 }
 for(const [key,raw] of targets){const prior=local.getItem(key);if(prior!==null&&prior!==raw)throw Error('Outra versão do registro já existe. Nenhuma cópia foi removida.');}
 if(!sources.length)return {drafts:0,attempts:0};
 const archiveKey=CUTOVER_ARCHIVE_PREFIX+ownerKey(uid)+':'+archiveId;
 const archive=JSON.stringify({version:1,owner:uid,entries:sources.map(({area,key,raw})=>({area,key,raw}))});
 if(local.getItem(archiveKey)!==null)throw Error('Identidade de arquivo já utilizada.');
 for(const entry of sources)if(entry.store.getItem(entry.key)!==entry.raw)throw Error('Um registro mudou. Confira novamente.');
 putExact(local,archiveKey,archive);
 for(const [key,raw] of targets)putExact(local,key,raw);
 for(const entry of sources){
  if(local.getItem(archiveKey)!==archive||entry.store.getItem(entry.key)!==entry.raw)throw Error('O registro mudou. As cópias foram preservadas.');
  for(const [key,raw] of targets)if(local.getItem(key)!==raw)throw Error('A tentativa transferida precisa de conferência.');
  entry.store.removeItem(entry.key);
  if(entry.store.getItem(entry.key)!==null)throw Error('Não foi possível retirar o registro antigo. A cópia foi preservada.');
 }
 if(legacyCutoverPending(inventoryLegacyCutover(local))+legacyCutoverPending(inventoryLegacyCutover(session)))throw Error('Ainda há registros antigos para conferir. As cópias foram preservadas.');
 return {drafts:drafts.length,attempts:legacy.length};
}
