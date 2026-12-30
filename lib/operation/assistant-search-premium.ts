/**
 * DFL Entregas R245 (R238 plano) — Busca 360 local, contextual e sem I/O.
 * Não altera entidade, não consulta Firebase e não produz status/ETA.
 */
import { deliveryCommercialNumber } from '@/lib/delivery-presentation';
import { neighborhoodForReport } from '@/lib/operation/neighborhood-intelligence';
import type { Customer, Delivery, Motoboy, Route, StockProduct } from '@/types';
import { normalizeOperationSearch } from '@/lib/operation/searchR99';

export type Search360Kind = 'delivery' | 'customer' | 'route' | 'stock' | 'motoboy';
export const ASSISTANT_SEARCH_LIMIT=40;
export type Search360Result = Readonly<{
  id: string; kind: Search360Kind; title: string; detail: string; href: string; score: number;
}>;
export type Search360TimeIntent = Readonly<{ hour: number; minute: number; around: boolean }>;
export type Search360Snapshot = Readonly<{
  deliveries: readonly Delivery[];
  customers: readonly Customer[];
  routes: readonly Route[];
  products: readonly StockProduct[];
  motoboys?: readonly Motoboy[];
}>;

const TIME_ZONE = 'America/Sao_Paulo';
const text = (value: unknown) => typeof value === 'string' ? value : '';
// Índice fraco por snapshot imutável: evita reconstruir o mapa de clientes
// a cada caractere, sem manter snapshots antigos vivos após substituição.
const customerNameIndexes = new WeakMap<readonly Customer[], Map<string, string>>();
function customerNameIndex(customers: readonly Customer[]): Map<string, string> {
  const existing = customerNameIndexes.get(customers);
  if (existing) return existing;
  const index = new Map(customers.map(customer => [customer.id, customer.name]));
  customerNameIndexes.set(customers, index);
  return index;
}
const safeId = (value: unknown) => encodeURIComponent(text(value).slice(0, 1300));
const ascii = (value: unknown) => text(value).normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
const HOUR_EXPRESSION = /\b(?:(?:por volta d[ae]s?|perto d[ae]s?|as|das|pelas?)\s+)([01]?\d|2[0-3])(?::([0-5]\d))?\s*(?:h(?:oras?)?)?(?=\b|$)/i;
// Reutilizar formatadores: construí-los para cada pedido e tecla é caro no Android.
const ORDER_CLOCK_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit', hour12: false,
});
const ORDER_DATE_FORMATTER = new Intl.DateTimeFormat('pt-BR', {
  timeZone: TIME_ZONE, day: '2-digit', month: '2-digit',
});
const ORDER_TIME_EXPRESSION = /\b(?:pedidos?|entregas?)\s+([01]?\d|2[0-3]):([0-5]\d)\b/i;

/** Apenas expressões de horário explícitas: não confundir código de pedido com hora. */
export function parseAssistantTimeIntent(raw: string): Search360TimeIntent | null {
  const input = ascii(raw).slice(0, 110);
  const match = HOUR_EXPRESSION.exec(input) ?? ORDER_TIME_EXPRESSION.exec(input) ?? /^(?:\s*)([01]?\d|2[0-3]):([0-5]\d)(?:\s*)$/.exec(input);
  if (!match) return null;
  const hour = Number(match[1]), minute = match[2] ? Number(match[2]) : 0;
  if (!Number.isInteger(hour) || hour > 23 || !Number.isInteger(minute) || minute > 59) return null;
  return { hour, minute, around: /\b(?:por volta|perto)\b/.test(input) };
}

export function assistantSearchCategory(raw: string): Search360Kind | null {
  const q = normalizeOperationSearch(raw);
  if (/\b(pedidos?|entregas?)\b/.test(q)) return 'delivery';
  if (/\b(rotas?)\b/.test(q)) return 'route';
  if (/\b(motoboys?|entregadores?)\b/.test(q)) return 'motoboy';
  if (/^esto(?:q(?:u(?:es?)?)?)?$/.test(q) || /\b(estoques?|produtos?|itens?)\b/.test(q)) return 'stock';
  if (/\b(clientes?)\b/.test(q)) return 'customer';
  return null;
}

/** Remove apenas a instrução; o texto útil fica para o ranking. */
export function assistantSearchTerms(raw: string): string {
  let value = ascii(raw).slice(0, 110);
  const temporal = HOUR_EXPRESSION.exec(value) ?? ORDER_TIME_EXPRESSION.exec(value);
  if (temporal) value = value.replace(temporal[0], ' ');
  else if (/^\s*\d{1,2}:\d{2}\s*$/.test(value)) value = '';
  return normalizeOperationSearch(value)
    .replace(/\b(?:quero|preciso|pode|buscar|procurar|encontrar|localizar|mostrar|abrir|ver|listar|pesquisar|filtrar|um|uma|os|as|o|a|de|do|da|dos|das|por|no|na|nas|nos|com|pelo|pela|pelos|pelas|pedido|pedidos|entrega|entregas|cliente|clientes|motoboy|motoboys|entregador|entregadores|rota|rotas|estoque|produto|produtos|item|itens|codigo|numero)\b/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

/** Horário é calculado na hora da consulta, sem inferir data de campos ausentes. */
export function localOrderClock(value: unknown): Readonly<{ minuteOfDay: number; label: string }> | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(value) || !/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)) return null;
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return null;
  const parts = ORDER_CLOCK_FORMATTER.formatToParts(timestamp);
  const hour = Number(parts.find(part => part.type === 'hour')?.value);
  const minute = Number(parts.find(part => part.type === 'minute')?.value);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23 || !Number.isInteger(minute) || minute < 0 || minute > 59) return null;
  const date = ORDER_DATE_FORMATTER.format(timestamp);
  return { minuteOfDay: hour * 60 + minute, label: `${date} · ${String(hour).padStart(2,'0')}:${String(minute).padStart(2,'0')}` };
}

function matchesClock(value: number, wanted: Search360TimeIntent): boolean {
  const target = wanted.hour * 60 + wanted.minute;
  const diff = Math.abs(value - target);
  return wanted.around ? Math.min(diff, 1440 - diff) <= 15 : diff === 0;
}

const PLATFORM_TERMS:Readonly<Record<string,string>>={ifood:'ifood','99food':'food99','99 food':'food99',food99:'food99',keeta:'keeta'};

type PreparedField={normalized:string;digits?:string;words?:string[]};
type FieldCache=Map<string,PreparedField>;
// Cache only derived strings, scoped to the live collection reference. No
// persistence, network, result cache or cross-account singleton of records.
const preparedCollections=new WeakMap<readonly unknown[],FieldCache>();
const clockCollections=new WeakMap<readonly Delivery[],Map<string,ReturnType<typeof localOrderClock>>>();
const MAX_PREPARED_FIELDS=30000,MAX_CLOCKS=12000;
function collectionFields(rows:readonly unknown[]):FieldCache{
 let cache=preparedCollections.get(rows);if(!cache){cache=new Map();preparedCollections.set(rows,cache);}return cache;
}
function prepare(value:unknown,cache:FieldCache):PreparedField{
 const raw=String(value??'');const existing=cache.get(raw);if(existing)return existing;
 const result={normalized:normalizeOperationSearch(raw)};
 if(cache.size<MAX_PREPARED_FIELDS)cache.set(raw,result);
 return result;
}
function cachedOrderClock(value:unknown,cache:Map<string,ReturnType<typeof localOrderClock>>){
 if(typeof value!=='string')return null;
 if(cache.has(value))return cache.get(value)!;
 const result=localOrderClock(value);if(cache.size<MAX_CLOCKS)cache.set(value,result);return result;
}
/** Preserve R99 ranking and numeric matching; prepare the query once. */
function fieldMatcher(terms:string){
 const requested=terms.split(' ').filter(Boolean),digits=terms.replace(/\D/g,''),numeric=digits.length>=3&&/^[\d\s()+.\-]+$/.test(terms);
 return {
  score(value:unknown,cache:FieldCache,id=false){
   if(!terms||!text(value))return -1;
   const prepared=prepare(value,cache),norm=prepared.normalized;
   if(norm===terms)return id?1800:1050;
   if(norm.startsWith(terms))return id?1450:790;
   if(norm.includes(terms))return id?1100:530;
   const matches=numeric?(prepared.digits??=(text(value).replace(/\D/g,''))).includes(digits):requested.every(term=>norm.includes(term));
   if(matches)return 290;
   // "cocacola" acha "Coca-Cola": mesma grafia sem os espaços, só em termos longos.
   return !numeric&&terms.length>=5&&norm.replace(/ /g,'').includes(terms.replace(/ /g,''))?280:-1;
  },
  // Telefone digitado com traço, espaço ou DDD: compara só os algarismos, a partir de sete.
  phone(value:unknown){
   return numeric&&digits.length>=7&&text(value).replace(/\D/g,'').includes(digits)?1000:-1;
  },
  // Address words/prefixes only; never match incidental substrings.
  address(value:unknown,cache:FieldCache){
   if(!requested.length)return -1;
   const prepared=prepare(value,cache),words=prepared.words??=prepared.normalized.split(' ').filter(Boolean);
   return requested.every(term=>words.some(word=>word.startsWith(term)))?450:-1;
  },
 };
}

export function searchAssistantSnapshotPremium(
  raw: string, snapshot: Search360Snapshot, limit = 12, kindFilter?: Search360Kind,
): Search360Result[] {
  const cap = Number.isFinite(limit) ? Math.max(0, Math.min(ASSISTANT_SEARCH_LIMIT, Math.trunc(limit))) : 0;
  if (!cap) return [];
  const time = parseAssistantTimeIntent(raw);
  const terms = assistantSearchTerms(raw);
  if (!terms && !time) return [];
  const scope = assistantSearchCategory(raw);
  // A seção Estoque é um destino, não um nome de cliente ou trecho de rua.
  if (scope === 'stock' && /^esto(?:q(?:u(?:es?)?)?)?$/.test(normalizeOperationSearch(raw))) return [];
  if (time && scope && scope !== 'delivery') return [];
  const results: Search360Result[] = [];
  // Detail formatting cannot affect rank. Materialize only the visible cap.
  const deliveryDetails = new Map<Search360Result, () => string>();
  // Apenas os candidatos encontrados são datados: nenhuma varredura extra no histórico.
  const deliveryRecency = new Map<string, number>();
  // Apply the explicit UI scope before ranking and truncation. Preserve the
  // semantic scope inferred from the query; linked records stay a separate projection.
  const allowed = (kind: Search360Kind) => (!scope || scope === kind) && (!kindFilter || kindFilter === kind);
  const add = (item: Search360Result) => results.push(item);
  const matcher=fieldMatcher(terms);
  const platform=PLATFORM_TERMS[terms];
  const deliveryFields=collectionFields(snapshot.deliveries),customerFields=collectionFields(snapshot.customers),routeFields=collectionFields(snapshot.routes),productFields=collectionFields(snapshot.products);
  const driverFields=snapshot.motoboys?collectionFields(snapshot.motoboys):new Map<string,PreparedField>();
  let clocks=clockCollections.get(snapshot.deliveries);
  if(!clocks){clocks=new Map();clockCollections.set(snapshot.deliveries,clocks);}
  const best = (cache:FieldCache,fields: readonly (string | undefined | null)[], idFields: readonly (string | undefined | null)[] = []) => {
    if (!terms) return 1;
    let score=-1;
    for(const value of fields)score=Math.max(score,matcher.score(value,cache));
    for(const value of idFields)score=Math.max(score,matcher.score(value,cache,true));
    return score;
  };

  if (allowed('delivery')) {
    const customerById = customerNameIndex(snapshot.customers);
    for (const delivery of snapshot.deliveries) {
      // Busca por nome/código não precisa formatar horário de todos os pedidos.
      // Na busca temporal, calcular só quando o filtro realmente exige.
      const timeValue = time ? cachedOrderClock(delivery.created_at ?? delivery.createdAt,clocks) : null;
      if (time && (!timeValue || !matchesClock(timeValue.minuteOfDay, time))) continue;
      const identityScore = best(deliveryFields,[
        delivery.customer_name, customerById.get(delivery.customer_id),
      ], [delivery.id, delivery.order_id, delivery.ifood_id, delivery.external_order_id, deliveryCommercialNumber(delivery)]);
      const addressScore = matcher.address(delivery.address_string,deliveryFields);
      // Nome da plataforma lista os pedidos dela, abaixo de qualquer nome ou código que combine.
      const originScore = platform && delivery.origin === platform ? 300 : -1;
      const score = Math.max(identityScore, addressScore, matcher.phone(delivery.phone), originScore);
      if (score < 0) continue;
      const code = deliveryCommercialNumber(delivery) || delivery.order_id || delivery.ifood_id || delivery.external_order_id || delivery.id.slice(0,8);
      // Horário do card é solicitado apenas para resultados candidatos,
      // jamais para milhares de pedidos que não correspondem ao nome digitado.
      const customer = delivery.customer_name || customerById.get(delivery.customer_id) || 'Cliente não identificado';
      const foundId = `delivery:${delivery.id}`;
      const rawAt = delivery.created_at ?? delivery.createdAt;
      const when = typeof rawAt === 'string' ? Date.parse(rawAt) : NaN;
      deliveryRecency.set(foundId, Number.isFinite(when) ? when : 0);
      const item: Search360Result = {id:foundId,kind:'delivery',title:customer,detail:'',href:`/entregas/details?id=${safeId(delivery.id)}`,score:score + (time ? 100 : 0)};
      deliveryDetails.set(item, () => {
        const displayClock = timeValue ?? cachedOrderClock(delivery.created_at ?? delivery.createdAt,clocks);
        return [ `Pedido ${code}`, displayClock?.label, addressScore > identityScore ? `Endereço: ${delivery.address_string}` : delivery.address_string ].filter(Boolean).join(' · ').slice(0,170);
      });
      add(item);
    }
  }
  if (!time && allowed('customer')) for (const customer of snapshot.customers) {
    const identityScore = Math.max(best(customerFields,[customer.name, customer.phone], [customer.id]), matcher.phone(customer.phone));
    const addressScore = Math.max(matcher.address(customer.address,customerFields), matcher.address(customer.neighborhood,customerFields), matcher.address(neighborhoodForReport(customer.neighborhood)??undefined,customerFields));
    const score = Math.max(identityScore, addressScore);
    if (score < 0) continue;
    add({id:`customer:${customer.id}`,kind:'customer',title:customer.name,detail:addressScore > identityScore ? `Endereço: ${customer.address || customer.neighborhood || ''}`.slice(0,170) : 'Ficha do cliente · cadastro local',href:`/clientes/details?id=${safeId(customer.id)}`,score});
  }
  if (!time && allowed('route')) for (const route of snapshot.routes) {
    const score = best(routeFields,[route.name, route.motoboy_name], [route.id]);
    if (score < 0) continue;
    add({id:`route:${route.id}`,kind:'route',title:route.name,detail:`Rota · ${route.motoboy_name || 'Responsável não definido'}`,href:`/rotas/details?id=${safeId(route.id)}`,score});
  }
  if (!time && allowed('stock')) for (const product of snapshot.products) {
    if (!product.active) continue;
    const score = best(productFields,[product.name,product.category,product.barcode], [product.id,product.barcode]);
    if (score < 0) continue;
    add({id:`stock:${product.id}`,kind:'stock',title:product.name,detail:'Produto do estoque',href:`/estoque/detalhes?id=${safeId(product.id)}&from=estoque`,score});
  }
  if (!time && allowed('motoboy')) for (const motoboy of snapshot.motoboys ?? []) {
    const score = best(driverFields,[motoboy.name], [motoboy.id]);
    if (score < 0) continue;
    add({id:`motoboy:${motoboy.id}`,kind:'motoboy',title:motoboy.name,detail:motoboy.active?'Motoboy cadastrado':'Motoboy inativo',href:`/motoboys/details?id=${safeId(motoboy.id)}`,score});
  }
  const safeText = (value: unknown) => (typeof value === 'string' ? value : value == null ? '' : String(value));
  const safeCompare = (a: unknown, b: unknown, locale?: string) => safeText(a).localeCompare(safeText(b), locale);
  return results.sort((a,b) => {
    const relevance = b.score - a.score;
    if (relevance) return relevance;
    // Mesmo nome, mesma relevância: mostrar pedidos recentes antes dos antigos.
    // Busca por ID/código mantém relevância prioritária e não se mistura a nomes.
    if (a.kind === 'delivery' && b.kind === 'delivery') {
      const newestFirst = (deliveryRecency.get(b.id) ?? 0) - (deliveryRecency.get(a.id) ?? 0);
      if (newestFirst) return newestFirst;
    }
    return safeCompare(a.kind, b.kind) || safeCompare(a.title, b.title, 'pt-BR') || safeCompare(a.id, b.id);
  }).slice(0,cap).map((item, _, visible) => {
    const detail = deliveryDetails.get(item);
    if (!detail) return item;
    // Cadastro e pedido do mesmo cliente não podem parecer dois clientes: o pedido se apresenta como pedido.
    const name = normalizeOperationSearch(item.title);
    const registered = visible.some(other => other.kind === 'customer' && normalizeOperationSearch(other.title) === name);
    const text = detail();
    if (!registered) return {...item, detail:text};
    const [order, ...rest] = text.split(' · ');
    return {...item, title:`${order} · ${item.title}`, detail:rest.join(' · ')};
  });
}

/** Related entities are an additional projection, never ranking candidates.
 * Only one exact delivery identity may seed the graph; a unique canonical
 * commercial reference identifies the delivery, but joins use internal IDs. */
export function relatedAssistantRecords(raw:string,matches:readonly Search360Result[],snapshot:Search360Snapshot):Search360Result[]{
 const terms=assistantSearchTerms(raw);
 if(!terms||parseAssistantTimeIntent(raw))return [];
 const exact=matches.filter(item=>item.kind==='delivery'&&item.score>=1800);
 if(exact.length!==1)return [];
 const delivery=snapshot.deliveries.find(d=>'delivery:'+d.id===exact[0].id);
 if(!delivery)return [];
 const identity=[delivery.id,delivery.order_id,delivery.ifood_id,delivery.external_order_id,deliveryCommercialNumber(delivery)];
 if(!identity.some(value=>typeof value==='string'&&normalizeOperationSearch(value)===terms))return [];
 // Independently check ambiguity in the full authorized collection even if
 // ranking was bounded by its presentation limit.
 if(snapshot.deliveries.some(other=>other.id!==delivery.id&&[other.id,other.order_id,other.ifood_id,other.external_order_id,deliveryCommercialNumber(other)].some(value=>typeof value==='string'&&normalizeOperationSearch(value)===terms)))return [];
 const result:Search360Result[]=[];
 const customer=delivery.customer_id?snapshot.customers.find(c=>c.id===delivery.customer_id):undefined;
 const route=delivery.route_id?snapshot.routes.find(r=>r.id===delivery.route_id):undefined;
 const driver=route?.motoboy_id?snapshot.motoboys?.find(m=>m.id===route.motoboy_id):undefined;
 if(customer)result.push({id:'customer:'+customer.id,kind:'customer',title:customer.name,detail:'Cliente vinculado ao registro',href:'/clientes/details?id='+safeId(customer.id),score:0});
 if(route)result.push({id:'route:'+route.id,kind:'route',title:route.name,detail:'Rota vinculada à entrega',href:'/rotas/details?id='+safeId(route.id),score:0});
 if(driver)result.push({id:'motoboy:'+driver.id,kind:'motoboy',title:driver.name,detail:'Motoboy vinculado à rota',href:'/motoboys/details?id='+safeId(driver.id),score:0});
 return result.filter(item=>!matches.some(match=>match.id===item.id));
}

const EXAMPLE_GROUPS = [
  ['Pedidos às 15:00','Pedidos por volta das 19:00','Entregas pendentes','Caixa de entrada'],
  ['Rotas em montagem','Rota Azul','Rotas na rua','Motoboy Bruno'],
  ['Produtos abaixo do mínimo','Bacon no estoque','Produtos zerados','Estoque de ovos'],
  ['Compras','Pedido 845211','Cliente João','Pagamentos pendentes'],
] as const;
/** Variedade somente da sessão; nunca persiste texto livre ou dados de clientes. */
export function assistantSessionExamples(seed: number): string[] {
  const offset = Number.isFinite(seed) ? Math.abs(Math.trunc(seed)) : 0;
  return EXAMPLE_GROUPS.map((group,index)=>group[(offset + index*3) % group.length]);
}

/** Enter só navega quando não existe empate entre registros igualmente relevantes. */
export function resolveAssistantEnter(
  raw: string, matches: readonly Search360Result[], destinationHref?: string,
): Readonly<{ state: 'match' | 'destination' | 'choose' | 'none'; href?: string }> {
  const top = matches[0];
  const time = parseAssistantTimeIntent(raw);
  // Nome livre, sem categoria expressa: não escolher um pedido antigo no lugar
  // da ficha do cliente nem entrar no cadastro sem opção de ver pedidos.
  const explicitKind = assistantSearchCategory(raw);
  if (!time && !explicitKind && matches.some(item=>item.kind==='customer') &&
      matches.some(item=>item.kind==='delivery')) return {state:'choose'};
  const specific = Boolean(assistantSearchTerms(raw));
  if (top && (time || (specific && top.score >= 520))) {
    if (matches.some((next,index) => index > 0 && next.score === top.score))
      return {state:'choose'};
    return {state:'match',href:top.href};
  }
  if (destinationHref?.startsWith('/') && !destinationHref.startsWith('//') && !time)
    return {state:'destination',href:destinationHref};
  if (top) {
    if (matches.some((next,index)=> index>0 && next.score === top.score))
      return {state:'choose'};
    return {state:'match',href:top.href};
  }
  return {state:'none'};
}

/** Display quota preserves relevance order instead of promoting every customer
 * above exact order matches. Ranking and navigation authority remain unchanged. */
export function visibleAssistantResults(matches:readonly Search360Result[],filter:Search360Kind|'all'):Search360Result[]{
 if(filter!=='all')return matches.filter(item=>item.kind===filter).slice(0,filter==='delivery'?10:12);
 let customers=0,deliveries=0,other=0;
 return matches.filter(item=>item.kind==='customer'?customers++<3:item.kind==='delivery'?deliveries++<10:other++<5);
}
