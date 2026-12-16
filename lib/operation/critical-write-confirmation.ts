/** VI — a failed transport is not proof of a rejected transaction.
 * A readback may confirm only this exact attempt, never just the target state.
 * No replay, polling, new collection or customer/financial data in the local journal.
 */
export class CriticalWriteUnverified extends Error {
  constructor() { super('Não foi possível confirmar a gravação. Confira o histórico antes de repetir; nenhuma nova tentativa foi enviada.'); this.name='CriticalWriteUnverified'; }
}
export function isAmbiguousCriticalWrite(error:unknown):boolean {
  const code=error && typeof error==='object' && 'code' in error && typeof error.code==='string' ? error.code.replace(/^firestore\//,'') : '';
  return ['unavailable','deadline-exceeded','unknown','internal','cancelled','data-loss'].includes(code);
}
export function newCriticalAttemptId():string {
  const bytes=new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
}
export async function confirmCriticalWrite<T>(input:{
  persist:()=>Promise<T>;
  stillCurrent:()=>boolean;
  readVerified:()=>Promise<T|null>;
}):Promise<T> {
  if(!input.stillCurrent())throw Error('A conta mudou. Reabra a operação.');
  try { return await input.persist(); }
  catch(error) {
    if(!isAmbiguousCriticalWrite(error))throw error;
    if(!input.stillCurrent())throw new CriticalWriteUnverified();
    let verified:T|null=null;
    try { verified=await input.readVerified(); }catch { /* Unknown stays unknown. */ }
    if(verified===null||!input.stillCurrent())throw new CriticalWriteUnverified();
    return verified;
  }
}
export function confirmsDeparture(record: {id?:string; departure_operation_id?:string; started_at?:string|null; departure_time?:string|null; started_by_uid?:string; departure_ready_signature?:string|null}, input:{id:string;attempt:string;uid:string;signature:string}):boolean {
  return record.id===input.id&&record.departure_operation_id===input.attempt&&record.started_by_uid===input.uid&&record.departure_ready_signature===input.signature&&typeof record.started_at==='string'&&Number.isFinite(Date.parse(record.started_at))&&record.departure_time===record.started_at;
}
export function confirmsSiteCompletion(record:{id?:string;source_system?:string;completed?:boolean;completed_at?:string;completion_operation_id?:string}, input:{id:string;attempt:string;at:string}):boolean {
  return record.id===input.id&&record.source_system==='dfl_site'&&record.completed===true&&record.completed_at===input.at&&record.completion_operation_id===input.attempt;
}
