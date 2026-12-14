'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
function load(p){const m={exports:{}};new Function('module','exports',ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports);return m.exports;}
const h=load('lib/operation/live-health.ts'),m=load('lib/operation/message-history.ts');
(async()=>{
 let now=Date.parse('2026-12-09T12:00:00Z'),calls=0,fail=false,failed=2;
 const raw=()=>({ok:true,scope:'reverse_queue_only',checkedAt:new Date(now).toISOString(),reverseOutbox:{pending:2,processing:1,failed,dead_letter:0}});
 const read=h.createHealthReader(async()=>{calls++;if(fail)throw Error('offline');return raw();},()=>now);
 const first=read.refresh(),second=read.refresh();assert.strictEqual(first,second);await first;assert.equal(calls,1);
 let rows=h.projectHealth(h.queueEvidence(read.getSnapshot().queue),now);assert.equal(rows.length,8);
 assert.equal(rows.find(r=>r.id==='integration').state,'attention');assert(rows.filter(r=>r.id!=='integration').every(r=>r.state==='unknown'));
 assert.equal(h.healthSummary(rows).tone,'amber');
 await read.refresh();assert.equal(calls,1,'fresh TTL');
 now+=h.HEALTH_TTL_MS;rows=h.projectHealth(h.queueEvidence(read.getSnapshot().queue),now);assert.equal(rows.find(r=>r.id==='integration').state,'stale');
 await read.refresh();assert.equal(read.getHistory().length,1);assert.equal(read.getHistory()[0].changes.length,1,'same material observation dedup');
 fail=true;now+=h.HEALTH_TTL_MS;await read.refresh();assert(read.getSnapshot().error);const before=calls;await read.refresh();assert.equal(calls,before,'backoff');
 assert(h.projectHealth(h.queueEvidence(read.getSnapshot().queue),now,false,true).every(r=>r.state==='unknown'));
 read.setOffline(true);now+=h.HEALTH_RETRY_MS;await read.refresh();assert.equal(calls,before,'no offline reads');
 read.setOffline(false);fail=false;failed=0;await read.refresh();assert(read.getHistory()[0].endedAt!==null);assert.equal(h.healthSummary(h.projectHealth(h.queueEvidence(read.getSnapshot().queue),now)).tone,'neutral');
 const closed=read.getHistory();assert.equal(h.reconcileQueueEpisode(closed,{...read.getSnapshot().queue,observedAt:closed[0].startedAt,failed:3}).length,1,'old evidence cannot reopen a closed episode');
 // Existing diagnostic can provide the same valid observation with zero extra reads.
 let nowShared=now,sharedCalls=0,rejectRead;
 const shared=h.createHealthReader(()=>{sharedCalls++;return new Promise((_resolve,reject)=>{rejectRead=reject;});},()=>nowShared);
 const sharedRaw=()=>({ok:true,scope:'reverse_queue_only',checkedAt:new Date(nowShared).toISOString(),reverseOutbox:{pending:3,processing:1,failed:0,dead_letter:0}});
 assert(shared.acceptObservation(sharedRaw()));await shared.refresh();assert.equal(sharedCalls,0);
 assert.equal(shared.acceptObservation(sharedRaw()),false,'same timestamp does not refresh validity');
 nowShared+=h.HEALTH_TTL_MS;
 const pendingRead=shared.refresh();await Promise.resolve();assert.equal(sharedCalls,1);
 nowShared+=10;assert(shared.acceptObservation(sharedRaw()));rejectRead(Error('older request failed'));await pendingRead;
 assert.equal(shared.getSnapshot().error,false,'older failure cannot invalidate newer observation');
 assert.equal(shared.getSnapshot().queue.observedAt,nowShared);assert.equal(shared.getSnapshot().busy,false);
 assert.equal(shared.acceptObservation({...sharedRaw(),scope:'unrelated'}),false);
 assert.equal(shared.acceptObservation({...sharedRaw(),checkedAt:new Date(nowShared-100).toISOString()}),false);
 const evidence=h.HEALTH_DIMENSIONS.map(([id])=>({id,state:'operational',observedAt:now,validUntil:now+1000,detail:'Synthetic evidence'}));
 assert.equal(h.healthSummary(h.projectHealth(evidence,now)).tone,'green');
 assert.equal(h.healthSummary(h.projectHealth(evidence.map(e=>({...e,state:'disabled'})),now)).tone,'neutral');
 const backup=evidence.map(e=>e.id==='backup'?{...e,state:'attention'}:e);
 assert.equal(h.healthSummary(h.projectHealth(backup,now)).title,'Proteção requer atenção');
 assert.equal(h.projectHealth(backup,now).find(r=>r.id==='orders').state,'operational');
 assert(h.projectHealth(evidence,now,true).every(r=>r.state==='unknown'));
 assert.equal(h.parseQueueObservation({...raw(),reverseOutbox:{pending:0,processing:0,failed:-1,dead_letter:0}},now),null);
 assert.equal(h.parseQueueObservation({...raw(),checkedAt:new Date(now-500000).toISOString()},now),null);
 const legacy={ok:true,checkedAt:new Date(now).toISOString(),gates:{manualEnabled:true,manualActivationValid:true,manualSiteTargetConfigured:true,reverseRelayEnabled:true,reverseRelayConfigured:true},reverseOutbox:{pending:2,processing:1,failed:0,dead_letter:0},issues:[],delivery:null,providerAudit:null,note:'Consulta somente leitura. Um evento sent na ponte não confirma envio nem entrega no WhatsApp.'};
 assert(h.parseHealthResponse(legacy,now));assert.equal(h.parseQueueObservation(legacy,now),null);
 for(const invalid of [{...legacy,scope:'wrong'},{...legacy,gates:{}},{...legacy,delivery:{}},{...legacy,reverseOutbox:{pending:0}},{...legacy,checkedAt:new Date(now-500000).toISOString()}])assert.equal(h.parseHealthResponse(invalid,now),null);
 const legacyReader=h.createHealthReader(async()=>legacy,()=>now);await legacyReader.refresh();assert.equal(legacyReader.getSnapshot().error,false);assert.equal(legacyReader.getSnapshot().queue.pending,2);
 assert.equal(h.projectHealth(h.queueEvidence(legacyReader.getSnapshot().queue),now).filter(r=>r.state==='unknown').length,7);
 const row={eventType:'order.created',state:'sent',fingerprint:'a'.repeat(16),createdAt:new Date(now).toISOString(),sentAt:new Date(now).toISOString(),providerAccepted:true,failureCode:null};
 const audit={status:'ok',checkedAt:row.createdAt,records:[row,row,{...row,fingerprint:'b'.repeat(16),providerAccepted:false},{...row,fingerprint:'c'.repeat(16),state:'pending',providerAccepted:false}],sampleLimited:false,customerDeliveryVerified:false};
 const messages=m.projectMessageHistory(audit),counts=m.messageCounts(messages);assert.equal(messages.length,3);assert.equal(counts.accepted,1);assert.equal(counts.uncertain,1);assert.equal(counts.queued,1);assert.equal(counts.delivered,0);assert.equal(counts.read,0);
 const coverage=m.messageCoverageCounts(messages);assert.equal(coverage.accepted,1);assert.equal(coverage.delivered,null);assert.equal(coverage.read,null);assert.equal(coverage.requested,null);assert.equal(coverage.failed,null);
 const days=[{...messages[0],queuedAt:'2026-12-09T02:59:00Z'},{...messages[1],queuedAt:'2026-12-09T03:00:00Z'},{...messages[2],queuedAt:null}];
 assert.equal(m.messageDay(days[0].queuedAt),'2026-12-08');assert.equal(m.messageDay(days[1].queuedAt),'2026-12-09');
 assert.equal(m.filterMessagePeriod(days,'today','2026-12-09').length,1);
 assert.equal(m.filterMessagePeriod(days,'earlier','2026-12-09').length,1);
 assert.equal(m.filterMessagePeriod(days,'undated','2026-12-09').length,1);
 assert.deepEqual(m.groupedMessageHistory(days).map(([day])=>day),['2026-12-09','2026-12-08','undated']);
 const conflict=m.projectMessageHistory({...audit,records:[row,{...row,state:'pending',providerAccepted:false}]});assert.equal(conflict.length,1);assert.equal(conflict[0].state,'uncertain');
 assert.equal(m.messageState({...row,state:'suppressed',providerAccepted:false}),'suppressed');
 assert.equal(m.messageState({...row,state:'dead_letter',providerAccepted:false}),'uncertain');
 assert.equal(m.orderConsent({source_system:'dfl_site',site_contact_consent:false,notify_whatsapp:true,manual_messaging_opt_in_v1:true}),'Não autorizado pelo Site');
 assert.equal(m.orderAuditKind({id:'short',origin:'loja'}),'unsupported');
 assert.equal(m.orderAuditKind({id:'dfl-123456789012',origin:'loja'}),'manual');
 const policy=load('lib/integration/messagingAuditPolicyR75.ts'),id='dfl-123456789012';
 assert(policy.parseOrderAudit({ok:true,scope:'order_audit_only',deliveryId:id,providerAudit:audit},id));
 assert.equal(policy.parseOrderAudit({ok:true,scope:'order_audit_only',deliveryId:'different',providerAudit:audit},id),null);

 // R2: reverse relay identity is scoped to both real delivery and Site order IDs.
 const relayId='dfl-delivery-synthetic',siteId='site-order-synthetic';
 const trace={eventId:'event-1',eventType:'delivery.completed',status:'sent',occurredAt:'2026-12-09T12:00:00Z',processedAt:'2026-12-09T12:01:00Z'};
 const relay={ok:true,readOnly:true,whatsappVerified:false,diagnosticScope:'entregas_to_site_only',delivery:{id:relayId,siteOrderId:siteId},sample:{incomplete:false},events:[trace,trace,{...trace,eventId:'event-2',status:'pending',processedAt:null}]};
 const projected=m.parseRelayHistory(relay,relayId,siteId);
 assert.equal(projected.rows.length,2,'identical event copies do not produce repeated rows');
 assert.equal(projected.rows[0].state,'Aceite do Site');
 assert.equal(projected.rows[0].processedAt,trace.processedAt);
 assert.equal(projected.rows[1].state,'Pendente na ponte');
 const conflicting=m.parseRelayHistory({...relay,events:[trace,{...trace,status:'pending'},trace]},relayId,siteId);
 assert.equal(conflicting.rows.length,1);assert.equal(conflicting.rows[0].conflict,true);assert.equal(conflicting.rows[0].state,'Evidências conflitantes');assert.equal(conflicting.rows[0].processedAt,null);
 const equivalent=m.parseRelayHistory({...relay,events:[trace,{...trace,occurredAt:'2026-12-09T09:00:00-03:00'}]},relayId,siteId);
 assert.equal(equivalent.rows.length,1);assert.equal(equivalent.rows[0].conflict,false);
 assert.equal(m.parseRelayHistory(relay,relayId,'other-site-order'),null);
 assert.equal(m.parseRelayHistory(relay,'other-delivery',siteId),null);
 assert.equal(m.parseRelayHistory({...relay,whatsappVerified:true},relayId,siteId),null);
 assert.equal(m.parseRelayHistory({...relay,events:[{...trace,eventId:''}]},relayId,siteId),null);
 assert.equal(m.parseRelayHistory({...relay,events:[{...trace,occurredAt:'2026-12-09T12:00:00'}]},relayId,siteId).rows[0].at,null);
 assert.equal(m.parseRelayHistory({...relay,events:[{...trace,eventType:'constructor'}]},relayId,siteId).rows[0].event,'Evento logístico');
 console.log('LH R2 relay: dual identity, deduplication, conflict and separate chronology PASS');

 // Shared Site v1: synthetic receipt, strict schema, independent freshness and scope.
 const evidenceAt=now-1000,unknown={state:'unknown',observedAt:null,validUntil:null,failures:0,successes:0,incidentOpen:false,confirmation:'none'};
 const good={state:'operational',observedAt:evidenceAt,validUntil:evidenceAt+600000,failures:0,successes:1,incidentOpen:false,confirmation:'none'};
 const siteReceipt={ok:true,contract:'dfl.live-health.read',version:1,source:'dfl-site-materialized',checkedAt:now,snapshot:{contract:'dfl.live-health',version:1,services:{server:good,orders:unknown,whatsapp:good,database:unknown,workers:good,sync:good,backups:good}},history:[{scope:'whatsapp',kind:'opened',at:evidenceAt},{scope:'whatsapp',kind:'opened',at:evidenceAt},{scope:'whatsapp',kind:'recovered',at:now}]};
 const parsedSite=h.parseSiteReceipt(siteReceipt,now);assert(parsedSite);assert.equal(parsedSite.history.length,2);
 assert.equal(h.parseSiteReceipt({...siteReceipt,version:2},now),null);
 assert.equal(h.parseSiteReceipt({...siteReceipt,secret:'synthetic'},now),null);
 assert.equal(h.parseSiteReceipt({...siteReceipt,checkedAt:now-120000},now),null);
 const siteRows=h.projectHealth(h.siteHealthEvidence(parsedSite),now);
 assert.equal(siteRows.find(r=>r.id==='session').state,'operational');
 assert.equal(siteRows.find(r=>r.id==='whatsapp').state,'unknown');
 assert.equal(siteRows.find(r=>r.id==='integration').state,'unknown');
 assert.equal(siteRows.find(r=>r.id==='orders').state,'unknown');
 assert.equal(h.projectHealth(h.siteHealthEvidence(parsedSite),now+120000).find(r=>r.id==='session').state,'stale');
 const bad={...good,state:'unavailable',incidentOpen:false};assert.equal(h.parseSiteReceipt({...siteReceipt,snapshot:{...siteReceipt.snapshot,services:{...siteReceipt.snapshot.services,server:bad}}},now),null);
 const checking={...good,state:'checking',failures:1,successes:0};
 const check=h.parseSiteReceipt({...siteReceipt,snapshot:{...siteReceipt.snapshot,services:{...siteReceipt.snapshot.services,whatsapp:checking}}},now);
 assert.equal(h.projectHealth(h.siteHealthEvidence(check),now).find(r=>r.id==='session').state,'checking');
 let siteCalls=0,sharedFail=false;
 const combined=h.createHealthReader(async()=>{siteCalls++;if(sharedFail)throw Error('transport');return {...raw(),sharedHealth:{status:'ok',receipt:siteReceipt}};},()=>now,true);
 await combined.refresh();await combined.refresh();assert.equal(siteCalls,1);
 assert.equal(h.combinedHealthRows(combined.getSnapshot(),now).find(r=>r.id==='session').state,'operational');
 now+=120000;sharedFail=true;await combined.refresh();
 assert.equal(h.combinedHealthRows(combined.getSnapshot(),now).find(r=>r.id==='session').state,'unknown');
 await combined.refresh();assert.equal(siteCalls,2);
 const remoteOnly=h.createHealthReader(async()=>({ok:true,scope:'reverse_queue_only',checkedAt:null,reverseOutbox:null,sharedHealth:{status:'ok',receipt:{...siteReceipt,checkedAt:now}}}),()=>now,true);
 await remoteOnly.refresh();assert.equal(h.combinedHealthRows(remoteOnly.getSnapshot(),now).find(r=>r.id==='session').state,'operational');assert.equal(h.combinedHealthRows(remoteOnly.getSnapshot(),now).find(r=>r.id==='integration').state,'unknown');
 console.log('LH cross-app: strict receipt, independent scope/expiry, failure, cache and history PASS');
 console.log('LH: independent evidence, TTL, single-flight, backoff, offline, incident observation and receipt semantics PASS (synthetic)');
})().catch(e=>{console.error(e);process.exitCode=1;});

for(const routePath of ['app/api/integration/diagnostics/route.ts','app/api/integration/maintenance/route.ts']){
 const src=fs.readFileSync(routePath,'utf8');
 assert(src.includes('export async function OPTIONS')&&src.includes("NATIVE_ORIGINS.has")&&src.includes("'GET, POST, OPTIONS'")&&src.includes("'authorization, content-type'")&&src.includes("'private, no-store, max-age=0'"));
 assert(!src.includes("'access-control-allow-origin':'*'")&&src.includes('await authorize(req)'));
}
const diagnostic=fs.readFileSync('app/mais/diagnostico/page.tsx','utf8');
assert(!diagnostic.includes('ComboV3CertificationPanel')&&!diagnostic.includes('ComboV3DispatchSimulationPanel'));
const monitor=fs.readFileSync('components/reports/ReportMaintenanceCard.tsx','utf8');
assert(monitor.includes("Capacitor.isNativePlatform()?SERVER_ORIGIN:''")&&monitor.includes('!!state?.lastReportsAt'));

;(async()=>{
 const source=fs.readFileSync('lib/integration/server/liveHealthRead.ts','utf8'),compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};const synthetic='a'.repeat(64),now=Date.now(),unknown={state:'unknown',observedAt:null,validUntil:null,failures:0,successes:0,incidentOpen:false,confirmation:'none'};
 const receipt={ok:true,contract:'dfl.live-health.read',version:1,source:'dfl-site-materialized',checkedAt:now,snapshot:{contract:'dfl.live-health',version:1,services:Object.fromEntries(h.SITE_SCOPES.map(s=>[s,unknown]))},history:[]};
 let calls=0;
 const mock=async(url,init)=>{calls++;assert.equal(url,'https://dafamilialanches.com.br/api/internal/live-health/read');assert.equal(init.method,'GET');assert.equal(init.headers.authorization,'Bearer '+synthetic);assert.equal(init.redirect,'error');assert.equal(init.cache,'no-store');assert.equal(init.credentials,'omit');return new Response(JSON.stringify(receipt),{headers:{'content-type':'application/json'}});};
 const loadServer=(secret,fetcher)=>{const m={exports:{}};new Function('module','exports','require','process','fetch',compiled)(m,m.exports,k=>k==='server-only'?{}:k==='../../operation/live-health'?h:assert.fail(k),{env:{DFL_LIVE_HEALTH_ENTREGAS_READ_SECRET:secret}},fetcher);return m.exports;};
 assert.equal((await loadServer('',mock).readSharedLiveHealth()).status,'not_configured');assert.equal(calls,0);
 const reader=loadServer(synthetic,mock);const a=await Promise.all([reader.readSharedLiveHealth(),reader.readSharedLiveHealth()]);assert(a.every(x=>x.status==='ok'));await reader.readSharedLiveHealth();assert.equal(calls,1);
 for(const resp of [()=>new Response('',{status:401}),()=>new Response('',{status:503}),()=>new Response('x'.repeat(33000),{headers:{'content-type':'application/json'}}),()=>new Response(JSON.stringify({...receipt,version:99}),{headers:{'content-type':'application/json'}})])assert.equal((await loadServer(synthetic,async()=>resp()).readSharedLiveHealth()).status,'unavailable');
 assert.equal((await loadServer(synthetic,async()=>{throw Error('synthetic timeout')}).readSharedLiveHealth()).status,'unavailable');
 const api=fs.readFileSync('app/api/integration/messaging-diagnostics/route.ts','utf8');assert(api.indexOf('verifyIdToken')<api.indexOf('readSharedLiveHealth()]'));assert(api.includes("if(scope==='health')")&&api.includes('reverseOutbox:null'));
 for(const file of ['lib/operation/live-health.ts','lib/operation/client/live-health-client.ts','components/operation/LiveHealth.tsx'])assert(!fs.readFileSync(file,'utf8').includes('DFL_LIVE_HEALTH_ENTREGAS_READ_SECRET'));
 console.log('LH cross-app transport: synthetic credentials, no redirect, bounded response, cache, failures and owner boundary PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});

// Manual report monitor: exact request identity, readback after transport loss, no false green.
{
 const r=load('lib/operation/report-maintenance.ts'),now=Date.parse('2026-12-14T17:00:00Z'),id='fixture';
 const done={lastManualRunId:id,lastManualStatus:'success',lastManualAt:new Date(now).toISOString(),lastManualProcessed:20};
 assert.equal(r.REPORT_WRITE_TIMEOUT_MS,65000);assert.equal(r.REPORT_READ_TIMEOUT_MS,15000);
 assert.equal(r.manualReportOutcome(done,id,now),'success');
 assert.equal(r.manualReportOutcome(done,'previous',now),'unknown');
 assert.equal(r.manualReportOutcome({...done,lastManualProcessed:null},id,now),'unknown');
 assert.equal(r.manualReportOutcome({...done,lastManualStatus:'error'},id,now),'failed');
 assert.equal(r.manualReportOutcome({...done,lastManualStatus:'running',manualRunningUntil:new Date(now+60000).toISOString()},id,now),'running');
 assert.equal(r.manualReportOutcome({...done,lastManualStatus:'running',manualRunningUntil:new Date(now-1000).toISOString()},id,now),'unknown');
 assert.equal(r.manualReportOutcome(null,id,now),'unknown');
 const src=fs.readFileSync('components/reports/ReportMaintenanceCard.tsx','utf8');
 assert.equal((src.match(/await request\('POST'/g)||[]).length,1);
 assert(!src.includes("message.includes('concluída')")&&src.includes("message.startsWith('Atualização concluída')"),'negative completion cannot appear green');
 assert(src.includes("await request('GET')")&&src.includes('manualReportOutcome')&&!src.includes('error instanceof Error ? error.message'));
 const api=fs.readFileSync('app/api/integration/maintenance/route.ts','utf8');
 assert(api.includes('maxDuration = 60')&&api.includes('last_manual_run_id: operationId')&&api.includes('MANUAL_COOLDOWN_MS'));
 console.log('REPORT MAINTENANCE — exact readback, no auto POST retry, 65s budget and semantic outcomes PASS');
}
