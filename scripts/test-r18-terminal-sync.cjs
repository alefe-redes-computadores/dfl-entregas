'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),nodePath=require('node:path');
const DEL=Symbol('delete'),dbRows=new Map(),reads=[],analyticsTimes=new Map();
const merge=(old,patch)=>{const result={...old};for(const [k,v] of Object.entries(patch)){if(v===DEL)delete result[k];else result[k]=v;}return result;};
const snapshot=path=>({id:path.split('/').at(-1),ref:ref(path),exists:dbRows.has(path),updateTime:analyticsTimes.get(path),data:()=>dbRows.get(path)});
function ref(path){return {path,id:path.split('/').at(-1),get:async()=>snapshot(path),create:async data=>{if(dbRows.has(path))throw Object.assign(Error('exists'),{code:6});dbRows.set(path,data);},set:async(data,opts)=>dbRows.set(path,opts?.merge?merge(dbRows.get(path),data):data)};}
function query(path,filters=[],orders=[],limit=Infinity,cursor=[]){
 const obj={doc:id=>ref(path+'/'+id),where:(k,op,v)=>query(path,[...filters,[k,op,v]],orders,limit,cursor),orderBy:(k,d)=>query(path,filters,[...orders,[k,d]],limit,cursor),limit:n=>query(path,filters,orders,n,cursor),startAfter:(...xs)=>query(path,filters,orders,limit,xs),get:async()=>{
   reads.push({path,filters,orders,limit,cursor});
   const value=(row,k)=>k==='__name__'?row.id:row.data()[k];
   let rows=[...dbRows.keys()].filter(p=>p.startsWith(path+'/')&&p.slice(path.length+1).indexOf('/')===-1).map(snapshot);
   rows=rows.filter(r=>filters.every(([k,op,v])=>op==='=='?value(r,k)===v:op==='>='?value(r,k)>=v:value(r,k)>v));
   rows.sort((x,y)=>{for(const [k,d] of orders){const l=value(x,k),r=value(y,k);if(l!==r)return (l<r?-1:1)*(d==='desc'?-1:1);}return x.id.localeCompare(y.id);});
   if(cursor.length)rows=rows.filter(r=>{for(let i=0;i<cursor.length;i++){const v=value(r,orders[i][0]);if(v!==cursor[i])return v>cursor[i];}return false;});
   rows=rows.slice(0,limit);return {docs:rows,size:rows.length,empty:!rows.length};
 }};
 return obj;
}
const db={collection:query,getAll:async(...refs)=>refs.map(r=>snapshot(r.path)),runTransaction:async fn=>{
 const writes=[];let writing=false;
 const tx={get:async r=>{a(!writing,'read after write');return snapshot(r.path);},update:(r,d)=>{writing=true;writes.push([r.path,d,true]);},set:(r,d,o)=>{writing=true;writes.push([r.path,d,!!o?.merge]);}};
 const result=await fn(tx);for(const [p,d,m] of writes)dbRows.set(p,m?merge(dbRows.get(p),d):d);return result;
}};
const mods={};
function load(path,key){
 const source=fs.readFileSync(path,'utf8'),result=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 a.equal(result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
 const mod={exports:{}},req=n=>{
  if(n==='server-only')return {};
  if(n==='firebase-admin/firestore')return {FieldPath:{documentId:()=> '__name__'},FieldValue:{delete:()=>DEL}};
  if(n==='./admin'||n==='@/lib/integration/server/admin')return {adminDb:db};
  if(n==='../contracts')return {buildIntegrationEvent:x=>x,buildOutboxRecord:x=>({...x,status:'pending',attempts:0,created_at:x.occurred_at})};
  if(n==='./reverseConfig'||n==='@/lib/integration/server/reverseConfig')return {assertReverseRelayConfigured:()=>({targetUrl:'https://invalid.example/api',signingSecret:'fixture',timeoutMs:1000,lockMs:60000,maxAttempts:6,batchSize:20})};
  if(n==='./analyticsRevision')return mods.analytics;
  if(n==='./reverseOutboxRepository')return mods.outbox;
  if(n==='./reverseReconciler'||n==='@/lib/integration/server/reverseReconciler')return mods.rec;
  if(n==='./reverseRelay'||n==='@/lib/integration/server/reverseRelay')return mods.relay;
  const resolved=n.startsWith('@/')?nodePath.resolve(n.slice(2)):n.startsWith('.')?nodePath.resolve(nodePath.dirname(path),n):null;
  if(resolved){const file=resolved+'.ts';return mods[file]||load(file,file);}
  return require(n);
 };
 new Function('require','module','exports',result.outputText)(req,mod,mod.exports);mods[key]=mod.exports;return mod.exports;
}
const analytics=load('lib/integration/server/analyticsRevision.ts','analytics');
const rec=load('lib/integration/server/reverseReconciler.ts','rec');
const outbox=load('lib/integration/server/reverseOutboxRepository.ts','outbox');
const relay=load('lib/integration/server/reverseRelay.ts','relay');
const resolution=load('lib/integration/server/terminalSyncResolution.ts','resolution');
const now=new Date(Date.now()-5000).toISOString(),old=new Date(Date.now()-3*3600000).toISOString();
const base={source_system:'dfl_site',external_order_id:'site_fixture',fulfillment_mode:'delivery',route_id:'',site_order_status:'Em Produção'};
const put=(id,data)=>dbRows.set('deliveries/'+id,{...base,...data,external_order_id:'site_'+id});
const row=id=>dbRows.get('deliveries/'+id);
const records=()=>[...dbRows.entries()].filter(([k])=>k.startsWith('integration_outbox/')).map(([k,v])=>v);
(async()=>{
 // C17: existing physical-address canonicalizer, not a second grouping model.
 const stopItems=[
   {id:'first-cancel',data:{route_id:'r',order_index:0,source_system:'dfl_site',site_order_status:'Cancelado',address_string:'Rua Cancelada, 1'}},
   {id:'pickup',data:{route_id:'r',order_index:1,fulfillment_mode:'pickup',address_string:'Rua Retirada, 2'}},
   {id:'prior',data:{route_id:'r',order_index:2,completed:true,address_string:'Rua Anterior, 3'}},
   {id:'site-order',data:{route_id:'r',order_index:'3',source_system:'dfl_site',address_string:'Rua Sintética, 10',stop_group_id:'distinct-a'}},
   {id:'manual-order',data:{route_id:'r',order_index:4,address_string:'Rua Sintética, 10',stop_group_id:'distinct-b'}},
   {id:'following',data:{route_id:'r',order_index:5,address_string:'Rua Seguinte, 20'}},
 ];
 const physical=rec.groupReverseRouteStops(stopItems);
 a.equal(physical.length,3);
 a.equal(physical[0].pending.length,0);
 a.deepEqual(physical[1].pending.map(x=>x.id),['site-order','manual-order']);
 a.equal(physical[2].pending[0].id,'following');
 put('fresh',{completed:true,completed_at:now,site_completion_sync_pending:true,operational_completion_source:'dfl_entregas',route_id:'not-read-for-terminal'});
 put('historical',{completed:true,completed_at:old});
 put('site_origin',{completed:true,completed_at:now,operational_completion_source:'dfl_site'});
 put('cancelled',{completed:true,completed_at:now,site_order_status:'Cancelado'});
 put('kitchen',{completed:false,preparation_started_at:old,preparation_ready_at:now});
 const r=await rec.reconcileReverseTrackingOutbox({tracking:true,recovery:false,analytics:false});
 a.equal(r.terminalEventIds.length,2);
 a.equal(r.terminalPendingRead,1);
 a.equal(r.terminalLegacyRead,4);
 a.equal(r.routesRead,0);
 const complete=records().filter(x=>x.event_type==='delivery.completed');
 a.equal(complete.length,2);
 const fresh=complete.find(x=>x.entity_id==='fresh'),historical=complete.find(x=>x.entity_id==='historical');
 a.equal(fresh.payload.recoveryReplay,undefined);
 a.equal(historical.payload.recoveryReplay,true);
 a.equal(records().filter(x=>x.event_type==='delivery.kitchen_preparing').length,1);
 a.equal(records().filter(x=>x.event_type==='delivery.kitchen_ready').length,1);
 a(dbRows.get('integration_checkpoints/reverse_terminal_r18').completed_at);
 a.equal(reads.filter(x=>x.path==='deliveries').every(x=>x.limit<=40),true);
 const r2=await rec.reconcileReverseTrackingOutbox({tracking:true,recovery:false,analytics:false});
 a.equal(r2.terminalEventIds[0],fresh.event_id);a.equal(r2.terminalLegacyRead,0);
 const ready=records().find(x=>x.event_type==='delivery.kitchen_ready');
 a.equal((await outbox.claimReverseOutboxByEventId({eventId:ready.event_id,workerId:'test',lockMs:60000})).kind,'claimed');
 let allow=false,calls=0;
 const original=global.fetch;
 global.fetch=async()=>{calls++;return new Response(JSON.stringify({ok:true,accepted:true,terminal_confirmed:allow}),{status:201,headers:{'content-type':'application/json'}});};
 try{
  const bad=await relay.drainReverseIntegrationEventIds([fresh.event_id]);a.equal(bad.ok,false);a.equal(row('fresh').site_completion_sync_pending,true);
  allow=true;
  const automatic=await relay.drainReverseIntegrationEventIds([fresh.event_id],{respectBackoff:true,recoverTerminalObligation:true});
  a.equal(automatic.ok,false);a.equal(calls,1,'automatic lane must respect backoff');
  a.equal(row('fresh').site_completion_sync_pending,true);
  const good=await relay.drainReverseIntegrationEventIds([fresh.event_id]);a.equal(good.ok,true);a.equal(row('fresh').site_completion_sync_pending,false);
  a(Date.parse(row('fresh').updated_at)>Date.parse(now),'ACK advances incremental revision');
  dbRows.set('deliveries/fresh',{...row('fresh'),site_completion_sync_pending:true});
  const repaired=await resolution.resolveTerminalSync('fresh',now);a.equal(repaired.status,'resolved');a.equal(row('fresh').site_completion_sync_pending,false);a.equal(calls,2,'recover existing exact ACK without sending');
  a.equal((await resolution.resolveTerminalSync('fresh',old)).status,'changed');
  dbRows.set('deliveries/fresh',{...row('fresh'),site_completion_sync_pending:true});
  const automaticRepair=await relay.drainReverseIntegrationEventIds([fresh.event_id],{respectBackoff:true,recoverTerminalObligation:true});a.equal(automaticRepair.alreadySent,1);a.equal(row('fresh').site_completion_sync_pending,false);a.equal(calls,2,'automatic recovery never replays an acknowledged terminal event');
  const dup=await relay.drainReverseIntegrationEventIds([fresh.event_id]);a.equal(dup.alreadySent,1);a.equal(calls,2);
  a.equal((await relay.drainReverseIntegrationEventIds([historical.event_id])).ok,true);
 }finally{global.fetch=original;}
 put('newer',{completed:true,completed_at:now,site_completion_sync_pending:true,operational_completion_source:'dfl_entregas'});
 const direct=await rec.reconcileReverseTrackingOutbox({tracking:true,recovery:false,analytics:false,deliveryId:'newer'});
 const terminal=direct.eventIds.find(x=>x.includes('delivery.completed'));
 a.equal((await outbox.claimReverseOutboxByEventId({eventId:terminal,workerId:'wrong-revision',lockMs:60000,expectedTerminal:{deliveryId:'newer',completedAt:old}})).kind,'not_claimed');
 const claim=await outbox.claimReverseOutboxByEventId({eventId:terminal,workerId:'test-newer',lockMs:60000,expectedTerminal:{deliveryId:'newer',completedAt:now}});
 a.equal(claim.kind,'claimed');dbRows.set('deliveries/newer',{...row('newer'),completed_at:new Date().toISOString()});
 a.equal(await outbox.markReverseOutboxSent(claim.item.refId,claim.item),true);
 a.equal(row('newer').site_completion_sync_pending,true,'old ACK cannot clear new obligation');
 for(const [id,startedAt,historical] of [['fresh_route',now,false],['old_route',old,true]]){
  dbRows.set('routes/'+id,{status:'aberta',started_at:startedAt});
  put(id,{completed:false,route_id:id});
  const result=await rec.reconcileReverseTrackingOutbox({tracking:true,recovery:false,analytics:false,routeId:id});
  const dispatch=records().find(x=>x.entity_id===id&&x.event_type==='delivery.out_for_delivery');
  a(dispatch.event_id.includes('__dispatch-r18-'));a.equal(Boolean(dispatch.payload.recoveryReplay),historical);
  a(result.eventIds.includes(dispatch.event_id));
  const again=await rec.reconcileReverseTrackingOutbox({tracking:true,recovery:false,analytics:false,routeId:id});a(again.eventIds.includes(dispatch.event_id));
 }
 // Real route movement: the prior stop completion advances next_stop,
 // not the immutable dispatch timestamp or the next delivery's old clock.
 dbRows.set('routes/next_clock',{status:'aberta',started_at:old});
 put('stop_a',{completed:true,completed_at:now,route_id:'next_clock',order_index:1,operational_completion_source:'dfl_entregas'});
 put('stop_b',{completed:false,route_id:'next_clock',order_index:2,updated_at:old});
 put('stop_c',{completed:false,route_id:'next_clock',order_index:3,updated_at:old});
 await rec.reconcileReverseTrackingOutbox({tracking:true,recovery:false,analytics:false,routeId:'next_clock'});
 const next=records().find(x=>x.entity_id==='stop_b'&&x.event_type==='delivery.next_stop');
 const position=records().find(x=>x.entity_id==='stop_c'&&x.event_type==='delivery.position_changed');
 const dispatch=records().find(x=>x.entity_id==='stop_b'&&x.event_type==='delivery.out_for_delivery');
 a.equal(next.occurred_at,now);a.equal(next.payload.previousStopCompleted,true);
 a.equal(position.occurred_at,now);a.equal(dispatch.occurred_at,old);
 // An exhausted terminal obligation is not abandoned, but the worker must
 // respect cooldown, exact physical proof, and the scope of the recovery.
 const recoveryOptions={workerId:'terminal-recovery',lockMs:60000,recoverTerminalObligation:true};
 const exhaustedAt=new Date(Date.now()-61*60000).toISOString();
 const exhausted={...fresh,status:'dead_letter',attempts:6,updated_at:exhaustedAt};
 const deadId=fresh.event_id,deadPath='integration_outbox/'+encodeURIComponent(deadId);
 dbRows.set(deadPath,exhausted);
 dbRows.set('deliveries/fresh',{...row('fresh'),site_completion_sync_pending:true});
 a.equal((await outbox.claimReverseOutboxByEventId({...recoveryOptions,eventId:deadId})).kind,'claimed');
 dbRows.set(deadPath,{...exhausted,updated_at:now});
 a.equal((await outbox.claimReverseOutboxByEventId({...recoveryOptions,eventId:deadId})).kind,'not_claimed');
 dbRows.set(deadPath,exhausted);
 dbRows.set('deliveries/fresh',{...row('fresh'),completed_at:new Date().toISOString()});
 a.equal((await outbox.claimReverseOutboxByEventId({...recoveryOptions,eventId:deadId})).kind,'not_claimed');
 dbRows.set('deliveries/fresh',{...row('fresh'),completed_at:now,site_order_status:'Cancelado'});
 a.equal((await outbox.claimReverseOutboxByEventId({...recoveryOptions,eventId:deadId})).kind,'not_claimed');
 dbRows.set('deliveries/fresh',{...row('fresh'),site_order_status:'Em Produção',operational_completion_source:'dfl_site'});
 a.equal((await outbox.claimReverseOutboxByEventId({...recoveryOptions,eventId:deadId})).kind,'not_claimed');
 dbRows.set(deadPath,{...exhausted,payload:{...exhausted.payload,recoveryReplay:true}});
 dbRows.set('deliveries/fresh',{...row('fresh'),operational_completion_source:'dfl_entregas'});
 a.equal((await outbox.claimReverseOutboxByEventId({...recoveryOptions,eventId:deadId})).kind,'not_claimed');
 dbRows.set(deadPath,{...exhausted,status:'failed',next_attempt_at:new Date(Date.now()+60000).toISOString()});
 a.equal((await outbox.claimReverseOutboxByEventId({...recoveryOptions,eventId:deadId})).kind,'not_claimed');
 a.equal(resolution.exactTerminalAck({...fresh,status:'sent',processed_at:now},'fresh',{...row('fresh'),external_order_id:'wrong'},fresh.event_id),false);
 console.log('R18 ENTREGAS — actual reconciler, stable completion IDs, kitchen allowlist, bounded cursor, strict ACK, durable pending and scoped dead-letter recovery OK');
 // Analytics native: source revision, creation allowed ONLY for current fenced native events.
 const nativeId='analytics_native_fixture',nativePath='deliveries/'+nativeId;
 const stamp={seconds:1765000000,nanoseconds:123456789};
 analyticsTimes.set(nativePath,stamp);
 dbRows.set(nativePath,{completed:false,created_at:old,updated_at:now,source_system:'manual',value:41.99,customer_charge:41.99,payment_method:'pix',origin:'manual',analytics_sync_pending:true});
 const pending=await rec.reconcileReverseTrackingOutbox({tracking:false,recovery:false,analytics:true});
 a.equal(pending.analyticsEventIds.length,1);a.equal(row(nativeId).analytics_sync_pending,true);
 const ae=records().find(x=>x.event_id===pending.analyticsEventIds[0]);
 a.equal(ae.event_type,'delivery.created');a.equal(ae.payload.analyticsSourceRevision,analytics.analyticsSnapshotRevision(stamp));
 const aePath='integration_outbox/'+encodeURIComponent(ae.event_id);
 const legacy={...ae,event_id:'legacy-analytics',payload:{...ae.payload}};delete legacy.payload.analyticsSourceRevision;
 dbRows.set('integration_outbox/legacy-analytics',legacy);
 a.equal((await outbox.claimReverseOutboxByEventId({eventId:legacy.event_id,workerId:'legacy',lockMs:60000})).kind,'not_claimed');
 const savedFetch=global.fetch;
 let correct=false;
 global.fetch=async()=>new Response(JSON.stringify({ok:true,accepted:true,analytics_ack:correct,analytics_source_revision:ae.payload.analyticsSourceRevision}),{status:201,headers:{'content-type':'application/json','x-dfl-event-id':ae.event_id}});
 try{
  a.equal((await relay.drainReverseIntegrationEventIds([ae.event_id])).ok,false);
  a.equal(row(nativeId).analytics_sync_pending,true);
  correct=true;
  a.equal((await relay.drainReverseIntegrationEventIds([ae.event_id])).ok,true);
  a.equal(row(nativeId).analytics_sync_pending,false);
  a.equal(dbRows.get(aePath).analytics_ack_source_revision,ae.payload.analyticsSourceRevision);
 }finally{global.fetch=savedFetch;}
 // New source revision while an older ACK is in flight must preserve the obligation.
 dbRows.set(nativePath,{...row(nativeId),analytics_sync_pending:true,completed:true,completed_at:now});
 analyticsTimes.set(nativePath,{...stamp,nanoseconds:123456790});
 const newer=await rec.reconcileReverseTrackingOutbox({tracking:false,recovery:false,analytics:true});
 const event2=records().find(x=>x.event_id===newer.analyticsEventIds[0]);
 const lease=await outbox.claimReverseOutboxByEventId({eventId:event2.event_id,workerId:'analytics-race',lockMs:60000});
 a.equal(lease.kind,'claimed');
 a.equal(await outbox.markReverseOutboxSent(lease.item.refId,lease.item),false);
 analyticsTimes.set(nativePath,{...stamp,nanoseconds:123456791});
 a.equal(await outbox.markReverseOutboxSent(lease.item.refId,lease.item,{eventId:event2.event_id,revision:event2.payload.analyticsSourceRevision}),true);
 a.equal(row(nativeId).analytics_sync_pending,true);
 console.log('ANALYTICS R1 ENTREGAS — pending until exact ACK, legacy refused and concurrent source preserved PASS (synthetic DB)');
 {
 const route=load('app/api/integration/analytics-recovery/route.ts','analyticsRoute');
 const outside='analytics_external_pending',outsidePath='deliveries/'+outside;
 analyticsTimes.set(outsidePath,stamp);dbRows.set(outsidePath,{...row(nativeId),analytics_sync_pending:true});
 const env=process.env.DFL_REVERSE_WORKER_SECRET;process.env.DFL_REVERSE_WORKER_SECRET='synthetic-worker-only';
 const req=(ids,auth='synthetic-worker-only')=>new Request('https://invalid.example/api/integration/analytics-recovery',{method:'POST',headers:{authorization:'Bearer '+auth},body:JSON.stringify({ids})});
 const oldFetch=global.fetch;let calls=0;
 global.fetch=async(_url,options)=>{
  calls++;const event=JSON.parse(options.body);a.equal(event.entity_id,nativeId);a.equal(event.payload.analyticsNativeDelivery,true);
  return new Response(JSON.stringify({ok:true,accepted:true,analytics_ack:true,analytics_source_revision:event.payload.analyticsSourceRevision}),{status:201,headers:{'content-type':'application/json','x-dfl-event-id':event.event_id}});
 };
 try{
  const before=JSON.stringify([...dbRows]);
  a.equal((await route.POST(req([nativeId],'bad'))).status,401);
  a.equal((await route.POST(req([nativeId,nativeId]))).status,400);
  a.equal((await route.POST(req(Array.from({length:21},(_,i)=>'x'+i)))).status,400);
  a.equal((await route.POST(req(['unknown']))).status,503);
  a.equal(JSON.stringify([...dbRows]),before);
  await a.rejects(rec.reconcileReverseTrackingOutbox({analyticsDeliveryIds:[nativeId]}),/ANALYTICS_DIRECTED_SCOPE_INVALID/);
  const commercialBefore=JSON.stringify(records().filter(e=>!e.payload?.analyticsNativeDelivery));
  const outsideBefore=JSON.stringify(row(outside));
  const result=await route.POST(req([nativeId]));a.equal(result.status,200);
  a.equal((await result.json()).ok,true);a.equal(calls,1);a.equal(row(nativeId).analytics_sync_pending,false);
  a.equal(JSON.stringify(row(outside)),outsideBefore);a.equal(JSON.stringify(records().filter(e=>!e.payload?.analyticsNativeDelivery)),commercialBefore);
  a.equal((await route.POST(req([nativeId]))).status,200);a.equal(calls,1);
 }finally{global.fetch=oldFetch;if(env===undefined)delete process.env.DFL_REVERSE_WORKER_SECRET;else process.env.DFL_REVERSE_WORKER_SECRET=env;}
 const reconciledLegacy={...legacy,status:'reconciled'};
 dbRows.set('integration_outbox/legacy-analytics',reconciledLegacy);
 const archivedClaim=await outbox.claimReverseOutboxByEventId({eventId:legacy.event_id,workerId:'archive',lockMs:60000,allowDeadLetter:true});
 a.equal(archivedClaim.kind,'not_claimed');a.equal(archivedClaim.state.status,'reconciled');
 a.equal(dbRows.get('integration_outbox/legacy-analytics').status,'reconciled');
 console.log('HISTORICAL ANALYTICS — reconciled is never sent or claimable PASS');
 const superseded={...legacy,status:'superseded',event_type:'delivery.next_stop',payload:{externalOrderSource:'dfl_site',externalOrderId:'old-site-order',deliveryId:'old-delivery'}};
 dbRows.set('integration_outbox/legacy-analytics',superseded);
 const staleClaim=await outbox.claimReverseOutboxByEventId({eventId:legacy.event_id,workerId:'archive',lockMs:60000,allowDeadLetter:true});
 a.equal(staleClaim.kind,'not_claimed');a.equal(staleClaim.state.status,'superseded');
 a.equal(dbRows.get('integration_outbox/legacy-analytics').status,'superseded');
 console.log('COMMERCIAL HISTORY — superseded distinct from sent and reconciled; manual retry denied PASS');
 // R24: source Site finalization, exact inbound receipt. No reverse event or
 // financial mutation, and abandoned nonfinancial logistics are not re-sent.
 const originId='site-terminal-r24', eventId='inbound-site-terminal-r24';
 put(originId,{completed:true,completed_at:now,operational_completion_source:'dfl_site',site_order_status:'Finalizado',site_completion_sync_pending:true,is_paid:false,
   site_order_timeline:[{event_id:eventId,status:'Finalizado',occurred_at:now}]});
 const blocked=await resolution.resolveTerminalSync(originId,now);
 a.equal(blocked.status,'blocked');a.equal(row(originId).site_completion_sync_pending,true);
 const receiptPath='integration_inbox/'+encodeURIComponent(eventId);
 const receipt={event_id:eventId,event_type:'order.updated',source_system:'dfl_site',entity_type:'order',entity_id:'site_'+originId,local_entity_type:'delivery',local_entity_id:originId,status:'processed',processing_outcome:'applied',incoming_event_at:now,processed_at:now};
 dbRows.set(receiptPath,{...receipt,pending_reason:'RETURN_OPEN'});
 a.equal((await resolution.resolveTerminalSync(originId,now)).status,'blocked');
 dbRows.set(receiptPath,{...receipt,entity_id:'other'});
 a.equal((await resolution.resolveTerminalSync(originId,now)).status,'blocked');
 dbRows.set(receiptPath,receipt);
 const recordCount=records().length;
 a.equal((await resolution.resolveTerminalSync(originId,now)).status,'resolved');
 a.equal(row(originId).site_completion_sync_pending,false);a.equal(row(originId).is_paid,false);
 a.equal(row(originId).completed_at,now);a.equal(records().length,recordCount);
 a.equal((await resolution.resolveTerminalSync(originId,now)).status,'resolved');
 const obsoleteId='obsolete-terminal-r24';
 const obsolete={event_id:obsoleteId,event_type:'delivery.completed',source_system:'dfl_entregas',entity_id:originId,status:'dead_letter',attempts:6,updated_at:old,occurred_at:now,
   payload:{externalOrderSource:'dfl_site',externalOrderId:'site_'+originId,deliveryId:originId,completedAt:now}};
 dbRows.set('integration_outbox/'+obsoleteId,obsolete);
 const obsoleteClaim=await outbox.claimReverseOutboxByEventId({eventId:obsoleteId,workerId:'r24',lockMs:60000,allowDeadLetter:true});
 a.equal(obsoleteClaim.kind,'not_claimed');a.equal(obsoleteClaim.state.status,'superseded');
 a.equal(dbRows.get('integration_outbox/'+obsoleteId).attempts,6);
 a.equal(dbRows.get('integration_outbox/'+obsoleteId).processed_at,undefined,'disposição não é ACK');
 const abandonedId='sweep-terminal-r24';
 const futureId='future-terminal-r24';
 const financialId='sweep-financial-r24';
 dbRows.set('integration_outbox/'+abandonedId,{...obsolete,event_id:abandonedId});
 dbRows.set('integration_outbox/'+futureId,{...obsolete,event_id:futureId,occurred_at:new Date(Date.parse(now)+60000).toISOString()});
 dbRows.set('integration_outbox/'+financialId,{...obsolete,event_id:financialId,event_type:'delivery.payment_confirmed'});
 const sweep=await outbox.retireProvenSiteTerminalDeadLetters(20);
 a.equal(sweep.superseded,1);
 a.equal(dbRows.get('integration_outbox/'+abandonedId).status,'superseded');
 a.equal(dbRows.get('integration_outbox/'+abandonedId).attempts,6);
 a.equal(dbRows.get('integration_outbox/'+futureId).status,'dead_letter');
 a.equal(dbRows.get('integration_outbox/'+financialId).status,'dead_letter');
 a.equal((await outbox.retireProvenSiteTerminalDeadLetters()).superseded,0);
 const pixId='pix-r24';
 dbRows.set('integration_outbox/'+pixId,{...obsolete,event_id:pixId,event_type:'delivery.payment_confirmed',status:'pending'});
 a.equal((await outbox.claimReverseOutboxByEventId({eventId:pixId,workerId:'r24',lockMs:60000})).kind,'claimed','Pix não sofre supressão logística');
 console.log('R24 — exact Site receipt, pending/cross-order refused, no financial mutation, obsolete event not sent PASS');

 // Exercise the actual directed reconciler on the same physical stop set.
 dbRows.set('routes/r',{status:'na_rua',started_at:now,updated_at:now});
 for(const item of stopItems)dbRows.set('deliveries/'+item.id,{...item.data,external_order_id:item.data.source_system==='dfl_site'?'site_'+item.id:undefined,completed:item.data.completed===true,updated_at:now});
 await rec.reconcileReverseTrackingOutbox({tracking:true,recovery:false,analytics:false,routeId:'r'});
 const next=records().find(x=>x.entity_id==='site-order'&&x.event_type==='delivery.next_stop');
 a(next);a.equal(next.payload.stopsAhead,0);a.equal(next.payload.totalStops,3);a.equal(next.payload.previousStopCompleted,true);
 a.equal(next.payload.stopGroupId,'distinct-a','wire identity preserved');
 dbRows.set('deliveries/following',{...row('following'),order_index:2.5,updated_at:new Date().toISOString()});
 await rec.reconcileReverseTrackingOutbox({tracking:true,recovery:false,analytics:false,routeId:'r'});
 const changed=records().find(x=>x.entity_id==='site-order'&&x.event_type==='delivery.position_changed');
 a(changed);a.equal(changed.payload.stopsAhead,1);a.equal(changed.payload.nextStop,false);
 console.log('ONE C17 — directed real reconciliation uses physical stops, skips pickup/cancelled, and projects reorder PASS (synthetic DB)');
 console.log('ANALYTICS R1 SERVER — existing worker auth, exact pending IDs, no global drain, no unrelated or commercial changes, repeat safe PASS (synthetic DB)');
 }
})().catch(e=>{console.error(e);process.exitCode=1});
