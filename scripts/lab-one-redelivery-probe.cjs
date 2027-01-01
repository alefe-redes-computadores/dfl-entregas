// Sonda da preparação de retentativas (docs/ONE-RETENTATIVAS-PREPARACAO-20261223.md).
// Somente imprime o comportamento ATUAL; não é guarda e não entra no pré-APK. Sem rede e sem banco.
const fs=require('fs'),path=require('path'),ts=require(process.cwd()+'/node_modules/typescript');
const cache={};
function load(f){const file=path.resolve(f);if(cache[file])return cache[file].exports;const m={exports:{}};cache[file]=m;
 const out=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:1,target:9,esModuleInterop:true}}).outputText;
 new Function('require','module','exports',out)(id=>{if(id.startsWith('@/'))return load(id.slice(2)+'.ts');if(id.startsWith('.'))return load(path.join(path.dirname(file),id)+'.ts');return require(id)},m,m.exports);return m.exports;}
const ev=load('lib/integration/reverse-events.ts'),core=load('lib/tracking/gate1/core.ts');
const at='2026-12-23T12:00:00.000Z';
const route={id:'r1',name:'Rota 1',status:'aberta',started_at:at};
const base={source_system:'dfl_site',completed:false,route_id:'r1'};
const returned={...base,id:'d1',external_order_id:'A1',order_index:1,address_string:'Rua Um 1',delivery_attempts:[{id:'t1',reason:'customer_absent',at,route_id:'r1',physical_visit_confirmed:true,returned_to_store:true}],return_to_store:{attempt_id:'t1',route_id:'r1',at,reason:'customer_absent'}};
const next={...base,id:'d2',external_order_id:'A2',order_index:2,address_string:'Rua Dois 2'};
for(const d of [returned,next]){const s=ev.routeTrackingSnapshot(d,route,[returned,next]);console.log(d.id,JSON.stringify({stopsAhead:s.stopsAhead,nextStop:s.nextStop,totalStops:s.totalStops,failedReason:s.failedReason}));}
const newRoute={id:'r2',name:'Rota 2',started_at:'2026-12-23T13:00:00.000Z'};
const redispatched={...returned,route_id:'r2',return_to_store:null};
const proj=core.projectPublicTracking({delivery:redispatched,route:newRoute,routeDeliveries:[redispatched],ledgerEvents:[],confirmedAt:'2026-12-23T13:05:00.000Z',now:Date.parse('2026-12-23T13:05:00.000Z'),showCourier:false});
console.log('reenviado em nova rota iniciada -> status público:',proj.status);
const tried=returned.delivery_attempts.map(a=>({...a,motoboy_id:'m1',operational_date:'2026-12-23'}));
const paid=load('lib/operation/return-to-store.ts').confirmedAttemptVisits([{...returned,delivery_attempts:tried}],new Set(['r1']),'2026-12-23',{id:'m1',name:'M'});
const extra=load('lib/motoboy-redelivery-policy.ts').previewRedeliveryCompensation({redelivery_fee:5},1);
console.log('mesma tentativa -> visitas na diária:',paid.length,'| prévia de tarifa de retorno:',extra.amount);

// Compatibilidade: um Entregas sem a capacidade recusa o evento novo antes de qualquer efeito.
const contracts=load('lib/integration/contracts.ts');
const envelope=type=>({event_id:'lab-1',event_type:type,occurred_at:at,source_system:'dfl_site',entity_type:'order',entity_id:'A1',schema_version:contracts.INTEGRATION_SCHEMA_VERSION,payload:{}});
for(const t of ['order.updated','order.redelivery_requested'])console.log('entrada aceita pelo Entregas atual?',t,contracts.isIntegrationEventEnvelope(envelope(t)));
// Devolvido sem tentativa de encerramento: dispensar esconde a ocorrência atrás de "cancelado".
const dismissed=core.projectPublicTracking({delivery:{...returned,operational_dismissed_at:at},route,routeDeliveries:[returned],ledgerEvents:[],confirmedAt:at,now:Date.parse(at),showCourier:false});
console.log('encerrado por dispensa operacional -> status público:',dismissed.status);
