import { explicitBrazilPhone } from '../phone';
type ContactState={phone?:unknown;notify_whatsapp?:unknown;manual_messaging_opt_in_v1?:unknown;manual_contact_revision?:unknown;customer_id?:unknown;origin?:unknown;fulfillment_mode?:unknown;order_id?:unknown};
const txt=(x:unknown)=>typeof x==='string'?x.trim():'';
const phone=(x:unknown)=>explicitBrazilPhone(txt(x))||txt(x);
const fingerprint=(x:ContactState)=>JSON.stringify([phone(x.phone),x.notify_whatsapp===true,x.manual_messaging_opt_in_v1===true,txt(x.customer_id),txt(x.origin),txt(x.fulfillment_mode),txt(x.order_id)]);
export function contactRevisionChanged(before:ContactState,after:ContactState):boolean{return fingerprint(before)!==fingerprint(after);}
export function revisionForManualContact(before:ContactState,after:ContactState,nonce:string):string|undefined{
  if(!contactRevisionChanged(before,after))return txt(before.manual_contact_revision)||undefined;
  if(!/^[A-Za-z0-9_-]{16,100}$/.test(nonce))throw Error('Revisão de contato inválida.');
  return 'bot-v1-'+nonce;
}
export function matchesManualContactRevision(current:unknown,queued:unknown):boolean{
  return txt(current)===txt(queued);
}
