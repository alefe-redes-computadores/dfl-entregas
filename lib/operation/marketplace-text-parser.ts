import type { OrderOrigin } from '@/types';
import { applyIfoodPaidDefault, normalizeSpokenMoney, parseIfoodOrdersText, type IfoodParserContext, type ParsedIfoodOrder } from '@/lib/ifood-order-parser';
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

const LOOSE_DRINK=/^(?:\d{1,2}\s*[x×]\s*)?(?:coca(?:-cola)?|guaran[aá]|fanta|sprite|suco|refrigerante|refri|[aá]gua|schweppes|del valle|kuat|pepsi|soda|t[oô]nica)\b[\p{L}\d .,-]{0,60}$/iu;
/** Selected channels only. Never infer payment, settlement or provenance from a number. */
function compactMarketplace(source:'keeta'|'food99',raw:string):ParsedIfoodOrder[]|null{
  const normalized=raw.replace(/^(\s*#?\d{3,6})[ ]+(R\$\s*)?(\d+[.,]\d{2})[ ]+(\p{L}[\p{L}'’ .-]+)$/gimu,'$1\n$2$3\n$4');
  const lines=normalized.split(/\r?\n|[;|·]|\s+[-–—/]\s+|\t+/u).map(s=>s.trim().replace(/\s+/g,' ')).filter(Boolean);
  if(lines.length>24||!lines.some(line=>/^#?\d{3,6}$|^(?:R\$\s*)?\d+(?:\.\d{3})*[.,]\d{2}$/i.test(line)))return null;
  const ids=new Set<string>(),names=new Set<string>(),amounts=new Set<string>(),phones=new Set<string>();
  let unknown=false,invalidAmount=false;
  const lone:string[]=[];
  const addresses=new Set<string>(),supplement:string[]=[];
  const order=emptyOrder();
  for(const line of lines){
    if(explicitHeader(line)||/^[-—–=*]{2,}$/.test(line))continue;
    if(/^(?:pagamento|forma de pagamento|bebidas?|obs(?:ervação)?|nota)\s*[:-]|^(?:pago no app|pagamento aprovado|a pagar|pagamento pendente)$/i.test(line)){supplement.push(line);continue;}
    if(/^\d{1,3}\s*[x×]\s*\p{L}/iu.test(line))continue;
    const settled=line.match(/^(?:R\$\s*(\d+(?:\.\d{3})*(?:,\d{2})?)|(\d+[.,]\d{2}))\s+((?:pago|paga|a pagar|pendente|pix|dinheiro|cart[aã]o|cr[eé]dito|d[eé]bito)(?:\s+.*)?)$/i);
    if(settled){
      const amount=Number((settled[1]||settled[2]).replace(/\.(?=\d{3})/g,'').replace(',','.'));
      if(amount>0&&amount<=999999)amounts.add(amount.toFixed(2).replace('.',','));else invalidAmount=true;
      supplement.push(`R$ ${(settled[1]||settled[2])} ${settled[3]}`);continue;
    }
    if(LOOSE_DRINK.test(line)){supplement.push(line);continue;}
    const id=line.match(/^(?:(?:pedido|order|número do pedido)\s*[:#-]?\s*)?#?(\d{3,6})$/i)?.[1];
    if(id&&(source==='keeta'||id.length===4||id.length===6)){ids.add(id);continue;}
    const money=line.match(/^(?:(?:total|valor)(?: do pedido)?\s*[:=-]?\s*)?(R\$\s*)?(\d{1,6}|\d{1,3}(?:\.\d{3})+)([.,]\d{2})?$/i);
    if(money&&(money[1]||money[3])){
      const amount=Number(money[2].replace(/\./g,'')+(money[3]||'').replace(',','.'));
      if(amount>0&&amount<=999999)amounts.add(amount.toFixed(2).replace('.',','));
      else invalidAmount=true;
      continue;
    }
    const phone=line.replace(/^(?:tel(?:efone)?|whatsapp|celular)\s*[:=-]?\s*/i,'');
    if(/^(?:\+?55\s*)?\(?[1-9]\d\)?\s*9?\d{4}[- ]?\d{4}$/.test(phone)){phones.add(phone.replace(/\D/g,''));continue;}
    if(/^(?:rua|avenida|av\.?|travessa|alameda|praça|rodovia|bairro|endereço|r\.)\s/i.test(line)){addresses.add(line.replace(/^endereço\s*:\s*/i,''));continue;}
    if(/^(?:\d+\s*x|qtd|quantidade)\s*\d*$/i.test(line))continue;
    const name=line.replace(/^(?:cliente|nome(?: do cliente)?)\s*[:=-]\s*/i,'');
    if(name.length<=90&&/^[\p{L}][\p{L}'’.-]*(?: [\p{L}][\p{L}'’.-]*)+$/u.test(name)&&
      !/\b(?:pix|pago|paga|pagamento|dinheiro|cartão|crédito|débito|total|valor|entrega|retirada|pedido|troco|lanche|combo|hamburguer|pizza|coca|bebida|taxa|desconto|sem|com|cliente|loja|apto|bloco|torre)\b/iu.test(name)){
      names.add(name);continue;
    }
    // Cliente de um nome só: aceito apenas quando for a única palavra solta do bloco.
    if(/^\p{Lu}[\p{Ll}'’-]{2,29}$/u.test(name)&&!/^(?:centro|casa|bairro|fundos|portão|entrega|retirada|pago|paga|pix|dinheiro|cartão|total|valor|troco|observação|obs|sim|não|keeta|ifood|whatsapp|loja|rua|avenida)$/iu.test(name)){lone.push(name);continue;}
    unknown=true;
  }
  if(lone.length){if(lone.length===1&&!names.size&&ids.size===1)names.add(lone[0]);else unknown=true;}
  if(ids.size>1)return [];
  if(unknown||(!ids.size&&!amounts.size&&!names.size))return null;
  if(supplement.length){
    const detail=source==='keeta'?parseKeetaOrdersText(supplement.join('\n'))[0]:parseIfoodOrdersText(supplement.join('\n'))[0];
    if(!detail)return null;
    order.paymentMethod=detail.paymentMethod;
    order.isPaid=detail.isPaid;
    if(detail.paymentReview)order.paymentReview=true;
    order.drinks=detail.drinks;order.observations=detail.observations;
  }
  order.sourceText=raw;
  order.orderId=[...ids][0]||'';
  if(names.size===1)order.customerName=[...names][0];
  if(phones.size===1)order.phone=[...phones][0];
  if(addresses.size===1)order.address=[...addresses][0];
  if(names.size>1||phones.size>1||addresses.size>1)order.identityReview=true;
  if(invalidAmount||amounts.size>1)order.financialReview=true;
  else order.customerCharge=order.value=[...amounts][0]||'';
  return [order];
}
/** Um pedido por linha: canal/número no início e endereço, cliente e cobrança na mesma linha. */
const INLINE_START=/^(?:(ifood|99\s*food|food\s*99|keeta|whatsapp|loja)\b\s*[:\-–|]?\s*(?:pedido\s*)?#?((?=[a-z0-9]{0,11}\d)[a-z0-9]{3,12})?|(?:pedido\s*)?#(\d{3,6})|pedido\s+(\d{3,6})|(\d{3,6})(?=\s+\p{L}))(?![\d\p{L}])/iu;
const INLINE_STREET=/(?<![\p{L}])(?:rua|r\.|avenida|av\.?|travessa|alameda|pra[çc]a|rodovia|estrada)\s+/iu;
const INLINE_TAIL=/(?<![\p{L}])(?:pix|dinheiro|cart[aã]o|cr[eé]dito|d[eé]bito|pago|paga|a pagar|troco|total|valor)(?![\p{L}])|R\$/iu;
const brl=(v:string)=>Number(v.replace(/\.(?=\d{3}(?:\D|$))/g,'').replace(',','.'));
const inlineMoney=(n:number)=>n.toFixed(2).replace('.',',');
function inlineStart(line:string){
 const m=line.trim().replace(/^[•*]+\s*/,'').match(INLINE_START);
 if(!m)return null;
 const name=m[1]?.toLowerCase().replace(/\s/g,'');
 const source=name?(name==='99food'||name==='food99'?'food99':name) as TextOrderSource:null;
 const orderId=m[2]||m[3]||m[4]||m[5]||'';
 if(!orderId&&!source)return null;
 return {source,orderId,rest:line.trim().replace(/^[•*]+\s*/,'').slice(m[0].length)};
}
const FIELD_EDGE=/^[\s,;|·:\-–—]+|[\s,;|·:\-–—(]+$/g;
const PERSON=/^[\p{L}][\p{L}'’. -]{1,80}$/u;
/** Forma, situação, valor e troco do trecho financeiro; "pago" sozinho não define a forma. */
function readInlineTail(tail:string,order:ParsedIfoodOrder){
 if(/\bpix\b/i.test(tail))order.paymentMethod='pix';
 else if(/cart[aã]o|cr[eé]dito|d[eé]bito/i.test(tail))order.paymentMethod='cartao';
 else if(/\bdinheiro\b|\btroco\b/i.test(tail))order.paymentMethod='dinheiro';
 order.isPaid=/(?<![\p{L}])pag[oa](?![\p{L}])/iu.test(tail)&&!/n[aã]o\s+pag|a pagar/i.test(tail);
 const changeFor=tail.match(/troco\s*(?:para|pra|p\/|de)\s*(?:R\$\s*)?(\d+(?:[.,]\d{1,2})?)/i);
 const rest=changeFor?tail.replace(changeFor[0],' '):tail;
 const amounts=[...new Set([...rest.matchAll(/R\$\s*(\d+(?:\.\d{3})*(?:[.,]\d{1,2})?)/gi)].map(m=>brl(m[1])))];
 if(amounts.length>1)order.financialReview=true;
 else if(amounts.length===1&&amounts[0]>0)order.customerCharge=order.value=inlineMoney(amounts[0]);
 if(changeFor){
  const tender=brl(changeFor[1]);
  if(order.customerCharge&&tender<brl(order.customerCharge))order.cashChangeReview=true;
  else order.changeFor=inlineMoney(tender);
 }
}
export function parseInlineOrder(line:string):{source:TextOrderSource|null;parsed:ParsedIfoodOrder;full:boolean}|null{
 const start=inlineStart(line);
 if(!start)return null;
 const order=emptyOrder();order.orderId=start.orderId;order.sourceText=line;
 let body=start.rest;
 const ifoodId=body.match(/^[\s·|\-–]*(\d{8})(?![\d\p{L}])/u);
 if(ifoodId&&start.source!=='keeta'&&start.source!=='food99'){order.ifoodId=ifoodId[1];body=body.slice(ifoodId[0].length);}
 const street=body.match(INLINE_STREET);
 const hasStreet=Boolean(street&&street.index!==undefined);
 const before=hasStreet?body.slice(0,street!.index):body;
 const after=hasStreet?body.slice(street!.index):'';
 const scope=hasStreet?after:before;
 const tailAt=scope.search(INLINE_TAIL);
 // Sem pagamento, valor ou situação na linha, os demais dados podem vir nas linhas seguintes.
 if(tailAt<0)return {source:start.source,parsed:order,full:false};
 if(hasStreet)order.address=scope.slice(0,tailAt).replace(FIELD_EDGE,'').trim();
 const name=(hasStreet?before:scope.slice(0,tailAt)).replace(FIELD_EDGE,'').replace(/^cliente\s*:?\s*/i,'');
 if(PERSON.test(name))order.customerName=name;
 readInlineTail(scope.slice(tailAt),order);
 // Sem logradouro, só conta como pedido completo quando há cliente ou valor na própria linha.
 return {source:start.source,parsed:order,full:hasStreet||Boolean(order.customerName||order.customerCharge)};
}
/** Lote com um pedido por linha. Linha sem começo de pedido acompanha o anterior; nada é descartado. */
function inlineBatch(raw:string){
 const lines=raw.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
 if(!lines.length||!inlineStart(lines[0]))return null;
 const groups:string[][]=[];
 for(const line of lines){
  if(inlineStart(line)&&!explicitHeader(line))groups.push([line]);
  else if(groups.length)groups[groups.length-1].push(line);
  else return null;
 }
 const heads=groups.map(g=>parseInlineOrder(g[0]));
 if(!heads.some(h=>h?.full)||(groups.length===1&&lines.length>1))return null;
 return groups.map((group,i)=>{
  const head=heads[i]!;
  for(const extra of group.slice(1))head.parsed.observations.push(extra.replace(/^(?:obs(?:erva[cç][aã]o)?|nota)\s*[:\-]\s*/i,'').slice(0,300));
  head.parsed.sourceText=group.join('\n');
  return head;
 });
}
export function parseMarketplaceOrders(origin:OrderOrigin,text:string,context:IfoodParserContext={}):ParsedIfoodOrder[]{
 const input=normalizeSpokenMoney(text.trim());
 if(!input||input.length>16000)return [];
 const evidence=orderTextOrigin(input);
 if(collectOrderOriginEvidence(input).size>1||(evidence!=='texto'&&evidence!==origin))return [];
 const inline=inlineBatch(input);
 const paidDefault=(list:ParsedIfoodOrder[])=>origin==='ifood'?list.map(order=>applyIfoodPaidDefault(order,input)):list;
 if(inline)return inline.every(o=>(!o.source||o.source===origin)&&(origin==='ifood'||!o.parsed.ifoodId))?paidDefault(inline.map(o=>o.parsed)):[];
 if(origin==='keeta'||origin==='food99'){
   const compact=compactMarketplace(origin,input);
   if(compact)return compact;
 }
 if(origin==='keeta'){
   const orders=parseKeetaOrdersText(input);
   if(orders.length!==1)return orders;
   // Texto rotulado comum: endereço e troco explícitos não podem se perder na leitura da plataforma.
   const general=parseIfoodOrdersText(input,context);
   if(general.length!==1)return orders;
   return [{...orders[0],address:orders[0].address||general[0].address,changeFor:orders[0].changeFor||general[0].changeFor}];
 }
 if(origin==='ifood')return parseIfoodOrdersText(input,context).map(order=>applyIfoodPaidDefault(order,input));
 if(origin==='food99'){
   // Unlike iFood, this flow does not support a batch of commercial IDs.
   const ids=new Set(input.split(/\r?\n/).flatMap(line=>{
     const id=line.trim().match(/^(?:#)?(\d{4}|\d{6})$/)?.[1]||line.match(/\b(?:pedido|order)\s*[:#-]?\s*#?\s*(\d{4}|\d{6})\b/i)?.[1];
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

const ORDER_MARK=/^(?:(?:pedido|order)\s*(?:n[º°o.]?\s*)?[:#-]?\s*#?\d{3,6}|#[a-z0-9-]*\d[a-z0-9-]*|\d{3,6}|#?\d{3,6}[\s·|\-]+\d{8}|\d{8}[\s·|\-]+#?\d{3,6})$/i;
const STREET_LINE=/^(?:rua|r\.|avenida|av\.?|travessa|alameda|pra[çc]a|rodovia|estrada)\s/i;
const AMOUNT=/R\$\s*\d|^\d+[.,]\d{2}\b/i;
const NAME_LINE=/^[\p{L}][\p{L}'’.-]*(?: [\p{L}][\p{L}'’.-]*){1,5}$/u;
/**
 * Um bloco separado por linha em branco só vira outro pedido quando traz o próprio
 * número, ou nome, rua e valor próprios depois de um pedido que já tem valor.
 * O texto copiado de um único pedido (com blocos de itens e totais) permanece inteiro.
 */
function splitBlocks(raw:string):string[]{
 const blocks=raw.split(/(?:\r?\n[ \t]*){2,}/).map(b=>b.trim()).filter(Boolean);
 if(blocks.length<2)return [raw];
 const facts=(text:string)=>{
  const lines=text.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
  return {mark:lines.slice(0,3).some(l=>ORDER_MARK.test(l)),money:lines.some(l=>AMOUNT.test(l)),
   own:lines.some(l=>NAME_LINE.test(l)&&!STREET_LINE.test(l))&&lines.some(l=>STREET_LINE.test(l))&&lines.some(l=>AMOUNT.test(l)),
   header:lines.length>0&&explicitHeader(lines[0])};
 };
 const out=[blocks[0]];
 for(const block of blocks.slice(1)){
  const current=facts(out[out.length-1]),next=facts(block);
  if(next.header||(next.mark&&current.mark)||(next.own&&current.money)||(next.mark&&current.own))out.push(block);
  else out[out.length-1]+='\n\n'+block;
 }
 return out;
}
export type UniversalOrderDraft={source:TextOrderSource;raw:string;parsed:ParsedIfoodOrder};
function emptyOrder():ParsedIfoodOrder{return {orderId:'',ifoodId:'',confirmationCode:'',customerName:'',phone:'',address:'',mapsLink:'',isPaid:false,paymentMethod:null,value:'',customerCharge:'',subsidy:'',changeFor:'',drinks:[],observations:[],routeNumber:'',motoboyHint:''};}
/** Preserve every segment, including conflicting or unreadable text. No persistence here. */
export function parseUniversalOrders(raw:string,selected:'auto'|TextOrderSource='auto',context:IfoodParserContext={}):UniversalOrderDraft[]{
 if(!raw.trim()||raw.length>16000)return [];
 raw=normalizeSpokenMoney(raw);
 // Canal e número na mesma linha (“Keeta 1316”) viram cabeçalho + número, para nenhum pedido se fundir.
 raw=raw.replace(/^[ \t]*(ifood|99[ \t]*food|food[ \t]*99|keeta|whatsapp)[ \t]*(?:pedido[ \t]*)?[:#-]?[ \t]*#?(\d{3,6}(?:[ \t·|-]+\d{8})?)[ \t]*$/gim,'$1\n#$2');
 const inline=inlineBatch(raw.trim());
 if(inline)return inline.map(({source:detected,parsed})=>{
  if(selected!=='auto'&&detected&&detected!==selected)return {source:'texto' as const,raw:parsed.sourceText!,parsed:{...emptyOrder(),sourceText:parsed.sourceText}};
  const source=selected==='auto'?detected||(parsed.ifoodId?'ifood':'texto'):selected;
  return {source,raw:parsed.sourceText!,parsed:source==='ifood'?applyIfoodPaidDefault(parsed,parsed.sourceText!):parsed};
 });
 const segments:string[]=[];let lines:string[]=[];
 for(const line of raw.split(/\r?\n/)){
  if(explicitHeader(line)&&lines.join('\n').trim()){segments.push(lines.join('\n'));lines=[];}
  lines.push(line);
 }
 if(lines.join('\n').trim())segments.push(lines.join('\n'));
 // Cabeçalho de origem sozinho no fim identifica o pedido anterior; não é um pedido vazio.
 const whole=segments.reduce<string[]>((list,segment)=>{
  const onlyHeader=segment.split(/\r?\n/).every(l=>!l.trim()||explicitHeader(l));
  if(onlyHeader&&list.length&&!collectOrderOriginEvidence(list[list.length-1]).size)list[list.length-1]+='\n'+segment;
  else list.push(segment);
  return list;
 },[]);
 return whole.flatMap(splitBlocks).flatMap((segment):UniversalOrderDraft[]=>{
  const detected=orderTextOrigin(segment),source=selected==='auto'?detected:selected;
  // O cabeçalho informa a origem; nunca é nome de cliente.
  const body=segment.split(/\r?\n/).filter(l=>!explicitHeader(l)).join('\n');
  if(selected!=='auto'&&detected!=='texto'&&detected!==selected)return [{source:'texto' as const,raw:segment,parsed:emptyOrder()}];
  if(source==='ifood'||source==='keeta'||source==='food99'){
   const orders=parseMarketplaceOrders(source,segment,context);
   return orders.length?orders.map(parsed=>({source,raw:parsed.sourceText||segment,parsed})): [{source,raw:segment,parsed:emptyOrder()}];
  }
  // Compact unlabeled data: preserve neutral field evidence without assigning Keeta.
  const compact=parseKeetaOrdersText(body);
  const general=parseIfoodOrdersText(body,context);
  // A leitura compacta não pode vencer quando perde endereço ou troco que a leitura rotulada encontrou.
  const loses=(field:'address'|'changeFor')=>Boolean(general[0]?.[field])&&!compact[0]?.[field];
  const neutral=compact.length===1&&compact[0].orderId&&compact[0].customerName&&compact[0].customerCharge&&!loses('address')&&!loses('changeFor')?compact:general;
  // Número sozinho no começo do bloco é o número do pedido; a origem segue a confirmar.
  const lead=body.split(/\r?\n/).map(l=>l.trim()).filter(Boolean).slice(0,3).map(l=>l.match(/^#?(\d{3,6})$/)?.[1]).find(Boolean);
  if(neutral.length===1&&lead&&!neutral[0].orderId&&!neutral[0].ifoodId)neutral[0]={...neutral[0],orderId:lead};
  return (neutral.length?neutral:[emptyOrder()]).map(parsed=>({source,raw:neutral.length>1?parsed.sourceText||segment:segment,parsed:{...parsed,ifoodId:'',confirmationCode:''}}));
 });
}
