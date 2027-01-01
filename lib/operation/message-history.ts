import type {R75AuditRecord,R75AuditView} from '@/lib/integration/messagingAuditPolicyR75';
export type MessageState='requested'|'queued'|'accepted'|'delivered'|'read'|'suppressed'|'failed'|'uncertain';
export const MESSAGE_LABELS:Record<MessageState,string>={requested:'Solicitada',queued:'Enfileirada',accepted:'Aceita pelo provedor',delivered:'Entregue',read:'Lida',suppressed:'Suprimida',failed:'Falha confirmada',uncertain:'Resultado incerto'};
const EVENT_NAMES:Record<string,string>={'order.created':'Aviso de recebimento','order.production':'Em preparação','order.ready':'Pronto para retirada','order.payment_confirmed':'Pagamento confirmado','order.cancelled':'Cancelamento','delivery.started':'Saiu para entrega','delivery.next_stop':'Próxima parada','delivery.position_changed':'Alteração na rota','delivery.completed':'Entrega concluída','delivery.failed':'Ocorrência na entrega'};
export type HistoryMessage={key:string;eventType:string;title:string;state:MessageState;queuedAt:string|null;acceptedAt:string|null;failureCode:string|null;conflict:boolean;sourceState:string};
export function messageState(row:R75AuditRecord):MessageState{
 // R34 v1 exposes a provider-ID-backed acceptance flag, not delivery/read receipts.
 if(row.state==='sent'&&row.providerAccepted===true)return 'accepted';
 if(row.providerAccepted||row.state==='sent'||row.state==='processing'||row.state==='unknown'||row.state==='failed'||row.state==='dead_letter')return 'uncertain';
 if(row.state==='suppressed')return 'suppressed';
 if(row.state==='pending')return 'queued';
 return 'uncertain';
}
export function projectMessageHistory(audit:R75AuditView):HistoryMessage[]{
 if(audit.status!=='ok')return [];
 const byId=new Map<string,HistoryMessage>();
 for(const r of audit.records){
  const state=messageState(r),next:HistoryMessage={key:r.fingerprint,eventType:r.eventType,title:EVENT_NAMES[r.eventType]||'Aviso não classificado',state,queuedAt:r.createdAt,acceptedAt:state==='accepted'?r.sentAt:null,failureCode:r.failureCode,conflict:false,sourceState:r.state};
  const previous=byId.get(next.key);
  if(!previous)byId.set(next.key,next);
  else if(JSON.stringify(previous)!==JSON.stringify(next))byId.set(next.key,{...previous,state:'uncertain',acceptedAt:null,conflict:true});
 }
 return [...byId.values()].sort((a,b)=>(b.queuedAt||'').localeCompare(a.queuedAt||''));
}
export function messageCounts(rows:readonly HistoryMessage[]){
 const counts:Record<MessageState,number>={requested:0,queued:0,accepted:0,delivered:0,read:0,suppressed:0,failed:0,uncertain:0};
 for(const row of rows)counts[row.state]++;
 return counts;
}
export const AUDITED_MESSAGE_STATES=['queued','accepted','suppressed','uncertain'] as const;
export type MessageHistoryPeriod='all'|'today'|'earlier'|'undated';
export function messageDay(at:string|null):string|null{
 if(!at||!Number.isFinite(Date.parse(at)))return null;
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(at));
 const get=(type:string)=>parts.find(p=>p.type===type)?.value||'';
 return get('year')+'-'+get('month')+'-'+get('day');
}
export function filterMessagePeriod(rows:readonly HistoryMessage[],period:MessageHistoryPeriod,today:string){
 return period==='all'?rows:rows.filter(r=>{const day=messageDay(r.queuedAt);return period==='undated'?day===null:period==='today'?day===today:day!==null&&day<today;});
}
export function groupedMessageHistory(rows:readonly HistoryMessage[]){
 const groups=new Map<string,HistoryMessage[]>();
 for(const row of rows){const day=messageDay(row.queuedAt)||'undated';const list=groups.get(day)||[];list.push(row);groups.set(day,list);}
 return [...groups].sort(([a],[b])=>a==='undated'?1:b==='undated'?-1:b.localeCompare(a));
}
export function messageCoverageCounts(rows:readonly HistoryMessage[]):Record<MessageState,number|null>{
 const counts=messageCounts(rows);
 return {...counts,requested:null,delivered:null,read:null,failed:null};
}
export function orderConsent(delivery:{source_system?:string;site_contact_consent?:boolean;notify_whatsapp?:boolean;manual_messaging_opt_in_v1?:boolean}){
 if(delivery.source_system==='dfl_site')return delivery.site_contact_consent===true?'Autorizado pelo Site':delivery.site_contact_consent===false?'Não autorizado pelo Site':'Não aferido';
 if(delivery.notify_whatsapp===false||delivery.manual_messaging_opt_in_v1===false)return 'Não autorizado';
 return delivery.notify_whatsapp===true&&delivery.manual_messaging_opt_in_v1===true?'Autorizado no pedido':'Não aferido';
}

/** Scope matches the existing R75 server policy. Unsupported marketplace/legacy
 * IDs do not generate an exploratory audit request. */
export function orderAuditKind(d:{id:string;origin?:string;source_system?:string;external_order_id?:string|null}):'site_relay'|'manual'|'unsupported'{
 if(d.source_system==='dfl_site'&&d.external_order_id)return 'site_relay';
 if((d.origin==='loja'||d.origin==='manual')&&(d.source_system===undefined||d.source_system==='manual')&&!d.external_order_id&&/^dfl-[A-Za-z0-9-]{12,120}$/.test(d.id))return 'manual';
 return 'unsupported';
}

/** Projection of the existing reverse-relay trace, never a WhatsApp receipt.
 * Keep the full event identity internally, and reconcile duplicates without
 * guessing which conflicting copy is authoritative. No new network reads. */
export type RelayHistoryRow={key:string;event:string;state:string;at:string|null;processedAt:string|null;conflict:boolean};
export type RelayHistory={kind:'site_relay';rows:RelayHistoryRow[];limited:boolean};
const RELAY_EVENTS:Record<string,string>={'delivery.out_for_delivery':'Saiu para entrega','delivery.next_stop':'Próxima parada','delivery.completed':'Conclusão da entrega','delivery.failed':'Ocorrência'};
const relayObj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const relayAt=(v:unknown):string|null=>typeof v==='string'&&v.length<=40&&/^\d{4}-\d{2}-\d{2}T/.test(v)&&/(?:Z|[+-]\d{2}:?\d{2})$/i.test(v)&&Number.isFinite(Date.parse(v))?v:null;
const relayTime=(at:string|null)=>at===null?null:Date.parse(at);
export function parseRelayHistory(raw:unknown,deliveryId:string,siteOrderId:string|null|undefined):RelayHistory|null{
 if(!relayObj(raw)||!siteOrderId?.trim()||raw.ok!==true||raw.readOnly!==true||raw.whatsappVerified!==false||raw.diagnosticScope!=='entregas_to_site_only'||!relayObj(raw.delivery)||raw.delivery.id!==deliveryId||raw.delivery.siteOrderId!==siteOrderId.trim()||!relayObj(raw.sample)||typeof raw.sample.incomplete!=='boolean'||!Array.isArray(raw.events)||raw.events.length>50)return null;
 const seen=new Map<string,{signature:string;row:RelayHistoryRow}>();
 for(const item of raw.events){
  if(!relayObj(item)||typeof item.eventId!=='string'||!item.eventId.trim()||item.eventId.length>1500||typeof item.eventType!=='string'||typeof item.status!=='string')return null;
  const state=item.status==='sent'?'Aceite do Site':item.status==='pending'||item.status==='processing'?'Pendente na ponte':item.status==='failed'||item.status==='dead_letter'?'Falha registrada na ponte':'Estado não aferido';
  const row:RelayHistoryRow={key:item.eventId,event:Object.hasOwn(RELAY_EVENTS,item.eventType)?RELAY_EVENTS[item.eventType]:'Evento logístico',state,at:relayAt(item.occurredAt),processedAt:relayAt(item.processedAt),conflict:false};
  const signature=JSON.stringify([item.eventType,item.status,relayTime(row.at),relayTime(row.processedAt)]);
  const previous=seen.get(row.key);
  if(!previous)seen.set(row.key,{signature,row});
  else if(!previous.row.conflict&&previous.signature!==signature)seen.set(row.key,{signature:'',row:{key:row.key,event:'Evento logístico',state:'Evidências conflitantes',at:null,processedAt:null,conflict:true}});
 }
 const rows=[...seen.values()].map(item=>item.row).sort((a,b)=>a.at===null?(b.at===null?0:1):b.at===null?-1:Date.parse(b.at)-Date.parse(a.at));
 return {kind:'site_relay',rows,limited:raw.sample.incomplete};
}

/**
 * Rótulos para o operador (Guardian, 19/12): Aguardando · Enviada · Entregue · Superada · Falha.
 * Só reflete evidência real do contrato: aceite do provedor NUNCA vira "Entregue"; "Entregue" só aparece se
 * a fonte trouxer recibo de entrega; "Superada" só com código de supressão por substituição; estados sem prova
 * (processing/unknown/failed/dead_letter) permanecem "Sem confirmação" até reconciliação.
 */
export type UserMessageLabel='Aguardando'|'Enviada'|'Entregue'|'Superada'|'Suprimida'|'Falha'|'Sem confirmação';
export function userMessageLabel(row:Pick<HistoryMessage,'state'|'failureCode'>):UserMessageLabel{
 switch(row.state){
  case 'requested':case 'queued':return 'Aguardando';
  case 'accepted':return 'Enviada';
  case 'delivered':case 'read':return 'Entregue';
  case 'suppressed':return row.failureCode&&/SUPERSED/.test(row.failureCode)?'Superada':'Suprimida';
  case 'failed':return 'Falha';
  default:return 'Sem confirmação';
 }
}
export function userMessageSummary(rows:readonly HistoryMessage[]){
 const summary:Record<UserMessageLabel,number>={Aguardando:0,Enviada:0,Entregue:0,Superada:0,Suprimida:0,Falha:0,'Sem confirmação':0};
 for(const row of rows)summary[userMessageLabel(row)]++;
 return summary;
}
