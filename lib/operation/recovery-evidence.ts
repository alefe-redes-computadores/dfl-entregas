type Row=Record<string,unknown>;
const object=(v:unknown):Row|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Row:null;
const str=(v:unknown,max=240)=>typeof v==='string'&&v.length<=max?v:null;
const count=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
export function parseRecoveryEvidence(value:unknown){
 const root=object(value),rawStats=object(root?.stats);
 if(root?.ok!==true||!rawStats||!Array.isArray(root.issues)||root.issues.length>100)return null;
 const stats:Record<string,number>={};
 for(const key of ['pending','processing','failed','dead_letter','reconciled','superseded'])if(count(rawStats[key]))stats[key]=rawStats[key];
 const seen=new Set<string>();
 const issues=[];
 for(const value of root.issues){
  const row=object(value);if(!row)return null;
  const eventId=str(row.eventId),eventType=str(row.eventType),status=str(row.status);
  if(!eventId||!eventType||!status||seen.has(eventId)||!['pending','processing','failed','dead_letter'].includes(status))return null;
  seen.add(eventId);
  issues.push({eventId,eventType,status,entityId:str(row.entityId)??'',routeId:str(row.routeId)??'',attempts:count(row.attempts)?row.attempts:-1,occurredAt:str(row.occurredAt)??'',updatedAt:str(row.updatedAt)??'',nextAttemptAt:str(row.nextAttemptAt),lastError:typeof row.lastError==='string'&&row.lastError?'Falha registrada':null});
 }
 return {stats,issues};
}
export function confirmsRecoveryEvent(value:unknown,eventId:string){
 const root=object(value),relay=object(root?.relay);
 if(!eventId||root?.ok!==true||relay?.ok!==true||relay.requested!==1||!Array.isArray(relay.results)||relay.results.length!==1)return false;
 const result=object(relay.results[0]);
 return result?.eventId===eventId&&result.ok===true&&result.state==='sent';
}
