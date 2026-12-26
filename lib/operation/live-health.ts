/** LH: evidence projection, not a monitor or a writer. Remote dimensions without an authorized source remain unknown. */
export const HEALTH_TTL_MS=120_000;
export const HEALTH_RETRY_MS=30_000;
export const HEALTH_DIMENSIONS=[
 ['server','Servidor'],['orders','Receber pedidos'],['whatsapp','WhatsApp'],['session','Sessão WhatsApp'],
 ['workers','Tarefas automáticas'],['integration','Fila Entregas → Site'],['site_sync','Sincronização · Site'],['data','Dados'],['backup','Backup'],
] as const;
export type HealthId=typeof HEALTH_DIMENSIONS[number][0];
export type EvidenceState='operational'|'attention'|'unavailable'|'recovering'|'disabled'|'observed'|'checking'|'unknown';
export type HealthEvidence={id:HealthId;state:EvidenceState;observedAt:number;validUntil:number;detail:string;source?:string};
export type QueueObservation={observedAt:number;pending:number;processing:number;failed:number;dead_letter:number};
export type HealthSnapshot={queue:QueueObservation|null;attemptAt:number|null;error:boolean;busy:boolean;offline:boolean;now:number;shared:SiteReceipt|null;sharedStatus:'unqueried'|'legacy'|'ok'|'not_configured'|'unavailable'};
export const EMPTY_HEALTH:HealthSnapshot={queue:null,attemptAt:null,error:false,busy:false,offline:false,now:0,shared:null,sharedStatus:'unqueried'};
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
 source:'Fila reversa · Entregas',detail:failures>0?failures+(failures===1?' registro com falha ou em quarentena':' registros com falha ou em quarentena')+' na fila Entregas → Site.':pending>0?pending+(pending===1?' evento pendente ou em processamento.':' eventos pendentes ou em processamento.'):'Fila reversa consultada sem pendências nos estados contados. Não confirma sincronização bidirecional.'}];
}
export type HealthRow={id:HealthId;label:string;state:EvidenceState|'unknown'|'stale';detail:string;observedAt:number|null;validUntil?:number|null;source?:string};
export function projectHealth(evidence:readonly HealthEvidence[],now:number,offline=false,sourceUnavailable=false):HealthRow[]{
 return HEALTH_DIMENSIONS.map(([id,label])=>{
  const matches=evidence.filter(e=>e.id===id&&Number.isFinite(e.observedAt)&&Number.isFinite(e.validUntil)&&e.observedAt<=now+5000&&e.validUntil>e.observedAt);
  const newest=matches.sort((a,b)=>b.observedAt-a.observedAt)[0];
  const conflict=newest&&matches.some(e=>e.observedAt===newest.observedAt&&e.state!==newest.state);
  if(!newest||conflict||offline||sourceUnavailable)return {id,label,state:'unknown',detail:offline?'Aparelho sem conexão.':sourceUnavailable?'Consulta indisponível; não comprova queda remota.':'Sem evidência autorizada atual.',observedAt:newest?.observedAt??null};
  if(now>=newest.validUntil)return {id,label,state:'stale',detail:'Evidência anterior fora da validade. '+newest.detail,observedAt:newest.observedAt,validUntil:newest.validUntil,source:newest.source};
  return {id,label,state:newest.state,detail:newest.detail,observedAt:newest.observedAt,validUntil:newest.validUntil,source:newest.source};
 });
}
/** RI14/GOLD 164: cobertura real da verificação; cada dimensão cai em exatamente um grupo. */
export function healthCoverage(rows:readonly HealthRow[]){
 const count=(states:readonly HealthRow['state'][])=>rows.filter(r=>states.includes(r.state)).length;
 return {total:rows.length,verified:count(['operational','disabled']),partial:count(['observed','checking','recovering']),attention:count(['attention','unavailable']),unverified:count(['unknown','stale'])};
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
export function createHealthReader(read:()=>Promise<unknown>,clock:()=>number=Date.now,sharedEnabled=false){
 let state:HealthSnapshot={...EMPTY_HEALTH,now:clock()},flight:Promise<HealthSnapshot>|null=null,nextAllowed=0,failures=0,history:QueueEpisode[]=[],acceptedVersion=0,lastCombinedAt:number|null=null;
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
   if(state.offline||now<nextAllowed||(!sharedEnabled&&!state.error&&state.queue&&now-state.queue.observedAt<HEALTH_TTL_MS)||(sharedEnabled&&lastCombinedAt!==null&&now-lastCombinedAt<(state.sharedStatus==='ok'||state.sharedStatus==='legacy'?HEALTH_TTL_MS:HEALTH_RETRY_MS)&&!state.error))return Promise.resolve(state);
   const observedVersion=acceptedVersion;let received=false;
   flight=Promise.resolve().then(read).then(raw=>{
    received=true;
    if(sharedEnabled){lastCombinedAt=clock();const shared=parseSharedHealth(raw,clock());if(shared?.status==='ok'){if(!state.shared||shared.receipt.checkedAt>=state.shared.checkedAt)emit({shared:shared.receipt,sharedStatus:'ok'});else emit({sharedStatus:'unavailable'});}else emit({sharedStatus:shared?.status??'legacy'});}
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
    if(sharedEnabled&&!received){lastCombinedAt=clock();emit({sharedStatus:'unavailable'});}
    if(acceptedVersion===observedVersion){failures++;nextAllowed=clock()+Math.min(300_000,HEALTH_RETRY_MS*2**Math.min(failures-1,4));emit({error:true,busy:false});}
    else emit({busy:false});
    return state;
   }).finally(()=>{flight=null;});
   emit({busy:true,attemptAt:now});
   return flight;
  },
 };
}

/** Site v1 contract: read-only, materialized, scoped evidence. No new authority. */
export const SITE_SCOPES=['server','orders','whatsapp','database','workers','sync','backups'] as const;
export type SiteScope=typeof SITE_SCOPES[number];
const SITE_STATES=['operational','checking','degraded','unavailable','recovering','unknown','disabled'] as const;
type SiteState=typeof SITE_STATES[number];
type SiteEvidence={state:SiteState;observedAt:number|null;validUntil:number|null;failures:number;successes:number;incidentOpen:boolean;confirmation:'none'|'consecutive'|'definitive'};
export type SiteTransition={scope:SiteScope;kind:'opened'|'recovered';at:number};
export type SiteReceipt={ok:true;contract:'dfl.live-health.read';version:1;source:'dfl-site-materialized';checkedAt:number;snapshot:{contract:'dfl.live-health';version:1;services:Record<SiteScope,SiteEvidence>};history:SiteTransition[]};
export type SharedHealthResult={status:'ok';receipt:SiteReceipt}|{status:'not_configured'|'unavailable'};
const exact=(v:Record<string,unknown>,keys:readonly string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(v,k));
const siteUnknown=(at:number|null=null):SiteEvidence=>({state:'unknown',observedAt:at,validUntil:null,failures:0,successes:0,incidentOpen:false,confirmation:'none'});
function siteEvidence(v:unknown,scope:SiteScope,now:number):SiteEvidence|null{
 if(!obj(v)||!exact(v,['state','observedAt','validUntil','failures','successes','incidentOpen','confirmation'])||!SITE_STATES.includes(v.state as SiteState)||!count(v.failures)||!count(v.successes)||v.failures>1000||v.successes>1000||typeof v.incidentOpen!=='boolean'||!['none','consecutive','definitive'].includes(String(v.confirmation)))return null;
 const at=v.observedAt,until=v.validUntil,state=v.state as SiteState,confirmation=v.confirmation as SiteEvidence['confirmation'];
 if(at!==null&&(!count(at)||at>now)||until!==null&&!count(until))return null;
 if(at===null||until===null){return state==='unknown'&&until===null&&!v.incidentOpen&&v.failures===0&&v.successes===0&&confirmation==='none'?siteUnknown(at as number|null):null;}
 if(!count(at)||!count(until)||until<=at||until-at>(scope==='backups'?7_200_000:600_000))return null;
 const confirmed=confirmation==='definitive'||(confirmation==='consecutive'&&v.failures>=3);
 if((state==='degraded'||state==='unavailable')&&(!confirmed||!v.incidentOpen||v.successes!==0))return null;
 if(state==='recovering'&&(!confirmed||!v.incidentOpen||v.successes!==1))return null;
 if(state==='operational'&&(v.incidentOpen||v.failures!==0||v.successes<1||confirmation!=='none'))return null;
 if(state==='checking'&&(v.incidentOpen||v.failures<1||v.failures>=3||confirmation!=='none'))return null;
 if((state==='unknown'||state==='disabled')&&(v.successes!==0||(v.incidentOpen?!confirmed:v.failures!==0||confirmation!=='none')))return null;
 return {state,observedAt:at,validUntil:until,failures:v.failures,successes:v.successes,incidentOpen:v.incidentOpen,confirmation};
}
export function parseSiteReceipt(raw:unknown,now:number):SiteReceipt|null{
 if(!obj(raw)||!exact(raw,['ok','contract','version','source','checkedAt','snapshot','history'])||raw.ok!==true||raw.contract!=='dfl.live-health.read'||raw.version!==1||raw.source!=='dfl-site-materialized'||!count(raw.checkedAt)||raw.checkedAt>now+5000||now-raw.checkedAt>=HEALTH_TTL_MS||!obj(raw.snapshot)||!exact(raw.snapshot,['contract','version','services'])||raw.snapshot.contract!=='dfl.live-health'||raw.snapshot.version!==1||!obj(raw.snapshot.services)||!exact(raw.snapshot.services,SITE_SCOPES)||!Array.isArray(raw.history)||raw.history.length>32)return null;
 const services={} as Record<SiteScope,SiteEvidence>,limit=Math.min(now+5000,raw.checkedAt);
 for(const scope of SITE_SCOPES){const e=siteEvidence(raw.snapshot.services[scope],scope,limit);if(!e)return null;services[scope]=e;}
 const history:SiteTransition[]=[],seen=new Set<string>();
 for(const x of raw.history){if(!obj(x)||!exact(x,['scope','kind','at'])||!SITE_SCOPES.includes(x.scope as SiteScope)||(x.kind!=='opened'&&x.kind!=='recovered')||!count(x.at)||x.at>limit)return null;
  const key=x.scope+':'+x.kind+':'+x.at;if(!seen.has(key)){seen.add(key);history.push({scope:x.scope as SiteScope,kind:x.kind,at:x.at});}}
 return {ok:true,contract:'dfl.live-health.read',version:1,source:'dfl-site-materialized',checkedAt:raw.checkedAt,snapshot:{contract:'dfl.live-health',version:1,services},history:history.sort((a,b)=>b.at-a.at)};
}
export const SITE_SCOPE_LABELS:Record<SiteScope,string>={server:'Servidor · heartbeat VPS',orders:'Pedidos · Site',whatsapp:'Sessão WhatsApp',database:'Dados · Site',workers:'Tarefas automáticas · execução',sync:'Sincronização · Site',backups:'Backup · execução'};
const scopeMap:Partial<Record<SiteScope,HealthId>>={server:'server',orders:'orders',whatsapp:'session',database:'data',workers:'workers',sync:'site_sync',backups:'backup'};
const stateMap:Record<SiteState,EvidenceState>={operational:'operational',checking:'checking',degraded:'attention',unavailable:'unavailable',recovering:'recovering',unknown:'unknown',disabled:'disabled'};
export function siteHealthEvidence(receipt:SiteReceipt|null):HealthEvidence[]{
 if(!receipt)return [];
 return SITE_SCOPES.flatMap(scope=>{
  const id=scopeMap[scope],e=receipt.snapshot.services[scope];if(!id||e.observedAt===null||e.validUntil===null)return [];
  const detail=SITE_SCOPE_LABELS[scope]+'. '+(scope==='whatsapp'?'Conexão da instância; não comprova envio, entrega ou leitura.':scope==='sync'?'Evidência da sincronização reportada pelo Site; não comprova entrega ponta a ponta nem a fila reversa.':scope==='server'?'Heartbeat local; não comprova todos os caminhos de serviço.':scope==='workers'||scope==='backups'?'Evidência de execução reportada pela fonte; não é teste ponta a ponta.':'Evidência independente da autoridade Site.');
  const validUntil=Math.min(e.validUntil,receipt.checkedAt+HEALTH_TTL_MS);
  return validUntil>e.observedAt?[{id,state:stateMap[e.state],observedAt:e.observedAt,validUntil,source:'Site · evidência compartilhada',detail:detail+(e.incidentOpen?' Incidente registrado na fonte.':'')}]:[];
 });
}
export function parseSharedHealth(raw:unknown,now:number):SharedHealthResult|null{
 if(!obj(raw)||raw.ok!==true||raw.scope!=='reverse_queue_only'||!('sharedHealth' in raw))return null;
 const value=raw.sharedHealth;if(!obj(value))return {status:'unavailable'};
 if(value.status==='not_configured'||value.status==='unavailable')return {status:value.status};
 const receipt=value.status==='ok'?parseSiteReceipt(value.receipt,now):null;
 return receipt?{status:'ok',receipt}:{status:'unavailable'};
}
export function combinedHealthRows(state:HealthSnapshot,now:number):HealthRow[]{
 const q=projectHealth(queueEvidence(state.queue),now,state.offline,state.error);
 const s=projectHealth(siteHealthEvidence(state.shared),now,state.offline,state.sharedStatus!=='ok');
 return q.map((row,i)=>{
   const projected=row.id==='integration'?row:s[i];
   if(projected.state!=='unknown'||state.offline)return projected;
   if(projected.id==='whatsapp')return {...projected,detail:'Entrega e leitura de mensagens não possuem cobertura agregada nesta fonte. Consulte o histórico e a evidência do pedido no diagnóstico.'};
   if(projected.id==='integration')return {...projected,detail:state.error?'A consulta da fila reversa falhou. Não comprova queda nem entrega.':'Ainda sem observação válida da fila reversa Entregas → Site.'};
   const limitation=state.sharedStatus==='not_configured'?'Fonte compartilhada não configurada.':state.sharedStatus==='legacy'?'Backend anterior sem evidência compartilhada.':state.sharedStatus==='unavailable'?'Fonte compartilhada indisponível nesta consulta.':state.sharedStatus==='unqueried'?'Fonte compartilhada ainda não consultada.':'A fonte não forneceu evidência válida para esta dimensão.';
   return {...projected,detail:limitation};
 });
}
