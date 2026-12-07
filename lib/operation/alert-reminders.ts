/** Only non-blocking reminders may be deferred. No mutation to stock, payment or order status. */
export type ReminderKey='stock-low'|'notice-consent';
export type ReminderEntry={signature:string;until:number};
export type ReminderState=Partial<Record<ReminderKey,ReminderEntry>>;
export const REMINDER_DELAY_MS=60*60*1000;
export function reminderSignature(rows:readonly (readonly (string|number|undefined)[])[]):string{
 return JSON.stringify(rows.map(row=>JSON.stringify(row)).sort());
}
export function reminderDeferred(state:ReminderState,key:ReminderKey,signature:string,now:number):boolean{
 const entry=state[key];return Boolean(signature&&entry&&entry.signature===signature&&Number.isFinite(entry.until)&&entry.until>now&&entry.until<=now+REMINDER_DELAY_MS);
}
export function reminderStateFromJson(raw:string|null):ReminderState{
 try{const value=JSON.parse(raw||'{}');const result:ReminderState={};for(const key of ['stock-low','notice-consent'] as const){const e=value?.[key];if(typeof e?.signature==='string'&&Number.isFinite(e.until))result[key]={signature:e.signature,until:e.until};}return result;}catch{return {};}
}
