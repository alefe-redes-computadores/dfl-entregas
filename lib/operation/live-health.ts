/** LH: evidence projection, not a monitor or a writer. Remote dimensions without an authorized source remain unknown. */
export const HEALTH_TTL_MS=120_000;
export const HEALTH_RETRY_MS=30_000;
export const HEALTH_DIMENSIONS=[
 ['server','Servidor'],['orders','Receber pedidos'],['whatsapp','WhatsApp'],['session','Sessão WhatsApp'],
 ['workers','Workers'],['integration','Site ↔ Entregas'],['data','Dados'],['backup','Backup'],
] as const;
export type HealthId=typeof HEALTH_DIMENSIONS[number][0];
export type EvidenceState='operational'|'attention'|'unavailable'|'recovering'|'disabled'|'observed';
export type HealthEvidence={id:HealthId;state:EvidenceState;observedAt:number;validUntil:number;detail:string};
export type QueueObservation={observedAt:number;pending:number;processing:number;failed:number;dead_letter:number};
export type HealthSnapshot={queue:QueueObservation|null;attemptAt:number|null;error:boolean;busy:boolean;offline:boolean;now:number};
export const EMPTY_HEALTH:HealthSnapshot={queue:null,attemptAt:null,error:false,busy:false,offline:false,now:0};
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const count=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
export function parseQueueObservation(value:unknown,now:number):QueueObservation|null{
 if(!obj(value)||value.ok!==true||value.scope!=='reverse_queue_only'||typeof value.checkedAt!=='string'||!obj(value.reverseOutbox))return null;
 const at=Date.parse(value.checkedAt),r=value.reverseOutbox;
 if(!Number.isFinite(at)||at>now+5000||now-at>=HEALTH_TTL_MS||!count(r.pending)||!count(r.processing)||!count(r.failed)||!count(r.dead_letter))return null;
 return {observedAt:at,pending:r.pending,processing:r.processing,failed:r.failed,dead_letter:r.dead_letter};
}
/** Older deployed diagnostic ignored the scope query and returned its full
 * protected panorama. Require the known legacy envelope and exact counts. */
export function parseHealthResponse(value:unknown,now:number):QueueObservation|null{
 const current=parseQueueObservation(value,now);
 if(current)return current;
 if(!obj(value)||'scope' in value||value.ok!==true||value.delivery!==null||value.providerAudit!==null||!obj(value.gates)||!Array.isArray(value.issues))return null;
 const gates=value.gates;
 if(!['manualEnabled','manualActivationValid','manualSiteTargetConfigured','reverseRelayEnabled','reverseRelayConfigured'].every(key=>typeof gates[key]==='boolean'))return null;
 if(typeof value.note!=='string'||!value.note.includes('Consulta somente leitura')||!value.note.includes('não confirma envio nem entrega no WhatsApp'))return null;
 return parseQueueObservation({ok:true,scope:'reverse_queue_only',checkedAt:value.checkedAt,reverseOutbox:value.reverseOutbox},now);
}
export function queueEvidence(q:QueueObservation|null):HealthEvidence[]{
 if(!q)return [];
 const failures=q.failed+q.dead_letter,pending=q.pending+q.processing;
 return [{id:'integration',state:failures>0?'attention':'observed',observedAt:q.observedAt,validUntil:q.observedAt+HEALTH_TTL_MS,
 detail:failures>0?failures+' registro(s) com falha ou em quarentena na fila Entregas → Site.':pending>0?pending+' evento(s) pendente(s) ou em processamento.':'Fila reversa consultada sem pendências nos estados contados. Não confirma sincronização bidirecional.'}];
}
export type HealthRow={id:HealthId;label:string;state:EvidenceState|'unknown'|'stale';detail:string;observedAt:number|null};
export function projectHealth(evidence:readonly HealthEvidence[],now:number,offline=false,sourceUnavailable=false):HealthRow[]{
 return HEALTH_DIMENSIONS.map(([id,label])=>{
  const matches=evidence.filter(e=>e.id===id&&Number.isFinite(e.observedAt)&&Number.isFinite(e.validUntil)&&e.observedAt<=now+5000&&e.validUntil>e.observedAt);
  const newest=matches.sort((a,b)=>b.observedAt-a.observedAt)[0];
  const conflict=newest&&matches.some(e=>e.observedAt===newest.observedAt&&e.state!==newest.state);
  if(!newest||conflict||offline||sourceUnavailable)return {id,label,state:'unknown',detail:offline?'Aparelho sem conexão.':sourceUnavailable?'Consulta indisponível; não comprova queda remota.':'Sem evidência autorizada atual.',observedAt:newest?.observedAt??null};
  if(now>=newest.validUntil)return {id,label,state:'stale',detail:'Evidência anterior fora da validade. '+newest.detail,observedAt:newest.observedAt};
  return {id,label,state:newest.state,detail:newest.detail,observedAt:newest.observedAt};
 });
}
export function healthSummary(rows:readonly HealthRow[],offline=false,error=false){
 if(offline)return {title:'Aparelho sem conexão',detail:'Não é possível confirmar a saúde remota.',tone:'neutral'};
 if(error)return {title:'Verificação indisponível',detail:'A consulta falhou. Não comprova indisponibilidade dos serviços.',tone:'neutral'};
 const bad=rows.filter(r=>r.state==='attention'||r.state==='unavailable'||r.state==='recovering');
 if(bad.length)return {title:bad.some(r=>r.id==='backup')&&bad.every(r=>r.id==='backup')?'Proteção requer atenção':'Serviços requerem atenção',detail:bad.map(r=>r.label).join(' · ')+' — confira a evidência de cada dimensão.',tone:'amber'};
 if(rows.some(r=>r.state==='stale'))return {title:'Evidências desatualizadas',detail:'Atualize a consulta; estados anteriores não permanecem verdes.',tone:'neutral'};
 if(rows.length===HEALTH_DIMENSIONS.length&&rows.some(r=>r.state==='operational')&&rows.every(r=>r.state==='operational'||r.state==='disabled'))return {title:'Serviços verificados',detail:'Dimensões habilitadas com evidência atual.',tone:'green'};
 return {title:'Verificação parcial',detail:'A fonte compartilhada de saúde ainda não cobre todas as dimensões.',tone:'neutral'};
}
/** In-memory observations only. This does not create the authoritative incident ledger. */
export type QueueEpisode={id:string;startedAt:number;lastAt:number;endedAt:number|null;changes:{at:number;failures:number}[]};
export function reconcileQueueEpisode(history:readonly QueueEpisode[],q:QueueObservation):QueueEpisode[]{
 const active=history.find(e=>e.endedAt===null),failures=q.failed+q.dead_letter;
 if(history.some(e=>q.observedAt<=e.lastAt))return [...history];
 if(!active&&!failures)return [...history];
 if(!active)return [{id:'reverse-queue:'+q.observedAt,startedAt:q.observedAt,lastAt:q.observedAt,endedAt:null,changes:[{at:q.observedAt,failures}]},...history];
 return history.map(e=>e.id!==active.id?e:{...e,lastAt:q.observedAt,endedAt:failures===0?q.observedAt:null,changes:e.changes.at(-1)?.failures===failures?e.changes:[...e.changes,{at:q.observedAt,failures}]});
}
/** One flight, freshness cache and bounded backoff per authenticated session.
 * No retry timer/network loop; operator explicitly requests the next observation. */
export function createHealthReader(read:()=>Promise<unknown>,clock:()=>number=Date.now){
 let state:HealthSnapshot={...EMPTY_HEALTH,now:clock()},flight:Promise<HealthSnapshot>|null=null,nextAllowed=0,failures=0,history:QueueEpisode[]=[],acceptedVersion=0;
 const listeners=new Set<()=>void>();
 const emit=(patch:Partial<HealthSnapshot>)=>{state={...state,...patch,now:clock()};for(const l of listeners)l();};
 // Reuse an observation of the same authority, including the one obtained in
 // the existing protected diagnostic. Never promote unrelated dimensions.
 const acceptObservation=(raw:unknown)=>{
  const q=parseQueueObservation(raw,clock());
  if(!q||(state.queue&&q.observedAt<=state.queue.observedAt))return false;
  acceptedVersion++;failures=0;nextAllowed=0;history=reconcileQueueEpisode(history,q);
  emit({queue:q,error:false});return true;
 };
 return {
  getSnapshot:()=>state,getHistory:()=>history,subscribe(l:()=>void){listeners.add(l);return()=>{listeners.delete(l);};},
  setOffline(offline:boolean){if(state.offline!==offline)emit({offline});},
  tick(){emit({});},
  acceptObservation,
  refresh(){
   if(flight)return flight;
   const now=clock();
   if(state.offline||now<nextAllowed||(!state.error&&state.queue&&now-state.queue.observedAt<HEALTH_TTL_MS))return Promise.resolve(state);
   const observedVersion=acceptedVersion;
   flight=Promise.resolve().then(read).then(raw=>{
    const q=parseHealthResponse(raw,clock());
    if(!q){if(acceptedVersion===observedVersion)throw Error('invalid observation');}
    else if(!state.queue||q.observedAt>state.queue.observedAt)acceptObservation({ok:true,scope:'reverse_queue_only',checkedAt:new Date(q.observedAt).toISOString(),reverseOutbox:q});
    else if(acceptedVersion===observedVersion&&q.observedAt<state.queue.observedAt)throw Error('older observation');
    else if(acceptedVersion===observedVersion&&q.observedAt===state.queue.observedAt){
     if(q.pending!==state.queue.pending||q.processing!==state.queue.processing||q.failed!==state.queue.failed||q.dead_letter!==state.queue.dead_letter)throw Error('conflicting observation');
     failures=0;nextAllowed=0;emit({error:false});
    }
    emit({busy:false});return state;
   }).catch(()=>{
    if(acceptedVersion===observedVersion){failures++;nextAllowed=clock()+Math.min(300_000,HEALTH_RETRY_MS*2**Math.min(failures-1,4));emit({error:true,busy:false});}
    else emit({busy:false});
    return state;
   }).finally(()=>{flight=null;});
   emit({busy:true,attemptAt:now});
   return flight;
  },
 };
}
