import type { StockSupplyUnit,StockReceiptLine,StockReceiptCodeKind,StockProduct,StockReceiptDocument,StockSupply } from '@/types';
export const RECEIPT_TEXT_LIMIT = 24000;
export const RECEIPT_LINE_LIMIT = 500;
export const RECEIPT_ITEM_LIMIT = 80;
export type ReceiptItem = { name:string; code?:string; codeKind?:StockReceiptCodeKind; unit:StockSupplyUnit; quantity:number; unitCents:number; totalCents:number; lines:number[]; sources:StockReceiptLine[]; catalogProductId?:string };
export type ReceiptReading = { items:ReceiptItem[]; unrecognized:{line:number;text:string}[]; subtotalCents:number; declaredTotalCents:number|null; declaredGrossCents:number|null; documentDiscountCents:number; documentSurchargeCents:number; itemDiscountCents:number; itemSurchargeCents:number; error:string|null };
const unitMap:Record<string,StockSupplyUnit>={UN:'un',UND:'un',PC:'un',KG:'kg',G:'g',L:'l',LT:'l',ML:'ml',CX:'cx',PCT:'pct',FD:'fardo',FARDO:'fardo'};
const quantityPattern='\\d{1,7}(?:[,.]\\d{1,4})?';
const moneyPattern='(?:\\d{1,3}(?:\\.\\d{3})+,\\d{2}|\\d{1,9}[,.]\\d{2})';
const pricePattern='(?:\\d{1,3}(?:\\.\\d{3})+,\\d{2,4}|\\d{1,9}[,.]\\d{2,4})';
const units=Object.keys(unitMap).sort((a,b)=>b.length-a.length).join('|');
const suffix='(?:\\s+(?:DESCONTO|DESC)\\s*:?\\s*(?:R\\$\\s*)?('+moneyPattern+'))?(?:\\s+(?:ACRÉSCIMO|ACRESCIMO|ACR)\\s*:?\\s*(?:R\\$\\s*)?('+moneyPattern+'))?';
const inline=new RegExp('^(.+?)\\s+('+quantityPattern+')\\s*('+units+')\\s*[x×]\\s*(?:R\\$\\s*)?('+pricePattern+')\\s+(?:R\\$\\s*)?('+moneyPattern+')'+suffix+'$','i');
const details=new RegExp('^(?:QTD|QUANTIDADE)\\.?\\s*:?\\s*('+quantityPattern+')\\s+(?:UN\\.?\\s*:?\\s*)?('+units+')\\s+(?:VL\\.?\\s*UNIT\\.?|VALOR\\s+UNIT[AÁ]RIO)\\s*:?\\s*(?:R\\$\\s*)?('+pricePattern+')\\s+(?:VL\\.?\\s*TOTAL|VALOR\\s+TOTAL)\\s*:?\\s*(?:R\\$\\s*)?('+moneyPattern+')'+suffix+'$','i');
const declared=new RegExp('^(VALOR TOTAL|SUBTOTAL|TOTAL A PAGAR|VALOR A PAGAR|DESCONTO TOTAL|TOTAL DESCONTOS?|ACR[EÉ]SCIMO TOTAL|TOTAL ACR[EÉ]SCIMOS?)(?:\\s+R\\$)?\\s*[:=]?\\s*(?:R\\$\\s*)?('+moneyPattern+')$','i');
const decimal=(s:string)=>Number(s.replace(',','.'));
const brDecimal=(s:string)=>Number(s.includes(',')?s.replace(/\./g,'').replace(',','.'):s);
const cents=(s:string)=>Math.round(brDecimal(s)*100);
const normalized=(s:string)=>s.normalize('NFC').toLocaleUpperCase('pt-BR').replace(/\s+/g,' ').trim();
const discrete=(u:StockSupplyUnit)=>['un','cx','pct','fardo'].includes(u);
const rounded=(q:number)=>Math.round(q*10000)/10000;
/** Exact half-up arithmetic; four decimal quantities and prices never reconstruct net cents from an average. */
function grossCents(quantity:number,price10000:number):number{
  const numerator=BigInt(Math.round(quantity*10000))*BigInt(price10000);
  return Number((numerator+BigInt(500000))/BigInt(1000000));
}
export function validReceiptGtin(code:string):boolean{
  if(!/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(code)||/^0+$/.test(code))return false;
  const sum=code.slice(0,-1).split('').reverse().reduce((n,d,i)=>n+Number(d)*(i%2===0?3:1),0);
  return (10-sum%10)%10===Number(code.slice(-1));
}
function identify(raw:string):{name:string;code?:string;codeKind?:StockReceiptCodeKind}{
  const explicit=raw.match(/^(?:\d{2,4}\s+)?(EAN|GTIN|C[ÓO]D(?:IGO)?)\s*[:#]?\s*(\d{1,14})\s+(.+)$/i);
  if(explicit){
    const commercial=/^(EAN|GTIN)$/i.test(explicit[1]);
    return {name:explicit[3].trim(),code:explicit[2],codeKind:commercial?(validReceiptGtin(explicit[2])?'gtin':'unverified'):'supplier'};
  }
  const prefix=raw.match(/^(?:\d{2,4}\s+)?(\d{5,14})\s+(.+)$/);
  return prefix?{name:prefix[2].trim(),code:prefix[1],codeKind:'supplier'}:{name:raw.trim()};
}
export function receiptFromSource(source:StockReceiptLine):ReceiptItem{
  return {name:source.name,code:source.code,codeKind:source.code_kind,unit:source.unit,quantity:source.quantity,unitCents:source.unit_price_10000/100,totalCents:source.total_cents,lines:[...source.lines],sources:[source]};
}
function item(nameRaw:string,qRaw:string,uRaw:string,pRaw:string,tRaw:string,lines:number[],discountRaw?:string,surchargeRaw?:string):ReceiptItem|null{
  const {name,code,codeKind}=identify(nameRaw);
  const quantity=decimal(qRaw),unit=unitMap[uRaw.toUpperCase()],price=Math.round(brDecimal(pRaw)*10000),total=cents(tRaw);
  const discount=discountRaw?cents(discountRaw):0,surcharge=surchargeRaw?cents(surchargeRaw):0;
  if(!name||name.length>160||!/[A-Za-zÀ-ÿ]/.test(name)||/^(TOTAL|SUBTOTAL|DESCONTO|TROCO|PAGAMENTO|ACR[EÉ]SCIMO)\b/i.test(name)||!unit||quantity<=0||!Number.isFinite(quantity)||discrete(unit)&&!Number.isInteger(quantity)||!Number.isSafeInteger(price)||price<=0||!Number.isSafeInteger(total)||total<0||!Number.isSafeInteger(discount)||!Number.isSafeInteger(surcharge))return null;
  const gross=grossCents(quantity,price);
  if(!Number.isSafeInteger(gross)||gross<=0||discount>gross+surcharge||gross-discount+surcharge!==total)return null;
  return receiptFromSource({lines,name,...(code?{code,code_kind:codeKind}:{}),unit,quantity,unit_price_10000:price,gross_cents:gross,discount_cents:discount,surcharge_cents:surcharge,total_cents:total});
}
const sameIdentity=(a:ReceiptItem,b:ReceiptItem)=>normalized(a.name)===normalized(b.name)&&a.code===b.code&&a.codeKind===b.codeKind&&a.unit===b.unit;
function append(a:ReceiptItem,b:ReceiptItem):ReceiptItem{
  const quantity=rounded(a.quantity+b.quantity),totalCents=a.totalCents+b.totalCents;
  return {...a,quantity,totalCents,unitCents:totalCents/quantity,lines:[...a.lines,...b.lines],sources:[...a.sources,...b.sources]};
}
/** Group visually by compatible identity, never erase different source prices. */
export function groupReceiptItems(items:readonly ReceiptItem[]):ReceiptItem[]{
  const groups:ReceiptItem[]=[];
  for(const item of items){
    const index=groups.findIndex(g=>sameIdentity(g,item));
    if(index===-1)groups.push({...item,lines:[...item.lines],sources:[...item.sources]});
    else groups[index]=append(groups[index],item);
  }
  return groups;
}
export function readPurchaseReceipt(raw:string):ReceiptReading{
  const empty:ReceiptReading={items:[],unrecognized:[],subtotalCents:0,declaredTotalCents:null,declaredGrossCents:null,documentDiscountCents:0,documentSurchargeCents:0,itemDiscountCents:0,itemSurchargeCents:0,error:null};
  if(raw.length>RECEIPT_TEXT_LIMIT)return {...empty,error:'O texto excede o limite. Recorte o cupom antes de tentar novamente.'};
  const source=raw.split(/\r?\n/).map((text,i)=>({line:i+1,text:text.trim().replace(/\s+/g,' ')})).filter(x=>x.text);
  if(source.length>RECEIPT_LINE_LIMIT)return {...empty,error:'Há muitas linhas. Reduza o trecho antes de interpretar.'};
  const items:ReceiptItem[]=[],unrecognized:ReceiptReading['unrecognized']=[];
  const payable=new Set<number>(),grossTotals=new Set<number>(),discounts=new Set<number>(),surcharges=new Set<number>();
  for(let i=0;i<source.length;i++){
    const current=source[i],m=inline.exec(current.text),d=declared.exec(current.text);
    if(d){const name=normalized(d[1]);(name.includes('PAGAR')?payable:name.includes('DESCONTO')?discounts:/ACR[EÉ]SCIMO/.test(name)?surcharges:grossTotals).add(cents(d[2]));continue;}
    let parsed=m?item(m[1],m[2],m[3],m[4],m[5],[current.line],m[6],m[7]):null;
    if(!parsed&&!m&&i+1<source.length){
      const next=source[i+1],match=details.exec(next.text);
      if(match&&next.line===current.line+1){
        parsed=item(current.text,match[1],match[2],match[3],match[4],[current.line,next.line],match[5],match[6]);
        if(parsed)i++;
      }
    }
    if(!parsed){unrecognized.push(current);continue;}
    const prior=items.findIndex(x=>sameIdentity(x,parsed!)&&x.sources.every(s=>s.unit_price_10000===parsed!.sources[0].unit_price_10000&&s.discount_cents===0&&s.surcharge_cents===0)&&parsed!.sources[0].discount_cents===0&&parsed!.sources[0].surcharge_cents===0&&grossCents(rounded(x.quantity+parsed!.quantity),parsed!.sources[0].unit_price_10000)===x.totalCents+parsed!.totalCents);
    if(prior!==-1)items[prior]=append(items[prior],parsed);else items.push(parsed);
    if(items.length>RECEIPT_ITEM_LIMIT)return {...empty,error:'O cupom contém muitos itens distintos. Revise o texto antes de continuar.'};
  }
  const first=(s:Set<number>)=>s.size===1?[...s][0]:null;
  const rows=items.flatMap(x=>x.sources),itemDiscountCents=rows.reduce((sum,x)=>sum+x.discount_cents,0),itemSurchargeCents=rows.reduce((sum,x)=>sum+x.surcharge_cents,0);
  const documentDiscountCents=first(discounts)??0,documentSurchargeCents=first(surcharges)??0;
  const declaredGrossCents=first(grossTotals),declaredTotalCents=first(payable)??(!documentDiscountCents&&!documentSurchargeCents?declaredGrossCents:null);
  return {items,unrecognized,subtotalCents:items.reduce((sum,x)=>sum+x.totalCents,0),declaredTotalCents,declaredGrossCents,documentDiscountCents,documentSurchargeCents,itemDiscountCents,itemSurchargeCents,error:[payable,grossTotals,discounts,surcharges].some(s=>s.size>1)?'Foram encontrados valores declarados divergentes. Confira o texto do cupom.':null};
}
export function receiptUnitFactor(from:StockSupplyUnit,to:StockSupplyUnit):number|null{
  if(from===to)return 1;
  if(from==='g'&&to==='kg'||from==='ml'&&to==='l')return .001;
  if(from==='kg'&&to==='g'||from==='l'&&to==='ml')return 1000;
  return null;
}
/** Unlabeled supplier codes are never GTINs, even if their checksum happens to match. */
export function receiptCatalogSuggestion(item:ReceiptItem,products:readonly StockProduct[]):StockProduct|null{
  if(item.codeKind!=='gtin'||!item.code||!validReceiptGtin(item.code))return null;
  const code=item.code.padStart(14,'0');
  const matches=products.filter(p=>p.barcode&&validReceiptGtin(p.barcode)&&p.barcode.padStart(14,'0')===code);
  return matches.length===1&&matches[0].active&&receiptUnitFactor(item.unit,matches[0].unit)!==null?matches[0]:null;
}
export function distinctReceiptLines(a:{lines:number[]}|undefined,b:{lines:number[]}|undefined):boolean{
  return Boolean(a?.lines.length&&b?.lines.length&&a.lines.every(line=>!b!.lines.includes(line)));
}

/** NFC-e/NF-e access key check; not proof of fiscal authorization or ownership. */
export function validFiscalAccessKey(key:string):boolean{
  if(!/^\d{44}$/.test(key)||/^0+$/.test(key)||!['55','65'].includes(key.slice(20,22)))return false;
  const sum=key.slice(0,-1).split('').reverse().reduce((n,d,i)=>n+Number(d)*(2+i%8),0);
  const remainder=11-sum%11;
  return (remainder>=10?0:remainder)===Number(key[43]);
}
export function receiptAccessKey(raw:string):string|null{
  const found=new Set<string>();
  const rows=raw.split(/\r?\n/);
  for(let i=0;i<rows.length;i++){
    const m=rows[i].match(/^\s*CHAVE\s+(?:DE\s+)?ACESSO\s*:?\s*([\d\s]*)$/i);
    if(!m)continue;
    const candidate=(m[1].trim()||rows[i+1]||'').replace(/\s/g,'');
    if(validFiscalAccessKey(candidate))found.add(candidate);
  }
  return found.size===1?[...found][0]:null;
}
export async function receiptKeyDigest(raw:string):Promise<string|undefined>{
  const key=receiptAccessKey(raw);
  if(!key||!globalThis.crypto?.subtle)return undefined;
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}
export function receiptDocumentEvidence(reading:ReceiptReading,rows:readonly ReceiptItem[],digest?:string):StockReceiptDocument{
  return {recognized_cents:reading.subtotalCents,selected_cents:rows.reduce((sum,r)=>sum+r.totalCents,0),declared_total_cents:reading.declaredTotalCents,declared_gross_cents:reading.declaredGrossCents,document_discount_cents:reading.documentDiscountCents,document_surcharge_cents:reading.documentSurchargeCents,item_discount_cents:reading.itemDiscountCents,item_surcharge_cents:reading.itemSurchargeCents,unrecognized_count:reading.unrecognized.length,...(digest?{fiscal_key_digest:digest}:{})};
}
export function receiptDocumentMatches(document:StockReceiptDocument|undefined,supplies:readonly StockSupply[],excludeId?:string):StockSupply[]{
  const digest=document?.fiscal_key_digest;
  if(!digest||!/^[a-f0-9]{64}$/.test(digest))return [];
  return supplies.filter(s=>s.id!==excludeId&&s.receipt_document?.fiscal_key_digest===digest);
}
export function receiptNeedsReason(document:StockReceiptDocument,productsCents:number,duplicate:boolean):boolean{
  return duplicate||document.declared_total_cents===null||productsCents!==document.declared_total_cents;
}
export function reconciledReceipt(document:StockReceiptDocument,productsCents:number,reason:string):StockReceiptDocument{
  return {...document,reviewed_products_cents:productsCents,review_reason:reason.trim().slice(0,500)};
}

/** New fiscal documents must remain consistent at each write boundary. Legacy purchases
 * without document evidence retain their established contract. */
export function receiptDocumentConsistent(supply:StockSupply):boolean{
  const document=supply.receipt_document;
  if(!document)return true;
  const money=(value:number)=>Math.round(value*100);
  if(!supply.items.length||supply.items.some(item=>item.receipt_evidence&&(typeof item.total_price!=='number'||!Number.isFinite(item.total_price)||item.total_price<0)))return false;
  const products=supply.items.reduce((sum,item)=>sum+money(item.total_price??0),0);
  const amounts=[supply.products_amount,supply.transport_amount??0,supply.other_costs??0,supply.total_amount];
  if(amounts.some(value=>!Number.isFinite(value)||value<0||!Number.isSafeInteger(money(value))))return false;
  if(products!==money(amounts[0])||money(amounts[0])+money(amounts[1])+money(amounts[2])!==money(amounts[3])||document.reviewed_products_cents!==products)return false;
  return !receiptNeedsReason(document,products,false)||Boolean(document.review_reason?.trim());
}
export function assertReceiptDocumentConsistent(supply:StockSupply){
  if(!receiptDocumentConsistent(supply))throw Error('Concilie os valores do cupom na compra antes de confirmar.');
}
