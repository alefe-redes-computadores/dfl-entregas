import { buildingKey } from '@/lib/operation/visit-group';
/** Ligeiro — sinais de relação e interpretação. Mesmo contrato de `contextual-signals`:
 * determinístico, em memória, sem leitura remota, escrita ou mensagem. Sem evidência suficiente, silêncio. */
import { neighborhoodForReport } from '@/lib/operation/neighborhood-intelligence';
import { locationEvidence } from '@/lib/location-evidence';
import type { Delivery, Route } from '@/types';
import type { ContextualSignal } from '@/lib/operation/contextual-signals';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { canonicalizeOperationalAddress } from '@/lib/operational-address';
import { normalizeCustomerAddress } from '@/lib/customer-identity';
import { isDeliveryFulfillment } from '@/lib/delivery-mode';
import { routeCashFlow } from '@/lib/route-cash-flow';
import { routeStartedAt } from '@/lib/operational-time';
import { saoPauloDateKey } from '@/lib/reports/time';

const money=(value:number)=>`R$ ${value.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const addressKey=(value?:string)=>normalizeCustomerAddress(canonicalizeOperationalAddress(value).address);

const brl=(value:number)=>value.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
/** Rota em montagem: há pedido pendente no mesmo endereço fora dela (dentro da rota a parada já é única). */
export function sameAddressSignals(input:{route:Route;routes:readonly Route[];deliveries:readonly Delivery[];dayKey:(delivery:Delivery)=>string|null}):{signals:ContextualSignal[];deliveryId:string|null}{
  const none={signals:[],deliveryId:null};
  const {route}=input;
  if(route.status!=='aberta'||routeStartedAt(route))return none;
  const pending=(d:Delivery)=>!d.completed&&!isCancelledSiteDelivery(d)&&!d.operational_dismissed_at&&!d.developer_test&&isDeliveryFulfillment(d)&&Boolean(addressKey(d.address_string));
  const mine=new Map<string,string|null>();
  for(const d of input.deliveries)if(d.route_id===route.id&&pending(d))mine.set(addressKey(d.address_string),input.dayKey(d));
  const open=new Set(input.routes.filter(r=>r.status==='aberta'&&!routeStartedAt(r)).map(r=>r.id));
  const others=input.deliveries.filter(d=>d.route_id!==route.id&&pending(d)&&(!d.route_id||open.has(d.route_id))&&
    mine.has(addressKey(d.address_string))&&mine.get(addressKey(d.address_string))===input.dayKey(d));
  if(!others.length){
    const buildings=new Set(input.deliveries.filter(d=>d.route_id===route.id&&pending(d)).map(d=>`${buildingKey(d.address_string)}|${input.dayKey(d)}`).filter(k=>!k.startsWith('|')));
    const near=input.deliveries.find(d=>d.route_id!==route.id&&pending(d)&&(!d.route_id||open.has(d.route_id))&&buildings.has(`${buildingKey(d.address_string)}|${input.dayKey(d)}`));
    if(!near)return none;
    return {deliveryId:near.id,signals:[{id:`ligeiro:route:building:${route.id}:${near.id}`,context:route.name||'Rota',title:'Mesmo prédio, outra unidade, fora desta rota',
      message:`${near.customer_name||'Outro pedido'} vai para o mesmo número, em outra unidade. Dá para levar na mesma visita; pedidos e pagamentos continuam separados.`,
      action:'Ver pedido',target:'mesmo-endereco',tone:'sky'}]};
  }
  const first=others[0];
  return {deliveryId:first.id,signals:[{id:`ligeiro:route:address:${route.id}:${first.id}`,context:route.name||'Rota',
    title:others.length===1?'Mesmo endereço fora desta rota':`${others.length} pedidos no mesmo endereço fora da rota`,
    message:`${first.customer_name||'Outro pedido'} ${first.route_id?'está em outra rota':'ainda está sem rota'} e vai para um endereço daqui. Confira se saem juntos.`,
    action:'Ver pedido',target:'mesmo-endereco',tone:'sky'}]};
}

/** Formulário: já existe pedido em aberto para o endereço digitado, na mesma data operacional. Só informa. */
export function openOrdersAtAddress(input:{address:string;dayKey:string;routes:readonly Route[];deliveries:readonly Delivery[];dayOf:(delivery:Delivery)=>string|null}):string|null{
  const key=addressKey(input.address);
  if(key.length<8||!/\d/.test(input.address))return null;
  const found=input.deliveries.filter(d=>!d.completed&&!isCancelledSiteDelivery(d)&&!d.operational_dismissed_at&&!d.developer_test&&isDeliveryFulfillment(d)&&addressKey(d.address_string)===key&&input.dayOf(d)===input.dayKey);
  if(!found.length)return null;
  const [first]=found,route=input.routes.find(r=>r.id===first.route_id);
  const who=`${first.customer_name||'sem nome'}, ${route?`na ${route.name||'rota'}`:'sem rota'}`;
  return found.length===1?`Já há um pedido em aberto neste endereço (${who}). Confira se não é o mesmo.`:`Já há ${found.length} pedidos em aberto neste endereço. Confira antes de salvar.`;
}

/** L01 — minutos que um pedido de entrega espera sem rota. A idade não apaga a pendência:
 * o que silencia é conclusão, baixa operacional, cancelamento, rota ou retorno à loja.
 * A espera conta do aceite (Site) ou do horário agendado já vencido; senão, do registro. */
export const UNROUTED_ATTENTION_MINUTES=20;
const awaitsRoute=(d:Delivery,nowMs:number)=>!(d.route_id||d.completed||d.operational_dismissed_at||d.developer_test||d.return_to_store||isCancelledSiteDelivery(d)||!isDeliveryFulfillment(d))&&!(d.scheduled_for&&Date.parse(d.scheduled_for)>nowMs);
/** V18 — o que já espera rota e, se houver, o bairro que concentra mais de um pedido. */
export function waitingForRoute(list:readonly Delivery[],neighborhoodOf:(d:Delivery)=>string|undefined,nowMs:number){
  const waiting=list.filter(d=>awaitsRoute(d,nowMs)),groups=new Map<string,number>();
  for(const d of waiting){const name=neighborhoodOf(d)?.trim();if(name)groups.set(name,(groups.get(name)||0)+1);}
  const [neighborhood,together]=[...groups].sort((a,b)=>b[1]-a[1])[0]||['',0];
  return {count:waiting.length,neighborhood:together>1?neighborhood:'',together:together>1?together:0};
}
export function unroutedMinutes(d:Delivery,nowMs:number):number|null{
  if(!awaitsRoute(d,nowMs))return null;
  const due=d.scheduled_for?Date.parse(d.scheduled_for):NaN;
  const registered=Date.parse((d.source_system==='dfl_site'&&d.site_order_accepted_at)||d.created_at||d.createdAt||'');
  const since=Number.isFinite(due)?Math.max(due,Number.isFinite(registered)?registered:due):registered;
  const minutes=Math.floor((nowMs-since)/60_000);
  return Number.isFinite(minutes)&&minutes>=UNROUTED_ATTENTION_MINUTES?minutes:null;
}
export const waitingLabel=(minutes:number)=>minutes<60?`há ${minutes} min`:minutes<24*60?`há ${Math.floor(minutes/60)} h ${minutes%60} min`:minutes<48*60?'há 1 dia':`há ${Math.floor(minutes/1440)} dias`;

const PIX_RANK=['Rota na rua','Rota em montagem','Ainda sem rota','Pedido concluído'];
const pixRank=(d:Delivery,route?:Route)=>d.completed?3:!route?2:routeStartedAt(route)?0:1;
/** L13 — motivo da prioridade de um pedido; não confirma nem altera pagamento. */
export const pixPriorityReason=(d:Delivery,route?:Route)=>PIX_RANK[pixRank(d,route)];

/** L13 — ordem de conferência do Pix pelo que trava a operação: na rua, em montagem, sem rota, concluído; depois o mais antigo. */
export function orderPixQueue(list:readonly Delivery[],routes:readonly Route[]):{list:Delivery[];reason:string}{
  const byId=new Map(routes.map(r=>[r.id,r]));
  const rank=(d:Delivery)=>pixRank(d,byId.get(d.route_id));
  const sorted=[...list].sort((a,b)=>rank(a)-rank(b)||String(a.created_at||'').localeCompare(String(b.created_at||'')));
  return {list:sorted,reason:sorted.length?PIX_RANK[rank(sorted[0])]:''};
}

/** Unidade informada (apto, bloco, casa…): destinos diferentes no mesmo prédio não se confundem. */
const unitKey=(d:Delivery)=>Array.from(`${d.address_string||''} ${d.observation||''}`.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  .matchAll(/\b(?:(apartamento|apto|ap|bloco|torre|casa|sala|lote|quadra|interfone)\.?\s*(\d+[a-z]?|[a-z])|(fundos|sobrado))\b/g),m=>m[3]||`${m[1].startsWith('ap')?'ap':m[1]}${m[2]}`).sort().join('|');
const destinationKey=(d:Delivery)=>{const street=addressKey(d.address_string);return street?`${street}#${unitKey(d)}`:'';};
const ATTEMPT_FACT:Record<string,string>={wrong_address:'endereço não localizado',no_response:'cliente não atendeu',customer_absent:'cliente ausente',later_requested:'entrega adiada a pedido',other:'tentativa frustrada'};
/** Heurística de leitura, não política comercial: por quanto tempo uma tentativa frustrada ainda
 * merece conferência. Sem unidade igual dos dois lados não há evidência, e o aviso fica calado. */
export const ATTEMPT_MEMORY_DAYS=90;

const inPreparation=(d:Delivery)=>!d.completed&&!d.operational_dismissed_at&&!d.developer_test&&!isCancelledSiteDelivery(d)&&Boolean(d.preparation_started_at)&&!d.preparation_ready_at;
const minutesSince=(value:string|null|undefined,nowMs:number)=>{const minutes=Math.floor((nowMs-Date.parse(value||''))/60_000);return Number.isFinite(minutes)&&minutes>=0?minutes:null;};

/** L07 — ordem de atenção ao preparo, só com início registrado e sem "pronto": primeiro o que já está
 * em rota esperando para sair, depois o que começou há mais tempo. Não estima tempo de preparo. */
export function preparationQueue(input:{deliveries:readonly Delivery[];routes:readonly Route[];nowMs:number}):{delivery:Delivery;route?:Route;minutes:number}[]{
  const waiting=new Map(input.routes.filter(r=>r.status==='aberta'&&!routeStartedAt(r)).map(r=>[r.id,r]));
  // Histórico não é preparo pendente: rota que já saiu ou fechou. A idade sozinha não tira ninguém.
  const gone=new Set(input.routes.filter(r=>r.status==='fechada'||routeStartedAt(r)).map(r=>r.id));
  return input.deliveries.flatMap(delivery=>{
    const minutes=inPreparation(delivery)&&!gone.has(delivery.route_id)?minutesSince(delivery.preparation_started_at,input.nowMs):null;
    return minutes===null?[]:[{delivery,route:waiting.get(delivery.route_id),minutes}];
  }).sort((a,b)=>Number(!a.route)-Number(!b.route)||b.minutes-a.minutes);
}

/** L06 — fatos para decidir entre sair agora ou esperar. Não recomenda nem prevê horário. */
export function departureWaitFacts(input:{routeId:string;orders:readonly Delivery[];deliveries:readonly Delivery[];nowMs:number}):{title:string;detail:string}|null{
  const open=input.orders.filter(d=>!d.completed&&!isCancelledSiteDelivery(d));
  if(!open.length)return null;
  const preparing=open.filter(inPreparation);
  const area=(d:Delivery)=>neighborhoodForReport(canonicalizeOperationalAddress(d.address_string).neighborhood)||undefined;
  const areas=new Map(open.flatMap(d=>{const name=area(d);return name?[[name.toLocaleLowerCase('pt-BR'),name] as const]:[];}));
  // Pendente de verdade: sem rota, não arquivado e já liberado, qualquer que seja a idade.
  const nearby=input.deliveries.filter(d=>!d.route_id&&!d.completed&&!d.operational_dismissed_at&&!d.developer_test&&!d.return_to_store&&!isCancelledSiteDelivery(d)&&isDeliveryFulfillment(d)
    &&!(d.scheduled_for&&Date.parse(d.scheduled_for)>input.nowMs)&&minutesSince((d.source_system==='dfl_site'&&d.site_order_accepted_at)||d.created_at||d.createdAt,input.nowMs)!==null&&areas.has(area(d)?.toLocaleLowerCase('pt-BR')||''));
  if(!preparing.length&&!nearby.length)return null;
  const waits=open.flatMap(d=>{const m=minutesSince((d.source_system==='dfl_site'&&d.site_order_accepted_at)||d.created_at||d.createdAt,input.nowMs);return m===null?[]:[m];});
  const oldest=waits.length?Math.max(...waits):0;
  const names=Array.from(new Set(nearby.map(d=>area(d)!))).join(' e ');
  const elsewhere=nearby.length?`${nearby.length===1?'Há 1 pedido':`Há ${nearby.length} pedidos`} sem rota em ${names}.`:'';
  const age=oldest>=UNROUTED_ATTENTION_MINUTES?`O mais antigo da rota espera ${waitingLabel(oldest)}.`:'';
  if(!preparing.length)return {title:elsewhere.slice(0,-1),detail:age||'Dá para incluir antes de sair.'};
  return {title:preparing.length===1?'1 pedido ainda em preparo':`${preparing.length} pedidos ainda em preparo`,
    detail:[`${preparing.map(d=>d.customer_name?.trim()||'Sem nome').slice(0,3).join(', ')} sem o pronto registrado.`,age,elsewhere].filter(Boolean).join(' ')};
}

/** L04 — risco da parada antes da saída. Um fato relevante basta; telefone ausente só soma a outro.
 * Tentativa antiga ou seguida de entrega concluída no mesmo destino não conta. Aviso sobre o destino, nunca sobre a pessoa. */
export function departureStopRisks(input:{orders:readonly Delivery[];history:readonly Delivery[];phoneOf?:(delivery:Delivery)=>string|undefined;mapOf?:(delivery:Delivery)=>string|undefined;nowMs?:number}):{id:string;name:string;reasons:string[]}[]{
  const now=input.nowMs??Date.now(),oldest=now-ATTEMPT_MEMORY_DAYS*86_400_000;
  const failed=new Map<string,{at:number;reason:string}>(),solved=new Map<string,number>();
  for(const d of input.history){
    const key=destinationKey(d);if(!key)continue;
    for(const attempt of d.delivery_attempts||[]){
      const at=Date.parse(attempt.at);
      if(at>=oldest&&at<=now&&at>(failed.get(key)?.at??0))failed.set(key,{at,reason:attempt.reason});
    }
    const done=d.completed?Date.parse(d.completed_at||d.updated_at||d.created_at||''):NaN;
    if(done<=now&&done>(solved.get(key)??0))solved.set(key,done);
  }
  return input.orders.flatMap(d=>{
    if(d.completed||isCancelledSiteDelivery(d)||!isDeliveryFulfillment(d))return [];
    const reasons:string[]=[],kind=locationEvidence(d.address_string||'',input.mapOf?.(d)||d.maps_link).kind,key=destinationKey(d),last=failed.get(key);
    if(last&&!((solved.get(key)??0)>last.at))reasons.push(`${ATTEMPT_FACT[last.reason]||ATTEMPT_FACT.other} neste destino em ${saoPauloDateKey(new Date(last.at)).slice(5).split('-').reverse().join('/')}`);
    if(kind==='approximate')reasons.push('sem número nem ponto no mapa');
    if(reasons.length&&!(input.phoneOf?.(d)||d.phone||'').replace(/\D/g,''))reasons.push('sem telefone');
    return reasons.length?[{id:d.id,name:d.customer_name?.trim()||'Pedido sem nome',reasons,serious:last?.reason==='wrong_address'?2:last?1:0}]:[];
  }).sort((a,b)=>b.serious-a.serious).map(({id,name,reasons})=>({id,name,reasons}));
}

/** L24 — o que o Site e o Entregas sabem de diferente agora, apenas por marcas já gravadas. */
export function siteDivergence(d:Delivery):string|null{
  if(d.source_system!=='dfl_site'||isCancelledSiteDelivery(d))return null;
  if(d.site_commercial_revision_fence)return 'O Site está revisando este pedido. A saída fica bloqueada até a revisão chegar ou ser cancelada no Site.';
  if(d.completed&&d.site_completion_sync_pending&&d.operational_completion_source!=='dfl_site')return 'Entrega concluída aqui; o Site ainda não confirmou o recebimento.';
  return null;
}

/** L20 — adiantamento muito acima do habitual do próprio motoboy. Só com três registros; informa, não bloqueia. */
export function advanceAboveHabit(history:readonly {motoboy_id?:string;kind?:string;amount:number}[],motoboyId:string,amount:number):string|null{
  const values=history.filter(item=>item.motoboy_id===motoboyId&&item.kind==='advance'&&item.amount>0).map(item=>item.amount).sort((a,b)=>a-b);
  if(values.length<3||!(amount>0))return null;
  const middle=Math.floor(values.length/2),median=values.length%2?values[middle]:(values[middle-1]+values[middle])/2;
  if(amount<median*2)return null;
  return `Acima do habitual: os ${values.length} adiantamentos anteriores ficam em torno de ${brl(median)}. Confira o valor.`;
}

/** Cliente: concentração no fim de semana, só com amostra e proporção suficientes. */
export function customerContextSignals(input:{customerId:string;orders:readonly Delivery[];averageTicket:number}):ContextualSignal[]{
  let dated=0,weekend=0;
  for(const d of input.orders){
    const time=Date.parse(d.created_at||d.createdAt||'');
    if(!Number.isFinite(time))continue;
    dated++;
    const day=new Date(saoPauloDateKey(new Date(time))+'T12:00:00Z').getUTCDay();
    if(day===0||day===6)weekend++;
  }
  if(dated<6||weekend/dated<0.6)return [];
  return [{id:`ligeiro:customer:weekend:${input.customerId}`,title:'Costuma pedir no fim de semana',message:`Pedidos concluídos no sábado ou no domingo: ${weekend} de ${dated}.`,
    detail:input.averageTicket>0?`Ticket médio ${money(input.averageTicket)}`:undefined,action:'Ver histórico',target:'historico',tone:'sky'}];
}

/** Relatórios: não repete a variação já exibida; diz qual origem a explica. */
export function reportContextSignals(input:{periodKey:string;current:readonly {origin?:string}[];previous:readonly {origin?:string}[];labels:Record<string,string>}):ContextualSignal[]{
  if(input.periodKey==='all'||input.previous.length<10||input.current.length<10)return [];
  const total=input.current.length-input.previous.length;
  if(Math.abs(total)<5)return [];
  const delta=new Map<string,number>();
  // Origem ausente não é iFood: fica como não registrada e nunca é apontada como causa.
  for(const d of input.current)delta.set(d.origin||'unknown',(delta.get(d.origin||'unknown')??0)+1);
  for(const d of input.previous)delta.set(d.origin||'unknown',(delta.get(d.origin||'unknown')??0)-1);
  const [origin,change]=[...delta].sort((a,b)=>Math.sign(total)*(b[1]-a[1]))[0];
  if(origin==='unknown'||Math.sign(change)!==Math.sign(total)||Math.abs(change)*2<Math.abs(total))return [];
  const label=input.labels[origin]||origin;
  return [{id:`ligeiro:report:driver:${input.periodKey}:${origin}`,title:`${label} puxou ${total>0?'o crescimento':'a queda'}`,
    message:`${Math.abs(change)} pedidos ${change>0?'a mais':'a menos'} em ${label}; no total, ${Math.abs(total)} ${total>0?'a mais':'a menos'}.`,
    action:'Ver por origem',target:'origem',tone:total>0?'emerald':'amber'}];
}

/** Explica a variação do valor dos pedidos por aritmética exata: quantidade × valor médio, sem prever nem recomendar. */
export function revenueExplanation(input:{periodKey:string;current:{count:number;revenue:number};previous:{count:number;revenue:number};money:(value:number)=>string}):string|null{
  const {current,previous,money}=input;
  if(input.periodKey==='all'||current.count<10||previous.count<10||previous.revenue<=0)return null;
  const change=current.revenue-previous.revenue;
  if(Math.abs(change)*20<previous.revenue)return null; // abaixo de 5% não há o que explicar
  const previousTicket=previous.revenue/previous.count;
  const byCount=Math.round((current.count-previous.count)*previousTicket*100)/100;
  const byTicket=Math.round((change-byCount)*100)/100;
  const signed=(value:number)=>`${value<0?'−':'+'}${money(Math.abs(value))}`;
  return `As vendas ${change>0?'subiram':'caíram'} ${money(Math.abs(change))}. Pela quantidade de pedidos: ${signed(byCount)}; pelo valor de cada pedido: ${signed(byTicket)}.`;
}

/** L08 — rotas ainda na loja com cargas muito diferentes. Só compara; quem move pedido é a pessoa. Pix não entra no dinheiro físico. */
export function routeBalanceFact(routes:readonly Route[],deliveries:readonly Delivery[]):string|null{
  const loads=routes.filter(r=>r.status==='aberta'&&!routeStartedAt(r)).map(route=>{
    const orders=deliveries.filter(d=>d.route_id===route.id&&!d.completed&&!isCancelledSiteDelivery(d));
    const stops=new Set(orders.map(d=>destinationKey(d)||d.id)).size;
    return {name:route.name||'Rota',stops,cash:routeCashFlow(orders,route.change_money,'initial_fund_only').customerCharges};
  }).filter(load=>load.stops>0).sort((a,b)=>b.stops-a.stops||b.cash-a.cash);
  const most=loads[0],least=loads[loads.length-1];
  if(loads.length<2||most.stops-least.stops<3)return null;
  const describe=(load:typeof most)=>`${load.name}: ${load.stops} ${load.stops===1?'parada':'paradas'}, ${money(load.cash)} em dinheiro`;
  return `Saídas desiguais — ${describe(most)}; ${describe(least)}. Vale redistribuir antes de sair?`;
}

/** Orçamento da compra: o que os preços recebidos já respondem e o que falta cotar. */
export function purchaseBudgetFact({ total, priced, stale }: { total: number; priced: number; stale: number }): { diagnosis: string; advice: string } | null {
  if (total <= 0) return null;
  const missing = Math.max(0, total - priced);
  const items = (count: number) => (count === 1 ? '1 item' : `${count} itens`);
  const diagnosis = priced === 0
    ? `Ainda não há preço de referência para ${total === 1 ? 'o item escolhido' : `os ${total} itens escolhidos`}.`
    : missing ? `Há preço de referência para ${priced} de ${total} itens.` : `${total === 1 ? 'O item escolhido tem' : `Os ${total} itens têm`} preço de referência.`;
  const advice = missing
    ? `Cote ${items(missing)} antes de fechar o orçamento.`
    : stale ? `Confirme ${items(stale)} com preço de mais de 45 dias.` : 'Confirme o preço na compra; referência anterior não garante oferta.';
  return { diagnosis, advice };
}

/** Sincronização e confirmações em linguagem de operação, sem afirmar o que não foi verificado. */
export function syncDiagnosisFact({ unverified, pending, failed, lastSuccessAt }: { unverified: number; pending: number; failed: boolean; lastSuccessAt: string | null }): { title: string; detail: string; action: 'confirm' | 'sync' | 'health' } {
  const open = unverified + pending;
  if (open) return {
    title: open === 1 ? '1 operação ainda sem confirmação' : `${open} operações ainda sem confirmação`,
    detail: 'Confira se o lançamento aparece no histórico antes de repetir, para não duplicar.',
    action: 'confirm',
  };
  if (failed) return { title: 'A última atualização falhou', detail: 'Os dados deste aparelho podem estar atrasados. Verifique a conexão e atualize.', action: 'sync' };
  if (!lastSuccessAt) return { title: 'Ainda não há atualização registrada', detail: 'Atualize para saber se os dados deste aparelho estão em dia.', action: 'sync' };
  return { title: 'Nada pendente neste aparelho', detail: 'Isso não comprova mensagens, cópia de segurança ou os outros aparelhos.', action: 'health' };
}
