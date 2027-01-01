import type {Customer} from '@/types';
import {customerAddresses,customerPhones} from '@/lib/customer-contact-book';
import {customerBaseName,knownByName,normalizeCustomerName,sameCustomerIdentityAddress} from '@/lib/customer-identity';
import {explicitBrazilPhone} from '@/lib/phone';
export const activeCustomer=(c:Customer)=>!c.merged_into;
const identityCandidate=(c:Customer)=>activeCustomer(c)&&!c.internal_owner_verified&&!c.exclude_from_analytics&&!c.exclude_from_rankings;
/** A cache hit is not evidence that a customer still exists. Never resurrect aliases. */
export function assertActiveCustomerRecord(customer:Customer|undefined,expectedId:string):Customer {
 if(!customer||customer.id!==expectedId||!activeCustomer(customer))throw new Error('Cadastro não está mais disponível. Atualize a lista e selecione o cliente novamente.');
 return customer;
}
/** Read each referenced customer once INSIDE the order transaction.
 * Blank ID remains valid for an unidentified order; a nonempty ID must exist. */
export async function assertActiveCustomerLinks(ids:readonly (string|undefined)[],read:(id:string)=>Promise<Customer|undefined>):Promise<void>{
 const unique=[...new Set(ids.filter((id):id is string=>id!==undefined&&id!==''))];
 if(unique.some(id=>!id.trim()||id.includes('/')||id!==id.trim()))throw Error('Vínculo de cliente inválido.');
 await Promise.all(unique.map(async id=>assertActiveCustomerRecord(await read(id),id)));
}
const phones=(c:Customer)=>new Set(customerPhones(c).filter(p=>!/(proxy|mascarad|virtual|intermedi|central|tempor.r|compartilh)/i.test(p.label||'')).map(p=>explicitBrazilPhone(p.number)).filter(Boolean));
const addresses=(c:Customer)=>customerAddresses(c).map(a=>a.address).filter(Boolean);
export function identityDecision(a:Customer,b:Customer):'strong'|'review'|'distinct'{
 if(a.id===b.id||!identityCandidate(a)||!identityCandidate(b))return 'distinct';
 const n=normalizeCustomerName(a.name),m=normalizeCustomerName(b.name);if(!n||n!==m)return 'distinct';
 const left=phones(a),right=phones(b),same=[...left].some(p=>right.has(p));
 if(left.size&&right.size&&!same)return 'distinct';
 const aa=addresses(a),bb=addresses(b),sameAddress=aa.some(x=>bb.some(y=>sameCustomerIdentityAddress(x,y)));
 const phoneConflict=[...left].some(p=>!right.has(p))&&[...right].some(p=>!left.has(p));
 if(phoneConflict)return 'review';
 if(same&&sameAddress&&left.size===1&&right.size===1&&aa.length===1&&bb.length===1)return 'strong';
 if(same||sameAddress)return 'review';
 return 'distinct';
}
export function findStrongCustomer(customers:Customer[],name:string,details?:{address?:string;phone?:string}){
 const draft:Customer={id:'__incoming__',name,phone:details?.phone,address:details?.address};
 const exact=customers.filter(c=>{
 if(!identityCandidate(c))return false;
 // Nome alternativo já confirmado vale como o nome do cadastro, sob as mesmas provas.
 const incoming=knownByName(c,name)?{...draft,name:c.name}:draft;
 return identityDecision(c,incoming)==='strong'||(!details?.address?.trim()&&knownByName(c,name)&&phones(c).size===1&&phones(c).has(explicitBrazilPhone(details?.phone)));});
 return exact.length===1?exact[0]:undefined;
}
export function strongCustomerPairs(customers:Customer[]){
 const buckets=new Map<string,Customer[]>();
 for(const c of customers){if(!identityCandidate(c))continue;for(const p of phones(c)){const key=normalizeCustomerName(c.name)+'|'+p;const rows=buckets.get(key)||[];rows.push(c);buckets.set(key,rows);}}
 const pairs:{source:Customer;target:Customer}[]=[],used=new Set<string>();
 for(const rows of buckets.values()){const ordered=[...rows].sort((a,b)=>(b.orderCount||0)-(a.orderCount||0)||a.id.localeCompare(b.id));for(let i=1;i<ordered.length;i++){const target=ordered[0],source=ordered[i];if(used.has(target.id)||used.has(source.id)||identityDecision(source,target)!=='strong')continue;used.add(source.id);used.add(target.id);pairs.push({source,target});}}
 return pairs;
}
export const identityDisplayName=(c:Pick<Customer,'name'>)=>customerBaseName(c.name)||c.name;
