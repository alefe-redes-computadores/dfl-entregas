'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),crypto=require('node:crypto');
const event=require('./fixtures/one-order-roundtrip-v1.json').reverse;
let reply,sent,failed,requests,attempts=0;
const config={targetUrl:'https://fixture.invalid/api/integration/events',signingSecret:'fixture-only-secret',timeoutMs:1000,batchSize:1,lockMs:30000,maxAttempts:8};
const mocks={'server-only':{},'@/lib/integration/server/siteFetch':{siteFetch:(url,init)=>global.fetch(url,init)},'node:crypto':crypto,'./reverseConfig':{assertReverseRelayConfigured:()=>config},
 './reverseOutboxRepository':{claimReverseOutboxBatch:async({workerId})=>[{event,workerId,refId:'fixture',attempts:++attempts}],markReverseOutboxSent:async()=>{sent++;return true},markReverseOutboxFailed:async()=>{failed++;return true}}};
const m={exports:{}};
new Function('require','module','exports',ts.transpileModule(fs.readFileSync('lib/integration/server/reverseRelay.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(name=>{if(name in mocks)return mocks[name];throw Error('Unexpected module '+name)},m,m.exports);
global.fetch=async(url,opts)=>{requests++;assert.equal(url,config.targetUrl);assert.deepEqual(JSON.parse(opts.body),event);assert.equal(opts.headers['x-dfl-signature'],crypto.createHmac('sha256',config.signingSecret).update(opts.headers['x-dfl-timestamp']+'.'+opts.body).digest('hex'));if(reply instanceof Error)throw reply;return reply()};
const valid=(id)=>()=>new Response(JSON.stringify({ok:true,accepted:true,already_processed:true}),{status:200,headers:{'content-type':'application/json',...(id?{'x-dfl-event-id':id}:{})}});
(async()=>{sent=failed=requests=0;
 for(const invalid of [()=>new Response('<html>proxy</html>',{status:200}),()=>new Response(null,{status:204}),()=>new Response('{}',{status:200}),valid('wrong-id'),new Error('fixture outage')]){
  reply=invalid;assert.equal((await m.exports.drainReverseIntegrationOutbox()).sent,0);
 }
 assert.equal(sent,0);assert.equal(failed,5);
 reply=valid();assert.equal((await m.exports.drainReverseIntegrationOutbox()).sent,1,'old Site explicit ACK without header');
 reply=valid(event.event_id);assert.equal((await m.exports.drainReverseIntegrationOutbox()).sent,1);
 assert.equal(sent,2);assert.equal(requests,7);
 console.log('ONE reverse relay: signed wire, 5 unconfirmed ACK/outage scenarios, retry and legacy explicit ACK PASS (HTTP/outbox doubles)');
})().catch(e=>{console.error(e);process.exitCode=1});
