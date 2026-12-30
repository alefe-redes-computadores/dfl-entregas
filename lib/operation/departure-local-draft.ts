import type { Route } from '@/types';
import type { DepartureTaskReceipts } from './route-departure-readiness';

type DraftStorage = Pick<Storage,'getItem'|'setItem'|'removeItem'>;
const keys = ['packages','beverages','card','cash','instructions'] as const;

/** Never migrate unscoped v1 receipts: their originating account is unknown. */
export function departureLocalDraftKey(environment:string|undefined,uid:string|undefined,route:Route):string|null {
  if(!environment||!uid||!route.id)return null;
  return 'dfl-departure-draft-v2:'+JSON.stringify([environment,uid,route.id,route.created_at??null,route.departure_operation_id??null]);
}
export function readDepartureLocalDraft(storage:DraftStorage,key:string|null):DepartureTaskReceipts|null {
  if(!key)return null;
  try {
    const raw=storage.getItem(key);
    if(raw===null)return null;
    const value:unknown=JSON.parse(raw);
    if(!value||typeof value!=='object'||Array.isArray(value))return null;
    const draft:DepartureTaskReceipts={};
    for(const task of keys){
      const receipt=(value as Record<string,unknown>)[task];
      if(typeof receipt==='string'&&/^one-task-v2-[a-f0-9]{16}(one-task-v2-[a-f0-9]{16})?$/.test(receipt))draft[task]=receipt;
    }
    return draft; // {} means the operator explicitly unchecked everything.
  }catch{return null;}
}
export function writeDepartureLocalDraft(storage:DraftStorage,key:string|null,draft:DepartureTaskReceipts|null):void {
  if(!key)return;
  try{if(draft===null)storage.removeItem(key);else storage.setItem(key,JSON.stringify(draft));}catch{/* browser storage may be disabled */}
}
/** A resolved promise is not an ACK. A failed/ambiguous submission leaves the
 * draft untouched, including a device-only contextual receipt. */
export async function submitDepartureDraft(submit:()=>Promise<boolean>,onAcknowledged:()=>void):Promise<boolean>{
  const acknowledged=await submit();
  if(acknowledged!==true)return false;
  onAcknowledged();
  return true;
}
