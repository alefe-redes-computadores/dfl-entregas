'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),path=require('node:path'),crypto=require('node:crypto');
const fixture=require('./fixtures/one-order-roundtrip-v1.json');
const rows=new Map();let failCommit=false;
const doc=(collection,id)=>({key:collection+'/'+id,id,get:async()=>snap(collection+'/'+id)});
const snap=key=>({exists:rows.has(key),id:key.split('/').at(-1),data:()=>rows.has(key)?structuredClone(rows.get(key)):undefined});
const adminDb={collection:c=>({doc:id=>doc(c,id)}),runTransaction:async fn=>{
 const writes=new Map();
 const tx={get:async r=>snap(r.key),create:(r,v)=>{assert(!rows.has(r.key)&&!writes.has(r.key),'create is unique');writes.set(r.key,structuredClone(v));},
 update:(r,v)=>{assert(rows.has(r.key)||writes.has(r.key));writes.set(r.key,{...(writes.get(r.key)||rows.get(r.key)),...structuredClone(v)});},
 set:(r,v,opts)=>writes.set(r.key,opts?.merge?{...(writes.get(r.key)||rows.get(r.key)),...structuredClone(v)}:structuredClone(v))};
 const out=await fn(tx);
 if(failCommit)throw Error('fixture unavailable before commit');
 for(const [k,v] of writes)rows.set(k,v);
 return out;
}};
const mocks={'server-only':{},'node:crypto':crypto,'firebase-admin/firestore':{Timestamp:{fromMillis:n=>({millis:n})}},
 './admin':{adminDb},'@/lib/analytics/server/projector':{projectOrderById:async()=>{}},
 './messagingFastLane':{drainMessagingIntentFastLane:async()=>({attempted:false})},'./relay':{drainIntegrationOutboxEvent:async()=>({sent:1})}};
const cache=new Map();
function load(file){
 file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;
 const m={exports:{}};cache.set(file,m);
 const out=ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert(!(out.diagnostics||[]).some(d=>d.category===ts.DiagnosticCategory.Error),file);
 new Function('require','module','exports',out.outputText)(name=>{
  if(name in mocks)return mocks[name];
  const resolved=name.startsWith('@/')?path.resolve(ROOT,name.slice(2)):name.startsWith('.')?path.resolve(path.dirname(file),name):null;
  if(!resolved)throw Error('Unexpected module '+name);
  return load(fs.existsSync(resolved)&&fs.statSync(resolved).isFile()?resolved:resolved+'.ts');
 },m,m.exports);
 return m.exports;
}
const state=()=>JSON.stringify([...rows]);
async function rejectUnchanged(fn,pattern=/INTEGRATION_EVENT_CONFLICT/){const before=state();await assert.rejects(fn,pattern);assert.equal(state(),before,'no mutation on rejection');}

const ROOT='.';
const integrity=load('lib/integration/server/receiptIntegrity.ts');
const receiver=load('lib/integration/server/siteOrderPersistence.ts');
const producer=load('lib/integration/reverse-events.ts');
const e=fixture.forward,reverse=fixture.reverse;
const local='deliveries/'+reverse.entity_id;
(async()=>{
 failCommit=true;await rejectUnchanged(()=>receiver.consumeDflSiteOrderCreatedPersisted(e),/fixture unavailable/);failCommit=false;
 assert.equal((await receiver.consumeDflSiteOrderCreatedPersisted(e)).already_processed,false);
 assert.equal(rows.get(local).external_order_id,e.entity_id);
 const receiptKey='integration_inbox/'+encodeURIComponent(e.event_id);
 assert.equal(rows.get(receiptKey).event_fingerprint_v1,integrity.integrationEventFingerprint(e));
 const before=state();
 assert.equal((await receiver.consumeDflSiteOrderCreatedPersisted({...e,payload:Object.fromEntries(Object.entries(e.payload).reverse())})).already_processed,true);
 assert.equal(state(),before);
 await rejectUnchanged(()=>receiver.consumeDflSiteOrderCreatedPersisted({...e,payload:{...e.payload,observacao:'alterada'}}));
 const edit={...e,event_id:'evt-v1__order.updated__'+e.entity_id+'__edit',event_type:'order.updated',occurred_at:'2026-12-20T10:02:00.000Z',payload:{...e.payload,statusUpdatedAt:'2026-12-20T10:02:00.000Z',observacao:'Observação sintética',total:29,subtotal:23,originalTotal:29}};
 assert.equal((await receiver.consumeDflSiteOrderUpdatedPersisted(edit)).stale_ignored,false);
 assert.equal(rows.get(local).customer_charge,29);
 await rejectUnchanged(()=>receiver.consumeDflSiteOrderUpdatedPersisted({...edit,payload:{...edit.payload,total:30}}));
 const changedAcceptance={...edit,payload:{...edit.payload,acceptanceOnly:true,commercialAcceptedAt:edit.occurred_at}};
 await rejectUnchanged(()=>receiver.consumeDflSiteOrderUpdatedPersisted(changedAcceptance));
 const stale={...edit,event_id:edit.event_id+'-stale',occurred_at:'2026-12-20T10:01:00.000Z',payload:{...edit.payload,statusUpdatedAt:'2026-12-20T10:01:00.000Z',total:20}};
 assert.equal((await receiver.consumeDflSiteOrderUpdatedPersisted(stale)).stale_ignored,true);assert.equal(rows.get(local).customer_charge,29);
 // The actual Entregas builder emits the shared reverse payload. Address intentionally
 // absent in this isolated stop fixture; no real address or recipient is included.
 const delivery={...rows.get(local),id:reverse.entity_id,route_id:'route-fixture',address_string:'',stop_group_id:undefined,completed:false};
 const route={id:'route-fixture',name:'Rota sintética',started_at:'2026-12-20T10:04:00.000Z'};
 assert.deepEqual(producer.buildDflSiteTrackingEvent({eventType:'delivery.position_changed',delivery,route,routeDeliveries:[delivery],occurredAt:reverse.occurred_at,occurrenceId:'fixture'}),reverse);
 const cancel={...edit,event_id:edit.event_id+'-cancel',occurred_at:'2026-12-20T10:03:00.000Z',payload:{...edit.payload,status:'Cancelado',statusUpdatedAt:'2026-12-20T10:03:00.000Z'}};
 assert.equal((await receiver.consumeDflSiteOrderUpdatedPersisted(cancel)).stale_ignored,false);
 assert.equal(rows.get(local).site_order_status,'Cancelado');
 const reopen={...edit,event_id:edit.event_id+'-reopen',occurred_at:'2026-12-20T10:04:00.000Z',payload:{...edit.payload,statusUpdatedAt:'2026-12-20T10:04:00.000Z'}};
 assert.equal((await receiver.consumeDflSiteOrderUpdatedPersisted(reopen)).stale_ignored,true);
 assert.equal(rows.get(local).site_order_status,'Cancelado');
 const legacy={...rows.get(receiptKey)};delete legacy.event_fingerprint_v1;rows.set(receiptKey,legacy);
 assert.equal((await receiver.consumeDflSiteOrderCreatedPersisted(e)).already_processed,true);
 assert.equal(rows.get(receiptKey).event_fingerprint_v1,undefined);
 console.log('ONE Entregas forward persistence + reverse producer: create, replay, collision, edit, stale, cancellation, failed commit, legacy PASS (transaction doubles)');
})().catch(e=>{console.error(e);process.exitCode=1});
