import type { StockSupplyUnit } from '@/types';

/** Receipt text is evidence for a draft, not financial or physical authority. */
export const RECEIPT_TEXT_LIMIT = 24000;
export const RECEIPT_LINE_LIMIT = 500;
export const RECEIPT_ITEM_LIMIT = 80;
export type ReceiptItem = { name:string; code?:string; unit:StockSupplyUnit; quantity:number; unitCents:number; totalCents:number; lines:number[] };
export type ReceiptReading = { items:ReceiptItem[]; unrecognized:{line:number;text:string}[]; subtotalCents:number; declaredTotalCents:number|null; error:string|null };
const unitMap:Record<string,StockSupplyUnit>={UN:'un',UND:'un',PC:'un',KG:'kg',G:'g',L:'l',LT:'l',ML:'ml',CX:'cx',PCT:'pct',FD:'fardo',FARDO:'fardo'};
const quantityPattern=String.raw`\d{1,7}(?:[,.]\d{1,4})?`;
const moneyPattern=String.raw`(?:\d{1,3}(?:\.\d{3})+,\d{2}|\d{1,9}[,.]\d{2})`;
const units=Object.keys(unitMap).sort((a,b)=>b.length-a.length).join('|');
const inline=new RegExp('^(.+?)\\s+('+quantityPattern+')\\s*('+units+')\\s*[x×]\\s*(?:R\\$\\s*)?('+moneyPattern+')\\s+(?:R\\$\\s*)?('+moneyPattern+')$','i');
const details=new RegExp('^(?:QTD|QUANTIDADE)\\.?\\s*:?\\s*('+quantityPattern+')\\s+(?:UN\\.?\\s*:?\\s*)?('+units+')\\s+(?:VL\\.?\\s*UNIT\\.?|VALOR\\s+UNIT[AÁ]RIO)\\s*:?\\s*(?:R\\$\\s*)?('+moneyPattern+')\\s+(?:VL\\.?\\s*TOTAL|VALOR\\s+TOTAL)\\s*:?\\s*(?:R\\$\\s*)?('+moneyPattern+')$','i');
const declared=new RegExp('^(?:VALOR TOTAL(?:\\s+R\\$)?|TOTAL A PAGAR(?:\\s+R\\$)?)\\s*[:=]?\\s*(?:R\\$\\s*)?('+moneyPattern+')$','i');
const decimal=(s:string)=>Number(s.replace(',','.'));
const cents=(s:string)=>Math.round(Number(s.includes(',')?s.replace(/\./g,'').replace(',','.'):s)*100);
const normalized=(s:string)=>s.normalize('NFC').toLocaleUpperCase('pt-BR').replace(/\s+/g,' ').trim();
const discrete=(u:StockSupplyUnit)=>['un','cx','pct','fardo'].includes(u);
const rounded=(q:number)=>Math.round(q*10000)/10000;
const lineTotal=(q:number,p:number)=>Math.round(q*p+1e-7);
function item(nameRaw:string,qRaw:string,uRaw:string,pRaw:string,tRaw:string,lines:number[]):ReceiptItem|null {
  const prefix=nameRaw.match(/^(?:\d{2,4}\s+)?(\d{5,14})\s+(.+)$/);
  const name=(prefix?prefix[2]:nameRaw).trim();
  const quantity=decimal(qRaw),unit=unitMap[uRaw.toUpperCase()],unitCents=cents(pRaw),totalCents=cents(tRaw);
  if(!name||name.length>160||!/[A-Za-zÀ-ÿ]/.test(name)||/^(TOTAL|SUBTOTAL|DESCONTO|TROCO|PAGAMENTO|ACR[EÉ]SCIMO)\b/i.test(name)||!unit||quantity<=0||!Number.isFinite(quantity)||discrete(unit)&&!Number.isInteger(quantity)||!Number.isSafeInteger(unitCents)||unitCents<=0||!Number.isSafeInteger(totalCents)||totalCents<=0||lineTotal(quantity,unitCents)!==totalCents)return null;
  return {name,code:prefix?.[1],quantity,unit,unitCents,totalCents,lines};
}
export function readPurchaseReceipt(raw:string):ReceiptReading {
  const empty:ReceiptReading={items:[],unrecognized:[],subtotalCents:0,declaredTotalCents:null,error:null};
  if(raw.length>RECEIPT_TEXT_LIMIT)return {...empty,error:'O texto excede o limite. Confira uma parte por vez.'};
  const source=raw.split(/\r?\n/).map((text,i)=>({line:i+1,text:text.trim().replace(/\s+/g,' ')})).filter(x=>x.text);
  if(source.length>RECEIPT_LINE_LIMIT)return {...empty,error:'Há muitas linhas. Reduza o trecho antes de interpretar.'};
  const items:ReceiptItem[]=[],unrecognized:ReceiptReading['unrecognized']=[],totals=new Set<number>();
  for(let i=0;i<source.length;i++){
    const current=source[i],m=inline.exec(current.text),d=declared.exec(current.text);
    if(d){totals.add(cents(d[1]));continue;}
    let parsed=m?item(m[1],m[2],m[3],m[4],m[5],[current.line]):null;
    if(!parsed&&!m&&i+1<source.length){
      const next=source[i+1],match=details.exec(next.text);
      if(match&&next.line===current.line+1){
        parsed=item(current.text,match[1],match[2],match[3],match[4],[current.line,next.line]);
        if(parsed)i++;
      }
    }
    if(!parsed){unrecognized.push(current);continue;}
    // Group only exact descriptions, explicit codes (if present), units and unit prices.
    // Never combine individually rounded lines if the resulting total would change.
    const prior=items.find(x=>normalized(x.name)===normalized(parsed!.name)&&x.code===parsed!.code&&x.unit===parsed!.unit&&x.unitCents===parsed!.unitCents&&lineTotal(rounded(x.quantity+parsed!.quantity),x.unitCents)===x.totalCents+parsed!.totalCents);
    if(prior){prior.quantity=rounded(prior.quantity+parsed.quantity);prior.totalCents+=parsed.totalCents;prior.lines.push(...parsed.lines);}
    else items.push(parsed);
    if(items.length>RECEIPT_ITEM_LIMIT)return {...empty,error:'O cupom contém muitos itens distintos. Revise o texto antes de continuar.'};
  }
  return {items,unrecognized,subtotalCents:items.reduce((sum,x)=>sum+x.totalCents,0),declaredTotalCents:totals.size===1?[...totals][0]:null,error:totals.size>1?'Foram encontrados totais divergentes. Confira o texto do cupom.':null};
}
/** Physical conversion only for known compatible units; packaging requires human review. */
export function receiptUnitFactor(from:StockSupplyUnit,to:StockSupplyUnit):number|null {
  if(from===to)return 1;
  if(from==='g'&&to==='kg'||from==='ml'&&to==='l')return .001;
  if(from==='kg'&&to==='g'||from==='l'&&to==='ml')return 1000;
  return null;
}
