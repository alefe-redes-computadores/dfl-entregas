/** R299 P3: bebidas para pedidos, sem atribuir nome de combo à bebida.
 * Somente segmentos que COMEÇAM com um produto de bebida reconhecido são extraídos.
 * Não tenta adivinhar quantidades ocultas no texto de um sanduíche.
 */
export type BeverageToken = { name: string; qty: number };

const BEVERAGE_START = /^(?:coca(?:\s*[- ]\s*cola)?|fanta|guaran[aá]|kuat|sprite|pepsi|schweppes|del\s+valle|suco|[aá]gua|refrigerante|refri|soda|t[oô]nica|cerveja|heineken|energ[eé]tico|red\s*bull)(?![\p{L}\p{N}_])/iu;
const BEVERAGE_SEPARATOR = /\s*\+\s*|\s*;\s*|\r?\n|,\s+(?=(?:\d{1,3}\s*(?:x|×)?\s*)?(?:coca|fanta|guaran[aá]|kuat|sprite|pepsi|schweppes|suco|[aá]gua|refri|refrigerante|del\s+valle))/i;

function quantityAndName(raw: string): BeverageToken | null {
  let text = String(raw || '').trim()
    .replace(/^\s*(?:[-•*]\s*)+/, '')
    .replace(/^(?:bebidas?|refrigerantes?)\s*[:\-]\s*/i, '')
    .replace(/\s+R\$\s*\d+(?:[.,]\d{2})?\s*$/i, '')
    .trim();
  const qtyMatch = text.match(/^(\d{1,3})\s*(?:x|×)?\s+(?=[\p{L}])/iu) ||
    text.match(/^(\d{1,3})\s*(?:x|×)\s*(?=[\p{L}])/iu);
  let qty = 1;
  if (qtyMatch) {
    qty = Number(qtyMatch[1]);
    text = text.slice(qtyMatch[0].length).trim();
  }
  if (qty > 99 || qty < 1 || !BEVERAGE_START.test(text)) return null;
  text = text
    .replace(/^coca\s*[- ]\s*cola\b/i, 'COCA')
    .replace(/\b(\d+(?:[.,]\d+)?)\s*(?:litros?|l)\b/gi, (_, amount: string) => `${amount}L`)
    .replace(/\b(\d{2,4})\s*ml\b/gi, (_, amount: string) => `${amount}ML`)
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleUpperCase('pt-BR');
  if (!text || text.length > 68) return null;
  return {name: text, qty};
}

export function parseBeverageTokens(value: string): BeverageToken[] {
  const result = new Map<string, BeverageToken>();
  for (const piece of String(value || '').slice(0, 5000).split(BEVERAGE_SEPARATOR)) {
    const token = quantityAndName(piece);
    if (!token) continue;
    const current = result.get(token.name);
    result.set(token.name, {name: token.name, qty: (current?.qty || 0) + token.qty});
  }
  return [...result.values()];
}

/** A dedicated beverages field is not a combo description. Unrecognized
 * fragments must remain available for manual review even when other fragments
 * were recognized. A decimal comma is part of a presentation, not a separator.
 */
export function reviewBeverageField(value: string): { tokens: BeverageToken[]; unresolved: string[] } {
  const result = new Map<string, BeverageToken>();
  const unresolved: string[] = [];
  const raw = String(value || '');
  if (raw.length > 5000) return { tokens: [], unresolved: [raw] };
  for (const fragment of splitBeverageField(raw)) {
    const piece = fragment.trim();
    if (!piece) continue;
    const token = quantityAndName(piece);
    if (!token) {
      unresolved.push(piece);
      continue;
    }
    const current = result.get(token.name);
    result.set(token.name, { name: token.name, qty: (current?.qty || 0) + token.qty });
  }
  return { tokens: [...result.values()], unresolved };
}

export function normalizeBeverageList(input: readonly string[]): string[] {
  const result = new Map<string, number>();
  for (const value of input) {
    const {tokens,unresolved}=reviewBeverageField(value);
    for(const original of unresolved) {
      if(original && !result.has(original)) result.set(original,1);
    }
    for (const token of tokens) {
      result.set(token.name, (result.get(token.name) || 0) + token.qty);
    }
  }
  return [...result].map(([name,qty])=>qty>1?`${qty}x ${name}`:name);
}

/** Dedicated field delimiter: decimal commas are not item delimiters. */
function splitBeverageField(raw:string):string[]{return raw.split(/\s*\+\s*|\s*;\s*|\r?\n|,(?!\d)|(?<!\d),/);}

/** Changes one recognized description in a draft only. Unknown fragments and
 * other products remain untouched; never creates an inventory transaction. */
export function changeBeverageDraftQuantity(raw:string,name:string,delta:1|-1):string {
  const selected=quantityAndName(name);
  if(!selected||selected.qty!==1||raw.length>5000)return raw;
  const fragments=splitBeverageField(raw);
  const target=selected.name;
  let total=0;
  for(const fragment of fragments){const token=quantityAndName(fragment);if(token?.name===target)total+=token.qty;}
  const next=total+delta;
  if(next<0||next>999||next===total)return raw;
  const replacement:string[]=[];
  for(let remaining=next;remaining>0;remaining-=99){const count=Math.min(remaining,99);replacement.push(count===1?target:count+'x '+target);}
  let inserted=false;
  const result=fragments.flatMap(fragment=>{
    const token=quantityAndName(fragment);
    if(token?.name!==target)return fragment.trim()?[fragment.trim()]:[];
    if(inserted)return [];
    inserted=true;return replacement;
  });
  if(!inserted)result.push(...replacement);
  const output=result.join('; ');
  return output.length<=5000?output:raw;
}

export function beverageDraftChoices(products:readonly {id:string;name:string;active:boolean;unit:string}[],draft:string):string[]{
  const choices=new Set(reviewBeverageField(draft).tokens.map(t=>t.name));
  for(const product of products){
    if(!product.active||product.unit!=='un')continue;
    const parsed=reviewBeverageField(product.name);
    if(parsed.unresolved.length===0&&parsed.tokens.length===1&&parsed.tokens[0].qty===1)choices.add(parsed.tokens[0].name);
  }
  return [...choices].sort((a,b)=>a.localeCompare(b,'pt-BR'));
}

/** Explicit operator selection; legacy text remains authoritative for quantity,
 * sharing and integration. No inventory write or inference of package factors. */
export type BeverageCatalogLink={
  name:string;
  product_id:string;
  product_name:string;
  qty:number;
  unit:'un';
};
type CatalogBeverage={id:string;name:string;active:boolean;unit:string;barcode?:string};
/** Ignore invalid/conflicting links instead of silently choosing one.
 * Quantity follows the dedicated text token; never a second authority. */
export function reconcileBeverageCatalogLinks(raw:string,links:readonly BeverageCatalogLink[]|undefined):BeverageCatalogLink[]{
 const tokens=new Map(reviewBeverageField(raw).tokens.map(t=>[t.name,t.qty]));
 const candidates=(Array.isArray(links)?links:[]).filter(l=>l&&typeof l.name==='string'&&typeof l.product_id==='string'&&l.product_id.trim()===l.product_id&&l.product_id.length>0&&l.product_id.length<=128&&!l.product_id.includes('/')&&typeof l.product_name==='string'&&l.product_name.trim().length>0&&l.product_name.length<=180&&l.unit==='un'&&tokens.has(l.name));
 return candidates.filter((l,_,all)=>all.filter(other=>other.name===l.name||other.product_id===l.product_id).length===1).map(l=>({name:l.name,product_id:l.product_id,product_name:l.product_name,qty:tokens.get(l.name)!,unit:'un'}));
}
export function beverageCatalogOptions(products:readonly CatalogBeverage[],name:string):CatalogBeverage[]{
 return products.filter(p=>{
  if(!p.active||p.unit!=='un'||!p.id||p.id.includes('/'))return false;
  const parsed=reviewBeverageField(p.name);
  return parsed.unresolved.length===0&&parsed.tokens.length===1&&parsed.tokens[0].qty===1&&parsed.tokens[0].name===name;
 });
}
export function selectBeverageCatalogLink(raw:string,links:readonly BeverageCatalogLink[]|undefined,name:string,product:CatalogBeverage):BeverageCatalogLink[]{
 const previous=reconcileBeverageCatalogLinks(raw,links);
 const token=reviewBeverageField(raw).tokens.find(t=>t.name===name);
 if(!token||!beverageCatalogOptions([product],name).length)return previous;
 return reconcileBeverageCatalogLinks(raw,[...previous.filter(l=>l.name!==name&&l.product_id!==product.id),{name,product_id:product.id,product_name:product.name,qty:token.qty,unit:'un'}]);
}

/** Validate newly selected catalog relations against the same remote snapshot
 * as the order write. Archived historical relations may remain unchanged. */
export async function assertBeverageCatalogLinks(
 rows:readonly {raw:string;links:BeverageCatalogLink[];previous?:BeverageCatalogLink[]}[],
 read:(id:string)=>Promise<CatalogBeverage|undefined>,
):Promise<void>{
 const pending=new Map<string,BeverageCatalogLink[]>();
 for(const row of rows){
  if(!Array.isArray(row.links))throw Error('Vínculo de bebida inválido. Confira o pedido.');
  const normalized=reconcileBeverageCatalogLinks(row.raw,row.links);
  if(normalized.length!==row.links.length||normalized.some((l,i)=>l.qty!==row.links[i].qty))
   throw Error('Descrição ou quantidade de bebida mudou. Confira os vínculos.');
  for(const link of normalized){
   if((row.previous||[]).some(p=>p.product_id===link.product_id&&p.name===link.name&&p.product_name===link.product_name&&p.unit===link.unit))continue;
   pending.set(link.product_id,[...(pending.get(link.product_id)||[]),link]);
  }
 }
 await Promise.all([...pending].map(async ([id,links])=>{
  const product=await read(id);
  if(!product||product.id!==id||links.some(link=>product.name!==link.product_name||!beverageCatalogOptions([product],link.name).length))
   throw Error('Produto vinculado à bebida não está mais disponível com essa apresentação. Confira o catálogo.');
 }));
}
