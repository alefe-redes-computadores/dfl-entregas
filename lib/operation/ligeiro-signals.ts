/** Ligeiro — sinais de relação e interpretação. Mesmo contrato de `contextual-signals`:
 * determinístico, em memória, sem leitura remota, escrita ou mensagem. Sem evidência suficiente, silêncio. */
import { locationEvidence } from '@/lib/location-evidence';
import type { Delivery, Route } from '@/types';
import type { ContextualSignal } from '@/lib/operation/contextual-signals';
import { isCancelledSiteDelivery } from '@/lib/integration/site-order';
import { canonicalizeOperationalAddress } from '@/lib/operational-address';
import { normalizeCustomerAddress } from '@/lib/customer-identity';
import { isDeliveryFulfillment } from '@/lib/delivery-mode';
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
  if(!others.length)return none;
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

/** L01 — minutos desde o registro de um pedido de entrega ainda sem rota. Só a partir do limiar;
 * agendado, do Site (pertence à Caixa), retorno à loja e registros de dias anteriores ficam em silêncio. */
export const UNROUTED_ATTENTION_MINUTES=20;
export function unroutedMinutes(d:Delivery,nowMs:number):number|null{
  if(d.route_id||d.completed||d.operational_dismissed_at||d.developer_test||d.source_system==='dfl_site'||d.scheduled_for||d.return_to_store||isCancelledSiteDelivery(d)||!isDeliveryFulfillment(d))return null;
  const minutes=Math.floor((nowMs-Date.parse(d.created_at||d.createdAt||''))/60_000);
  return Number.isFinite(minutes)&&minutes>=UNROUTED_ATTENTION_MINUTES&&minutes<12*60?minutes:null;
}
export const waitingLabel=(minutes:number)=>minutes<60?`há ${minutes} min`:`há ${Math.floor(minutes/60)} h ${minutes%60} min`;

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

/** L04 — risco da parada antes da saída: só com dois ou mais fatos registrados. Aviso sobre o destino, nunca sobre a pessoa. */
export function departureStopRisks(input:{orders:readonly Delivery[];history:readonly Delivery[];phoneOf?:(delivery:Delivery)=>string|undefined}):{id:string;name:string;reasons:string[]}[]{
  const failed=new Set<string>();
  for(const d of input.history)if(d.delivery_attempts?.length){const key=addressKey(d.address_string);if(key)failed.add(key);}
  return input.orders.flatMap(d=>{
    if(d.completed||isCancelledSiteDelivery(d)||!isDeliveryFulfillment(d))return [];
    const reasons:string[]=[],kind=locationEvidence(d.address_string||'',d.maps_link).kind,key=addressKey(d.address_string);
    if(key&&failed.has(key))reasons.push('tentativa frustrada neste endereço');
    if(kind==='approximate'||kind==='missing')reasons.push('sem número nem ponto no mapa');
    if(!(input.phoneOf?.(d)||d.phone||'').replace(/\D/g,''))reasons.push('sem telefone');
    return reasons.length>=2?[{id:d.id,name:d.customer_name?.trim()||'Pedido sem nome',reasons}]:[];
  });
}

/** L24 — o que o Site e o Entregas sabem de diferente agora, apenas por marcas já gravadas. */
export function siteDivergence(d:Delivery):string|null{
  if(d.source_system!=='dfl_site'||isCancelledSiteDelivery(d))return null;
  if(d.site_commercial_revision_fence)return 'O Site está revisando este pedido. A saída fica bloqueada até a revisão chegar ou ser cancelada no Site.';
  if(d.completed&&d.site_completion_sync_pending)return 'Entrega concluída aqui; o Site ainda não confirmou o recebimento.';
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
    message:`${change>0?'+':'−'}${Math.abs(change)} pedidos (total ${total>0?'+':'−'}${Math.abs(total)}).`,
    action:'Ver por origem',target:'origem',tone:total>0?'emerald':'amber'}];
}
