import {createHash} from 'node:crypto';

/** Firestore document updateTime, not a client-controlled clock. */
export function analyticsSnapshotRevision(stamp?:{seconds:number;nanoseconds:number}|null):string|null{
 if(!stamp||!Number.isSafeInteger(stamp.seconds)||stamp.seconds<=0||stamp.seconds>999999999999||
    !Number.isInteger(stamp.nanoseconds)||stamp.nanoseconds<0||stamp.nanoseconds>=1e9)return null;
 return String(stamp.seconds).padStart(12,'0')+'.'+String(stamp.nanoseconds).padStart(9,'0');
}
export function analyticsEventId(deliveryId:string,completed:boolean,revision:string){
 const fingerprint=createHash('sha256').update(JSON.stringify({deliveryId,revision})).digest('hex').slice(0,24);
 return `evt-v1__${completed?'delivery.completed':'delivery.created'}__${encodeURIComponent(deliveryId)}__analytics-v3-${fingerprint}`;
}
export function revisionedNativeAnalytics(event:Record<string,unknown>):boolean{
 const p=event.payload as Record<string,unknown>|undefined,revision=p?.analyticsSourceRevision,id=event.entity_id;
 return p?.analyticsNativeDelivery===true&&typeof p.completed==='boolean'&&typeof revision==='string'&&/^\d{12}\.\d{9}$/.test(revision)&&
   typeof id==='string'&&!!id&&!id.includes('/')&&event.source_system==='dfl_entregas'&&event.entity_type==='delivery'&&
   event.event_type===(p.completed?'delivery.completed':'delivery.created')&&event.event_id===analyticsEventId(id,p.completed,revision);
}
