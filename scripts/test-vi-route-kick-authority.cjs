'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const read=p=>fs.readFileSync(p,'utf8');
const load=(p,bindings,globals={})=>{const m={exports:{}};new Function('require','module','exports',...Object.keys(globals),ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(name=>{assert(name in bindings,'unexpected '+name);return bindings[name];},m,m.exports,...Object.values(globals));return m.exports;};
const owner='fixture-owner',calls={reconcile:0,relay:0,message:0,verify:0};
const server=load('app/api/integration/route-kick/route.ts',{
 'next/server':{NextResponse:{json:(body,init)=>({body,status:init.status,headers:init.headers})}},
 '@/lib/access/roles':{isSuperadminUid:uid=>uid===owner},
 '@/lib/integration/server/admin':{adminAuth:{verifyIdToken:async(token,revoked)=>{calls.verify++;assert.equal(revoked,true);if(token==='revoked')throw Error('revoked');return {uid:token};}}},
 '@/lib/integration/server/manualMessaging':{notifyManualRoute:async()=>{calls.message++;return {status:'off',eligible:0,queued:0,duplicates:0,failed:0};}},
 '@/lib/integration/server/manualNextStop':{notifyManualNextStop:async()=>{calls.message++;return {status:'off',eligible:0,queued:0,duplicates:0,failed:0};}},
 '@/lib/integration/server/reverseReconciler':{reconcileReverseTrackingOutbox:async opts=>{calls.reconcile++;assert.equal(opts.routeId,'r1');assert.equal(opts.analytics,false);return {ok:true,eventIds:[]};}},
 '@/lib/integration/server/reverseRelay':{drainReverseIntegrationEventIds:async()=>{calls.relay++;return {ok:true,requested:0,sent:0};}}
},{console:{info:()=>{},error:()=>{}}});
const request=token=>({headers:{get:key=>key==='authorization'&&token?'Bearer '+token:''},json:async()=>({routeId:'r1',reason:'manual_recovery'})});
const auth={currentUser:null};let sent=0;
const user={uid:owner,getIdToken:async refresh=>refresh?'renewed-token':'owner-token'};
const other={uid:'other',getIdToken:async()=>{throw Error('new session must never be used');}};
let fetchImpl;
let hml=null;
const client=load('lib/integration/client/routeKick.ts',{'@/lib/integration/client/hmlRelayKick':{hmlRelayKick:async()=>hml},'@/lib/native/client-credentials':{clientCredentials:()=>'omit'},'@capacitor/core':{Capacitor:{isNativePlatform:()=>false}},'@/lib/firebase':{auth}},{
 window:{setTimeout:(fn,ms)=>{if(ms<30000)queueMicrotask(fn);return 1;},clearTimeout:()=>{}},
 fetch:(...args)=>{sent++;return fetchImpl(...args);}
});
const response=(body,status=200)=>({ok:status>=200&&status<300,status,headers:{get:()=> 'application/json'},json:async()=>body});
const valid={ok:true,routeId:'r1',reason:'manual_recovery'};
(async()=>{
 assert.equal((await server.POST(request(null))).status,401);
 assert.equal((await server.POST(request('revoked'))).status,401);
 assert.equal((await server.POST(request('other'))).status,403);
 assert.equal(calls.reconcile,0);assert.equal(calls.relay,0);assert.equal(calls.message,0);
 const ack=await server.POST(request(owner));assert.equal(ack.status,200);assert.equal(ack.body.routeId,'r1');assert.equal(calls.reconcile,1);assert.equal(calls.relay,1);assert.equal(calls.message,1);
 auth.currentUser=user;
 fetchImpl=async()=>response(valid);
 assert.equal((await client.kickSiteRoute('r1',{reason:'manual_recovery'})).ok,true);assert.equal(sent,1);
 fetchImpl=async()=>response({...valid,routeId:'other-route'});
 await assert.rejects(()=>client.kickSiteRoute('r1',{reason:'manual_recovery'}),/não corresponde/);assert.equal(sent,2);
 fetchImpl=async()=>{auth.currentUser=other;return response(valid);};
 await assert.rejects(()=>client.kickSiteRoute('r1',{reason:'manual_recovery'}),/sessão mudou/);assert.equal(sent,3);
 auth.currentUser={...user,getIdToken:async()=>{auth.currentUser=other;return 'token';}};
 await assert.rejects(()=>client.kickSiteRoute('r1',{reason:'manual_recovery'}),/sessão mudou/);assert.equal(sent,3);
 auth.currentUser=user;
 fetchImpl=async()=>response({ok:false,error:'private-payload-secret'},403);
 await assert.rejects(()=>client.kickSiteRoute('r1',{reason:'manual_recovery'}),e=>!e.message.includes('private-payload-secret')&&/Autorização/.test(e.message));assert.equal(sent,4);
 fetchImpl=async()=>({ok:false,status:502,headers:{get:()=> 'text/html'},text:async()=>{throw Error('raw HTML must never be read');}});
 await assert.rejects(()=>client.kickSiteRoute('r1',{reason:'manual_recovery',maxAttempts:1}),/Resposta da integração não reconhecida/);assert.equal(sent,5);
 let retries=0;fetchImpl=async()=>{retries++;return retries===1?response({ok:false,relay:{retryable:1}},207):response(valid);};
 assert.equal((await client.kickSiteRoute('r1',{reason:'manual_recovery',maxAttempts:2})).ok,true);assert.equal(retries,2);
 // Homologação (conta de teste): usa o envio restrito, sem chamar o caminho do proprietário e sem falso sucesso.
 const before=sent+retries;hml=true;
 assert.equal((await client.kickSiteRoute('r1',{reason:'route_started'})).ok,true);
 hml=false;await assert.rejects(()=>client.kickSiteRoute('r1',{reason:'route_started'}));
 assert.equal(sent+retries,before);hml=null;
 assert(read('components/home/RouteAccordion.tsx').includes('Reprocessamento confirmado.')&&!read('components/home/RouteAccordion.tsx').includes("toast.success('Site sincronizado.'"));
 console.log('VI ROUTE KICK: owner/revocation, session-bound retry, exact response identity, sanitized failure, no false synchronization PASS (synthetic)');
})().catch(e=>{console.error(e);process.exitCode=1;});
