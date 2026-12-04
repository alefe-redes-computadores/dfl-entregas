import type { OrderOrigin } from '@/types';
import { parseIfoodOrdersText, type IfoodParserContext, type ParsedIfoodOrder } from '@/lib/ifood-order-parser';
import { parseKeetaOrdersText } from '@/lib/keeta-order';
import { normalizeFood99Order } from '@/lib/food99-order';

export function parseMarketplaceOrders(origin:OrderOrigin,text:string,context:IfoodParserContext={}):ParsedIfoodOrder[]{
 const input=text.trim();
 if(!input||input.length>16000)return [];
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
