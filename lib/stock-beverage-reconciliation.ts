import type { Delivery, StockMovement, StockProduct } from '@/types';
import { dateKey, deliveryDate } from '@/lib/operational-time';
import { reviewBeverageField,reconcileBeverageCatalogLinks } from '@/lib/operation/beverage-normalization';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';

export type BeverageEvidenceSource='site'|'human'|'order';
export type BeverageEvidence={deliveryId:string;label:string;source:BeverageEvidenceSource};
export type BeverageStockSuggestion={id:string;date:string;product:StockProduct;quantity:number;deliveryIds:string[];labels:string[];evidence:BeverageEvidence[];confidence:'alta'|'media';confidenceReason:string};
export type UnresolvedBeverage={id:string;date:string;deliveryId:string;label:string;source:BeverageEvidenceSource};
export type BeverageStockReviewReport={date:string|null;suggestions:BeverageStockSuggestion[];unresolved:UnresolvedBeverage[]};

const fold=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g,' ').trim();
export function catalogKey(name:string){
 const parsed=reviewBeverageField(name);
 if(parsed.unresolved.length||parsed.tokens.length!==1||parsed.tokens[0].qty!==1)return '';
 // A decimal volume must be kept together and compared as milliliters.
 return parsed.tokens[0].name.normalize('NFD').replace(/[\u0300-\u036f]/g,'')
   .replace(/(\d+(?:[.,]\d+)?)L\b/gi,(_,v:string)=>String(Number(v.replace(',','.'))*1000)+'ML')
   .replace(/\s+/g,' ').trim();
}
/** EI01: pedidos efetivados a partir desta data têm a baixa tratada automaticamente (lib/stock-beverage-auto). */
export const BEVERAGE_AUTO_ACTIVATION='2026-12-20T00:00:00.000Z';
/** Compare instants, not text. A missing/invalid/non-zoned timestamp is not authority to debit inventory. */
export function beverageCompletionInstant(value:unknown):number|null {
 if(typeof value!=='string')return null;
 const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/.exec(value);
 if(!m)return null;
 const [year,month,day,hour,min,sec]=m.slice(1).map(Number);
 const days=[31,year%4===0&&(year%100!==0||year%400===0)?29:28,31,30,31,30,31,31,30,31,30,31];
 if(month<1||month>12||day<1||day>days[month-1]||hour>23||min>59||sec>59)return null;
 const instant=Date.parse(value);
 return Number.isFinite(instant)?instant:null;
}
export const beverageAutoHandled=(d:Pick<Delivery,'completed'|'completed_at'>)=>{
 const instant=beverageCompletionInstant(d.completed_at);
 return Boolean(d.completed&&instant!==null&&instant>=Date.parse(BEVERAGE_AUTO_ACTIVATION));
};
export const isBeverageReviewReceipt=(m:StockMovement)=>m.source_kind==='delivery_beverage_review'||m.id.startsWith('beverage-review:');
export const isBeverageAutoReceipt=(m:StockMovement)=>m.source_kind==='delivery_beverage_auto'||m.id.startsWith('bev-auto:');
const incompleteSiteComposition=(d:Delivery)=>d.source_system==='dfl_site'&&!d.drinks_manual_override&&Boolean(d.site_order_commercial?.items.some(i=>i.compositionSnapshotVersion===2&&Number(i.compositionMissingCount)>0));
const sourceOf=(d:Delivery):BeverageEvidenceSource=>d.drinks_manual_override?'human':d.source_system==='dfl_site'?'site':'order';

export function buildBeverageStockReview(deliveries:Delivery[],products:StockProduct[],movements:StockMovement[],dismissed:string[]=[],now=new Date()):BeverageStockReviewReport{
 const today=dateKey(now);
 const candidates=deliveries.filter(d=>d.completed&&(d.drinks?.trim()||incompleteSiteComposition(d))&&!isCancelledSiteDelivery(d)&&!d.operational_dismissed_at&&!d.developer_test&&!d.exclude_from_reports)
   .map(d=>({d,key:deliveryDate(d)?dateKey(deliveryDate(d)!):''})).filter(x=>x.key&&x.key<today);
 const previous=[...new Set(candidates.map(x=>x.key))].sort().at(-1)||null;
 if(!previous)return{date:null,suggestions:[],unresolved:[]};
 const dismissedIds=new Set(dismissed),movementIds=new Set(movements.map(m=>m.id));
 // The original receipt remains authoritative if a timestamp or operational date changes.
 const autoOrders=new Set<string>(),manualOrders=new Set<string>(),manualPairs=new Set<string>();
 for(const m of movements)if(isBeverageAutoReceipt(m)||isBeverageReviewReceipt(m)){
   const auto=isBeverageAutoReceipt(m);
   const ids=m.source_delivery_ids?.length?m.source_delivery_ids:auto?[m.id.split(':')[1]]:[];
   for(const id of ids)if(id){
     if(auto)autoOrders.add(id);
     else {manualOrders.add(id);manualPairs.add(JSON.stringify([id,m.product_id]));}
   }
 }
 const catalog=new Map<string,StockProduct[]>();
 for(const product of products){
   if(!product.active||product.unit!=='un')continue;
   const key=catalogKey(product.name);if(!key)continue;
   const matches=catalog.get(key)||[];matches.push(product);catalog.set(key,matches);
 }
 const grouped=new Map<string,BeverageStockSuggestion>(),unresolved:UnresolvedBeverage[]=[];
 const reviewed=new Set<string>();
 for(const {d,key} of candidates.filter(x=>x.key===previous)){
   if(reviewed.has(d.id))continue;reviewed.add(d.id);
   const source=sourceOf(d),review=reviewBeverageField(d.drinks??'');
   const explicitLinks=d.source_system==='dfl_site'?[]:reconcileBeverageCatalogLinks(d.drinks??'',d.drinks_catalog_links);
   const addUnresolved=(label:string)=>{
     const id='beverage-unresolved:'+key+':'+d.id+':'+fold(label);
     if(!dismissedIds.has(id)&&!unresolved.some(x=>x.id===id))unresolved.push({id,date:key,deliveryId:d.id,label,source});
   };
   if(incompleteSiteComposition(d))addUnresolved('Composição do combo incompleta — conferir cadastro');
   review.unresolved.forEach(addUnresolved);
   for(const token of review.tokens){
     const label=token.qty+'x '+token.name;
     const linked=explicitLinks.find(l=>l.name===token.name);
     const claimed=d.source_system!=='dfl_site'&&Array.isArray(d.drinks_catalog_links)&&d.drinks_catalog_links.some(l=>l?.name===token.name);
     const matches=linked?products.filter(p=>p.id===linked.product_id&&p.active&&p.unit==='un'):claimed?[]:(catalog.get(catalogKey(token.name))||[]);
     if(matches.length!==1){addUnresolved(label);continue;}
     const product=matches[0];
     if(autoOrders.has(d.id)||(!manualOrders.has(d.id)&&beverageAutoHandled(d))||manualPairs.has(JSON.stringify([d.id,product.id])))continue;
     const id='beverage-review:'+key+':'+product.id;
     if(dismissedIds.has(id)||movementIds.has(id))continue;
     const evidence={deliveryId:d.id,label,source},old=grouped.get(id);
     if(old){
       old.quantity+=token.qty;
       if(!old.deliveryIds.includes(d.id))old.deliveryIds.push(d.id);
       old.labels.push(label);old.evidence.push(evidence);
     }else grouped.set(id,{id,date:key,product,quantity:token.qty,deliveryIds:[d.id],labels:[label],evidence:[evidence],confidence:'alta',confidenceReason:linked?'Produto escolhido no pedido por vínculo de catálogo; confirme a saída física.':'Nome e apresentação correspondentes; confirme a saída física.'});
   }
 }
 return{date:previous,suggestions:[...grouped.values()].sort((a,b)=>b.quantity-a.quantity||a.product.name.localeCompare(b.product.name,'pt-BR')),unresolved:unresolved.sort((a,b)=>a.label.localeCompare(b.label,'pt-BR'))};
}
export function buildBeverageStockSuggestions(deliveries:Delivery[],products:StockProduct[],movements:StockMovement[],dismissed:string[]=[],now=new Date()){return buildBeverageStockReview(deliveries,products,movements,dismissed,now).suggestions}

/** Vínculo confiável pedido→produto: escolha explícita do catálogo ou correspondência única. Ambíguo/desconhecido não baixa nada. */
export type BeverageCatalog=Map<string,StockProduct[]>;
export function buildBeverageCatalog(products:StockProduct[]):BeverageCatalog{
 const catalog:BeverageCatalog=new Map();
 for(const product of products){
   if(!product.active||product.unit!=='un')continue;
   const key=catalogKey(product.name);if(!key)continue;
   catalog.set(key,[...(catalog.get(key)||[]),product]);
 }
 return catalog;
}
export type ResolvedDeliveryBeverage={product:StockProduct;quantity:number;label:string};
export function resolveDeliveryBeverages(d:Delivery,products:StockProduct[],catalog:BeverageCatalog=buildBeverageCatalog(products)):ResolvedDeliveryBeverage[]{
 return resolveDeliveryBeveragesDetailed(d,products,catalog).items;
}
/** `complete` = todo item do campo de bebidas foi resolvido para exatamente um produto (nada desconhecido/ambíguo). */
export function resolveDeliveryBeveragesDetailed(d:Delivery,products:StockProduct[],catalog:BeverageCatalog=buildBeverageCatalog(products)):{items:ResolvedDeliveryBeverage[];complete:boolean}{
 const compositionComplete=!incompleteSiteComposition(d);
 if(!d.drinks?.trim())return{items:[],complete:compositionComplete};
 const review=reviewBeverageField(d.drinks);
 let complete=compositionComplete&&review.unresolved.length===0;
 const explicit=d.source_system==='dfl_site'?[]:reconcileBeverageCatalogLinks(d.drinks,d.drinks_catalog_links);
 const found=new Map<string,{product:StockProduct;quantity:number;label:string}>();
 for(const token of review.tokens){
   const linked=explicit.find(l=>l.name===token.name);
   const claimed=d.source_system!=='dfl_site'&&Array.isArray(d.drinks_catalog_links)&&d.drinks_catalog_links.some(l=>l?.name===token.name);
   const matches=linked?products.filter(p=>p.id===linked.product_id&&p.active&&p.unit==='un'):claimed?[]:(catalog.get(catalogKey(token.name))||[]);
   if(matches.length!==1){complete=false;continue;}
   const product=matches[0],old=found.get(product.id);
   if(old){old.quantity+=token.qty;old.label+=' + '+token.qty+'x '+token.name;}else found.set(product.id,{product,quantity:token.qty,label:token.qty+'x '+token.name});
 }
 return{items:[...found.values()],complete};
}
