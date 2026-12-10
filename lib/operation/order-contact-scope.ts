import type {Customer,CustomerPhone,Delivery} from '@/types';
import {contactE164} from '@/lib/integration/contactCorrectionPolicy';
import {revisionForManualContact} from '@/lib/integration/manualContactRevision';
import {manualOrderNoticeEligible} from '@/lib/integration/manualMessagingPolicy';
import {getFulfillmentMode} from '@/lib/delivery-mode';
export type ContactScope='order'|'customer';
export type LinkedContactPatch={id:string;expected:Pick<Customer,'phone'|'phones'|'updated_at'>;next:Pick<Customer,'phone'|'phones'>};
export const orderRecipient=(delivery:Pick<Delivery,'phone'>)=>contactE164(delivery.phone);
export function maskContact(value:unknown){const n=contactE164(value);return n?'•••• '+n.slice(-4):'Não informado ou inválido';}
export function contactCustomerSnapshot(customer:Customer|undefined){
 return JSON.stringify(customer?[customer.id,customer.name,customer.phone??null,customer.phones??[],customer.updated_at??null,customer.merged_into??null]:null);
}
/** Never adopt a registry phone as an order recipient without explicit selection.
 * A shared, old or alternate contact is not deleted by a correction. */
export function planOrderContactCorrection(input:{delivery:Delivery;customer?:Customer;phone:string;consent:boolean;scope:ContactScope;confirmedIdentity:boolean;nonce:string}):{patch:Partial<Delivery>;linked?:LinkedContactPatch}{
 const d=input.delivery,customer=input.customer,number=contactE164(input.phone);
 if(d.source_system==='dfl_site'||d.external_order_id)throw Error('Correção depende da autoridade do pedido.');
 if(!number)throw Error('Informe um telefone brasileiro completo e válido.');
 if(orderRecipient(d)===number)throw Error('Informe um destinatário diferente do atual.');
 const local=number.slice(3);
 const consent=input.consent===true&&manualOrderNoticeEligible({phone:local,origin:d.origin,fulfillmentMode:getFulfillmentMode(d),allowExternalKitchen:true});
 const patch:Partial<Delivery>={phone:local,notify_whatsapp:consent,manual_messaging_opt_in_v1:consent};
 patch.manual_contact_revision=revisionForManualContact(d,{...d,...patch},input.nonce);
 if(input.scope==='order')return {patch};
 if(!input.confirmedIdentity||!customer||customer.merged_into||customer.id!==d.customer_id)throw Error('Confirme a identidade e o vínculo do cadastro.');
 const rows:CustomerPhone[]=(customer.phones||[]).map(row=>({...row}));
 if(rows.some(row=>!row.id)||new Set(rows.map(row=>row.id)).size!==rows.length)throw Error('Revise os contatos duplicados no cadastro antes da correção.');
 if(customer.phone?.trim()&&!rows.some(row=>row.number===customer.phone||contactE164(row.number)&&contactE164(row.number)===contactE164(customer.phone))){
  if(rows.some(row=>row.id==='legacy-phone'))throw Error('Revise o contato legado no cadastro.');
  rows.push({id:'legacy-phone',number:customer.phone,primary:!rows.some(row=>row.primary),label:'Contato anterior'});
 }
 if(!rows.some(row=>contactE164(row.number)===number)){
  const id='contact-'+input.nonce;
  if(rows.some(row=>row.id===id))throw Error('Revisão de contato já utilizada.');
  rows.push({id,number:local,primary:!rows.length,label:'Confirmado no pedido'});
 }
 const primary=rows.find(row=>row.primary)||rows[0];
 return {patch,linked:{id:customer.id,expected:{phone:customer.phone,phones:customer.phones,updated_at:customer.updated_at},next:{phone:primary?.number||'',phones:rows.map(row=>({...row,primary:row.id===primary?.id}))}}};
}
