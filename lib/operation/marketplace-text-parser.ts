import type { OrderOrigin } from '@/types';
import { parseIfoodOrdersText, type IfoodParserContext, type ParsedIfoodOrder } from '@/lib/ifood-order-parser';
import { parseKeetaOrdersText } from '@/lib/keeta-order';
import { normalizeFood99Order } from '@/lib/food99-order';

export type TextOrderSource='ifood'|'food99'|'keeta'|'whatsapp'|'loja'|'texto';
function collectOrderOriginEvidence(raw:string){
 const evidence=new Set<TextOrderSource>();
 for(const line of raw.split(/\r?\n/)){
  const clean=line.trim().replace(/^[•*]+\s*/,'');
  const heading=clean.match(/^(?:(?:origem|canal|plataforma)\s*[:\-]\s*)?(ifood|99\s*food|food\s*99|keeta|whatsapp|loja)\s*[:\-]?\s*$/i)?.[1]?.toLowerCase().replace(/\s/g,'');
  if(heading)evidence.add(heading==='99food'||heading==='food99'?'food99':heading as TextOrderSource);
  // Explicit legacy order heading only; a phone, note or number alone is not provenance.
  const namedOrder=clean.match(/^pedido\s+(?:via\s+)?(ifood|99\s*food|food\s*99|keeta|whatsapp|loja)(?:\s*[:#-]?\s*[a-z0-9][a-z0-9-]{2,39})?$/i)?.[1]?.toLowerCase().replace(/\s/g,'');
  if(namedOrder)evidence.add(namedOrder==='99food'||namedOrder==='food99'?'food99':namedOrder as TextOrderSource);
  if(/^\s*(?:id\s*ifood|ifood\s*id)\s*[:#-]?\s*\d{8}\s*$/i.test(clean))evidence.add('ifood');
 }
 return evidence;
}
export function orderTextOrigin(raw:string):TextOrderSource{
 const evidence=collectOrderOriginEvidence(raw);
 if(evidence.size>1)return 'texto';
 if(evidence.size===1)return [...evidence][0];
 if(raw.split(/\r?\n/).some(line=>/^(?:[\p{L}][\p{L} .'-]{1,65}\s+)?(?:#?\d{3,6}[ \t]+\d{8}|\d{8}[ \t]+#?\d{3,6})\s*$/u.test(line.trim())))return 'ifood';
 return 'texto';
}
function explicitHeader(line:string){
 return /^(?:(?:origem|canal|plataforma)\s*[:\-]\s*)?(?:ifood|99\s*food|food\s*99|keeta|whatsapp|loja)\s*[:\-]?\s*$/i.test(line.trim().replace(/^[•*]+\s*/,''));
}
export function parseMarketplaceOrders(origin:OrderOrigin,text:string,context:IfoodParserContext={}):ParsedIfoodOrder[]{
 const input=text.trim();
 if(!input||input.length>16000)return [];
 const evidence=orderTextOrigin(input);
 if(collectOrderOriginEvidence(input).size>1||(evidence!=='texto'&&evidence!==origin))return [];
 if(origin==='keeta')return parseKeetaOrdersText(input);
 if(origin==='ifood')return parseIfoodOrdersText(input,context);
 if(origin==='food99'){
   // Unlike iFood, this flow does not support a batch of commercial IDs.
   const ids=new Set(input.split(/\r?\n/).flatMap(line=>{
     const id=line.trim().match(/^(?:#)?(\d{6})$/)?.[1]||line.match(/\b(?:pedido|order)\s*[:#-]?\s*#?\s*(\d{6})\b/i)?.[1];
     return id?[id]:[];
   }));
   if(ids.size>1)return [];
   const parsed=parseIfoodOrdersText(input,context);
   return parsed.length===1?[normalizeFood99Order(input,parsed[0])]:[];
 }
 return [];
}
/** Editing can update only one entity; never silently discard other orders. */
export function parseMarketplaceText(origin:OrderOrigin,text:string):ParsedIfoodOrder|null{
 const orders=parseMarketplaceOrders(origin,text);
 return orders.length===1?orders[0]:null;
}

export type UniversalOrderDraft={source:TextOrderSource;raw:string;parsed:ParsedIfoodOrder};
function emptyOrder():ParsedIfoodOrder{return {orderId:'',ifoodId:'',confirmationCode:'',customerName:'',phone:'',address:'',mapsLink:'',isPaid:false,paymentMethod:null,value:'',customerCharge:'',subsidy:'',changeFor:'',drinks:[],observations:[],routeNumber:'',motoboyHint:''};}
/** Preserve every segment, including conflicting or unreadable text. No persistence here. */
export function parseUniversalOrders(raw:string,selected:'auto'|TextOrderSource='auto',context:IfoodParserContext={}):UniversalOrderDraft[]{
 if(!raw.trim()||raw.length>16000)return [];
 const segments:string[]=[];let lines:string[]=[];
 for(const line of raw.split(/\r?\n/)){
  if(explicitHeader(line)&&lines.join('\n').trim()){segments.push(lines.join('\n'));lines=[];}
  lines.push(line);
 }
 if(lines.join('\n').trim())segments.push(lines.join('\n'));
 return segments.flatMap((segment):UniversalOrderDraft[]=>{
  const detected=orderTextOrigin(segment),source=selected==='auto'?detected:selected;
  if(selected!=='auto'&&detected!=='texto'&&detected!==selected)return [{source:'texto' as const,raw:segment,parsed:emptyOrder()}];
  if(source==='ifood'||source==='keeta'||source==='food99'){
   const orders=parseMarketplaceOrders(source,segment,context);
   return orders.length?orders.map(parsed=>({source,raw:parsed.sourceText||segment,parsed})): [{source,raw:segment,parsed:emptyOrder()}];
  }
  // Compact unlabeled data: preserve neutral field evidence without assigning Keeta.
  const compact=parseKeetaOrdersText(segment);
  const general=parseIfoodOrdersText(segment,context);
  const neutral=compact.length===1&&compact[0].orderId&&compact[0].customerName&&compact[0].customerCharge?compact:general;
  return (neutral.length?neutral:[emptyOrder()]).map(parsed=>({source,raw:parsed.sourceText||segment,parsed:{...parsed,ifoodId:'',confirmationCode:''}}));
 });
}
