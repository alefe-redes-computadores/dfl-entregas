/** Local, UID-scoped history. Never treats local persistence as Android delivery. */
export type Notice = {id:string;key:string;title:string;body:string;category:string;at:number;read:boolean;href:string|null;archived?:boolean;deleted?:boolean};
export type HistorySnapshot = {rows:readonly Notice[];unread:number;available:boolean};
export const HISTORY_LIMIT = 500;
export const historyStorageKey = (uid:string) => 'dfl:notification-inbox:v1:'+uid;
export const EMPTY_HISTORY:HistorySnapshot = {rows:[],unread:0,available:true};
type StoragePort = Pick<Storage,'getItem'|'setItem'>;
type Entry = {raw?:string|null;snapshot:HistorySnapshot;listeners:Set<()=>void>};
function isNotice(value:unknown):value is Notice {
 if(!value || typeof value!=='object')return false;
 const row=value as Partial<Notice>;
 return typeof row.id==='string'&&typeof row.title==='string'&&typeof row.at==='number'&&Number.isFinite(new Date(row.at).getTime());
}
/** One parsed snapshot per active UID. Storage failures must not overwrite historical data. */
export function createNotificationHistoryStore(storage:()=>StoragePort){
 const entries=new Map<string,Entry>();
 const entry=(uid:string)=>{let e=entries.get(uid);if(!e){e={snapshot:EMPTY_HISTORY,listeners:new Set()};entries.set(uid,e);}return e;};
 const publish=(e:Entry,rows:readonly Notice[],available:boolean)=>{
  if(e.snapshot.rows===rows&&e.snapshot.available===available)return;
  e.snapshot={rows,unread:rows.reduce((n,row)=>n+Number(!row.read&&!row.archived&&!row.deleted),0),available};
  for(const listener of e.listeners)listener();
 };
 const refresh=(uid:string)=>{
  const e=entry(uid);
  try{
   const raw=storage().getItem(historyStorageKey(uid));
   if(raw===e.raw){publish(e,e.snapshot.rows,true);return e.snapshot;}
   const parsed:unknown=JSON.parse(raw??'[]');
   // Legacy rows retain their original payload. Do not discard malformed history to make a write succeed.
   if(!Array.isArray(parsed)||!parsed.every(isNotice))throw new Error('Invalid local history');
   e.raw=raw;publish(e,parsed,true);
  }catch{publish(e,e.snapshot.rows,false);}
  return e.snapshot;
 };
 return {
  getSnapshot(uid:string){return entries.get(uid)?.snapshot??refresh(uid);},
  subscribe(uid:string,listener:()=>void){
   const e=entry(uid),first=e.listeners.size===0;e.listeners.add(listener);
   if(first)refresh(uid);
   return ()=>{e.listeners.delete(listener);if(!e.listeners.size)entries.delete(uid);};
  },
  refreshActive(key?:string|null){for(const [uid,e] of entries)if(e.listeners.size&&(!key||key===historyStorageKey(uid)))refresh(uid);},
  update(uid:string,change:(rows:readonly Notice[])=>readonly Notice[]){
   const e=entry(uid);
   try{
    const current=refresh(uid);
    if(!current.available)return false;
    const next=change(current.rows);
    if(next===current.rows)return true;
    const raw=JSON.stringify(next);
    storage().setItem(historyStorageKey(uid),raw);
    e.raw=raw;publish(e,next,true);return true;
   }catch{publish(e,e.snapshot.rows,false);return false;}
   finally{if(!e.listeners.size)entries.delete(uid);}
  },
 };
}
export function appendNotice(rows:readonly Notice[],notice:Notice,cooldownMs:unknown):readonly Notice[]{
 const previous=rows.find(n=>n.key===notice.key);
 const once=/^(site-order|route-started|route-finished|scheduled):/.test(notice.key);
 if(previous&&(once||notice.at-previous.at<Math.max(60000,Number(cooldownMs)||0)))return rows;
 // Falha de sincronização é um estado, não uma sequência: fica só o aviso mais recente.
 const kept=notice.key==='sync-failure'?rows.filter(n=>n.key!==notice.key||n.archived||n.deleted):rows;
 return [notice,...kept].slice(0,HISTORY_LIMIT);
}
export function markNotices(rows:readonly Notice[],id:string|null,read:boolean):readonly Notice[]{
 if(!rows.some(n=>!n.deleted&&(id===null?!n.archived:n.id===id)&&Boolean(n.read)!==read))return rows;
 return rows.map(n=>!n.deleted&&(id===null?!n.archived:n.id===id)&&Boolean(n.read)!==read?{...n,read}:n);
}

export type NoticeAction='archive'|'restore'|'delete'|'read'|'unread';
/** Deleted entries retain only dedup identity, not message content. */
export function changeNotices(rows:readonly Notice[],ids:readonly string[],action:NoticeAction):readonly Notice[]{
 const chosen=new Set(ids);let changed=false;
 const next=rows.map(n=>{
  if(!chosen.has(n.id)||n.deleted)return n;
  if(action==='delete'){changed=true;return {id:n.id,key:n.key,at:n.at,title:'',body:'',category:'system',href:null,read:true,deleted:true};}
  if(action==='archive'||action==='restore'){
   const archived=action==='archive';if(Boolean(n.archived)===archived)return n;
   changed=true;return {...n,archived};
  }
  const read=action==='read';if(Boolean(n.read)===read)return n;changed=true;return {...n,read};
 });
 return changed?next:rows;
}
export function noticePage<T>(rows:readonly T[],requested:number,size=15){
 const pageSize=Math.max(1,Math.floor(size)||15),pages=Math.max(1,Math.ceil(rows.length/pageSize));
 const page=Math.min(pages,Math.max(1,Math.floor(requested)||1));
 return {page,pages,rows:rows.slice((page-1)*pageSize,page*pageSize)};
}
