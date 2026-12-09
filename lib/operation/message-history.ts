import type {R75AuditRecord,R75AuditView} from '@/lib/integration/messagingAuditPolicyR75';
export type MessageState='requested'|'queued'|'accepted'|'delivered'|'read'|'suppressed'|'failed'|'uncertain';
export const MESSAGE_LABELS:Record<MessageState,string>={requested:'Solicitada',queued:'Enfileirada',accepted:'Aceita pelo provedor',delivered:'Entregue',read:'Lida',suppressed:'Suprimida',failed:'Falha confirmada',uncertain:'Resultado incerto'};
const EVENT_NAMES:Record<string,string>={'order.created':'Aviso de recebimento','order.production':'Em preparação','order.ready':'Pronto para retirada','order.payment_confirmed':'Pagamento confirmado','order.cancelled':'Cancelamento','delivery.started':'Saiu para entrega','delivery.next_stop':'Próxima parada','delivery.position_changed':'Alteração na rota','delivery.completed':'Entrega concluída','delivery.failed':'Ocorrência na entrega'};
export type HistoryMessage={key:string;title:string;state:MessageState;queuedAt:string|null;acceptedAt:string|null;failureCode:string|null;conflict:boolean;sourceState:string};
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
  const state=messageState(r),next:HistoryMessage={key:r.fingerprint,title:EVENT_NAMES[r.eventType]||'Aviso não classificado',state,queuedAt:r.createdAt,acceptedAt:state==='accepted'?r.sentAt:null,failureCode:r.failureCode,conflict:false,sourceState:r.state};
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
