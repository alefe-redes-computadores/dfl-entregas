'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const mockNext={NextResponse:{json:(body,init)=>({body,status:init?.status??200})}};
let calls=0,reads=0,writes=0;
const owner='fixture-owner';
const adminAuth={verifyIdToken:async(token,revoked)=>{calls++;assert.equal(revoked,true,'revoked tokens must be checked');if(token==='revoked')throw Error('revoked');return {uid:token==='owner'?owner:'other',...(token==='other'?{email:'same-email@example.invalid'}:{})};}};
const repo={reverseOutboxStats:async()=>{reads++;return{};},recentReverseOutboxIssues:async()=>[],reconciledAnalyticsCount:async()=>0,supersededCommercialCount:async()=>0};
const bindings={'next/server':mockNext,'@/lib/access/roles':{isSuperadminUid:uid=>uid===owner},'@/lib/integration/server/admin':{adminAuth,adminDb:{collection:()=>{reads++;throw Error('unexpected data read');}}},'@/lib/integration/server/reverseRelay':{drainReverseIntegrationEventIds:async()=>{writes++;return {ok:true};}},'@/lib/integration/server/reverseOutboxRepository':repo,'@/lib/integration/messageTrace':{traceSummary:()=>({})}};
function load(path){const source=fs.readFileSync(path,'utf8'),m={exports:{}};new Function('require','module','exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(id=>{assert(id in bindings,'unexpected import '+id);return bindings[id];},m,m.exports);return m.exports;}
const req=token=>({headers:{get:key=>key==='authorization'&&token?'Bearer '+token:''},json:async()=>({eventId:'synthetic-event'}),nextUrl:{searchParams:new URLSearchParams()}});
(async()=>{
 const recovery=load('app/api/integration/diagnostics/route.ts'),trace=load('app/api/integration/diagnostic/message-trace/route.ts');
 for(const token of [null,'other','revoked']){
   assert.equal((await recovery.GET(req(token))).status,401);assert.equal((await recovery.POST(req(token))).status,401);assert.equal((await trace.GET(req(token))).status,401);
 }
 assert.equal(reads,0);assert.equal(writes,0);
 assert.equal((await recovery.GET(req('owner'))).status,200);assert.equal(reads,1);
 assert.equal((await trace.GET(req('owner'))).status,400,'owner without email passes auth, rejects absent full ID');
 assert.equal((await recovery.POST(req('owner'))).status,200);assert.equal(writes,1);
 assert(calls>0);
 console.log('VI DIAGNOSTIC AUTHORITY: owner UID, revoked/missing/foreign tokens rejected before access, email-independent, zero live requests PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
