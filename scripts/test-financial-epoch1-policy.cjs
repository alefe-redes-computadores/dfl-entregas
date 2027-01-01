'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript');
const p='lib/operation/financial-epoch.ts',m={exports:{}};new Function('module','exports',ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports);
const a=m.exports;const now=1000000;const valid={uid:'owner',epoch:1,used_at:null,expires_at_ms:now+1000};
assert(a.enrollmentEligible(valid,'owner',now));for(const patch of [{uid:'other'},{epoch:2},{used_at:'used'},{expires_at_ms:now},{expires_at_ms:now+31*60000}])assert(!a.enrollmentEligible({...valid,...patch},'owner',now));
for(const provider of ['google.com','password','anonymous','custom'])for(const epoch of [undefined,0,1,'1',2])assert.equal(a.compatibleFinancialClaims({firebase:{sign_in_provider:provider},dfl_finance_epoch:epoch}),provider==='custom'&&epoch===1);
assert(a.newFinancialEncoding({fulfillment_mode:'external_delivery',payment_method:null}));assert(a.newFinancialEncoding({payment_state:'platform_managed'}));assert(!a.newFinancialEncoding({fulfillment_mode:'delivery',payment_method:'pix'}));
assert(a.enrollmentCodeValid('a'.repeat(64)));assert(!a.enrollmentCodeValid('a'.repeat(63)));
const api=fs.readFileSync('app/api/system/financial-enrollment/route.ts','utf8'),server=fs.readFileSync('lib/integration/server/admin.ts','utf8'),store=fs.readFileSync('store/useAppStore.ts','utf8');
for(const text of ['verifyIdToken(bearer.slice(7),true)','actor.auth_time>300','createCustomToken(actor.uid','runTransaction','enrollmentEligible(current.data()','return accepted?reply'])assert(api.includes(text),text);
assert(server.includes('required&&isSuperadminUid(actor.uid)&&!compatibleFinancialClaims(actor)'));
assert(store.includes('items.some(newFinancialEncoding)')&&store.includes('newFinancialEncoding(delivery))await')&&store.includes('newFinancialEncoding({...deliveryToUpdate,...updatedData})'));
console.log('FINANCIAL EPOCH1 policy: provider, epoch, enrollment expiry/replay, guarded writes and API boundary PASS');

const entries=new Map([
 ['dfl:delivery-form:v1:owner:scope','{}'],
 ['dfl:delivery-creation:v1:owner:attempt','{}'],
 ['dfl-delivery-inbox-v1:2026-12-11',JSON.stringify({version:1,drafts:[{status:'review'}]})],
 ['dfl-delivery-inbox-v1:2026-12-10',JSON.stringify({version:1,drafts:[{status:'launched'},{status:'discarded'}]})],
 ['dfl-delivery-inbox-v1:2026-12-09','invalid'],
 ['dfl-purchase-attempt:planner:account:owner','{}'],
 ['dfl-purchase-attempt:planner:account:owner:recovered:receipt:time','{}'],
 ['dfl-stock-supply-draft:new:account:owner','{}'],
 ['dfl-stock-count-session-v2:account:owner','{}'],
 ['dfl-stock-count-session-v2:account:owner:query','text'],
 ['dfl-stock-market-list-v1:account:owner','{}'],
 ['dfl-epoch1:dfl:delivery-form:v1:owner:scope','{}']
]);
const storage={get length(){return entries.size},key:i=>[...entries.keys()][i]??null,getItem:k=>entries.get(k)??null};
const preserved=JSON.stringify([...entries]);
const inv=a.inventoryLegacyCutover(storage);
assert.deepEqual(inv,{deliveryDrafts:1,deliveryAttempts:1,inboxDays:1,purchaseDrafts:1,purchaseAttempts:1,stockCounts:1,marketLists:1,unreadable:1});
assert.equal(a.legacyCutoverPending(inv),8);
assert.equal(JSON.stringify([...entries]),preserved,'preflight must never modify legacy bytes');
assert.equal(a.inventoryLegacyCutover({get length(){throw Error('blocked')},key:()=>null,getItem:()=>null}).unreadable,1);
function loadEpoch(path,enabled,imports={}){
 const module={exports:{}};
 const output=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('module','exports','require','process',output)(module,module.exports,name=>{if(Object.hasOwn(imports,name))return imports[name];throw Error('unexpected dependency '+name)},{env:{NEXT_PUBLIC_DFL_FINANCIAL_EPOCH1:enabled?'true':'false'}});
 return module.exports;
}
const identity=loadEpoch('lib/operation/delivery-import-identity.ts',false);
for(const enabled of [false,true]){
 const prefix=enabled?'dfl-epoch1:':'';
 const draft=loadEpoch('lib/operation/delivery-form-draft.ts',enabled);
 const attempts=loadEpoch('lib/operation/delivery-creation-recovery.ts',enabled,{'./delivery-import-identity':identity,'./delivery-form-draft':draft});
 const inbox=loadEpoch('lib/delivery-inbox.ts',enabled,{'@/lib/ifood-parser-quality':{},'@/lib/operation/marketplace-text-parser':{},'@/lib/operation/delivery-import-identity':identity});
 const purchase=loadEpoch('lib/operation/purchase-draft-authority.ts',enabled);
 assert.equal(draft.deliveryFormDraftKey('owner','scope'),prefix+'dfl:delivery-form:v1:owner:scope');
 assert.equal(inbox.DELIVERY_INBOX_PREFIX,prefix+'dfl-delivery-inbox-v1:');
 assert.equal(purchase.purchaseDraftAccountKey('dfl-purchase-attempt:planner','owner'),prefix+'dfl-purchase-attempt:planner:account:owner');
 const empty=new Map(),local={get length(){return empty.size},key:i=>[...empty.keys()][i]??null,getItem:k=>empty.get(k)??null,setItem:(k,v)=>empty.set(k,v),removeItem:k=>empty.delete(k)};
 const createdAt='2026-12-11T22:00:00.000Z',rev='bot-v1-00000000-0000-4000-8000-000000000001';
 const order={id:'dfl-00000000-0000-4000-8000-000000000001',manual_contact_revision:rev,origin:'loja',fulfillment_mode:'counter',route_id:'',customer_id:'',address_string:'',maps_link:'',value:30,is_paid:true,payment_method:'pix',notify_whatsapp:false,manual_messaging_opt_in_v1:false,created_at:createdAt,createdAt,updated_at:createdAt};
 const receipt=attempts.reserveDeliveryAttempt(local,'owner',{version:1,day:'2026-12-11',shiftOpenedAt:null,orders:[order]});
 assert.equal(receipt.key,prefix+'dfl:delivery-creation:v1:owner:'+rev);
 const oppositeDraft=loadEpoch('lib/operation/delivery-form-draft.ts',!enabled);
 const opposite=loadEpoch('lib/operation/delivery-creation-recovery.ts',!enabled,{'./delivery-import-identity':identity,'./delivery-form-draft':oppositeDraft});
 assert.equal(opposite.listDeliveryAttempts(local,'owner').length,0,'other epoch cannot consume a pending creation');
 assert.equal(attempts.listDeliveryAttempts(local,'owner').length,1);
}
console.log('FINANCIAL EPOCH1 local admission: known pending legacy data, malformed inbox, storage failure, preservation and both key namespaces passed.');

// Release flag is opt-in: official builds use the repository variable, branch canaries use explicit dispatch inputs.
const androidWorkflow=fs.readFileSync('.github/workflows/main.yml','utf8');
for(const marker of ['financial_epoch1:', 'type: boolean', 'default: false', 'vars.DFL_FINANCIAL_EPOCH1 == \'true\'', 'inputs.financial_epoch1 == true', 'NEXT_PUBLIC_DFL_FINANCIAL_EPOCH1:', 'NEXT_PUBLIC_DFL_SERVER_ORIGIN:', 'inputs.financial_server_origin', 'Origem de homologacao invalida'])assert(androidWorkflow.includes(marker),marker);
assert(androidWorkflow.includes("if: github.ref == 'refs/heads/main'"),'candidate artifacts never publish releases');
// FIN01 remains opt-in, fails closed without epoch1 and candidate origin.
assert.match(androidWorkflow,/site_cash_pix_v1:\s*\n[^\n]+\n\s*type: boolean\s*\n\s*default: false/);
const fin01Env=androidWorkflow.split("\n").find(line=>line.includes("NEXT_PUBLIC_DFL_SITE_CASH_PIX_V1_ENABLED:"));
assert(fin01Env?.includes("vars.DFL_SITE_CASH_PIX_V1_ENABLED == 'true'"));
assert(fin01Env.includes("inputs.site_cash_pix_v1 == true")&&fin01Env.includes("&& 'true' || 'false'"));
assert(fin01Env.includes("github.ref == 'refs/heads/main'")&&fin01Env.includes("github.ref != 'refs/heads/main'"));
assert(androidWorkflow.includes('test "$NEXT_PUBLIC_DFL_FINANCIAL_EPOCH1" = true ||'));
assert(androidWorkflow.includes('test -n "$NEXT_PUBLIC_DFL_SERVER_ORIGIN" || { echo "FIN01 candidata exige origem homologada."'));
console.log("FIN01 Android build wiring: explicit opt-in, default OFF, epoch1 and candidate origin gates PASS.");
// Execute the actual workflow guard; no production requests, credentials or mutations.
const originGuard=androidWorkflow.split('\n').find(line=>line.includes('node -e')&&line.includes('Origem de homologacao invalida'));
assert(originGuard);
const originCode=originGuard.match(/node -e '([^']+)'/)[1];
const evaluateOrigin=new Function('process','URL',originCode);
const canaryEnv={"GITHUB_EVENT_NAME":"workflow_dispatch","GITHUB_REF":"refs/heads/lab/one-experience-360-20261215","NEXT_PUBLIC_DFL_FINANCIAL_EPOCH1":"true","NEXT_PUBLIC_DFL_SITE_CASH_PIX_V1_ENABLED":"true","NEXT_PUBLIC_DFL_SERVER_ORIGIN":"https://dfl-entregas.vercel.app"};
for(const [patch,expected] of [[{},true],[{"GITHUB_EVENT_NAME":"push"},false],[{"GITHUB_REF":"refs/heads/main"},false],[{"GITHUB_REF":"refs/heads/master"},false],[{"GITHUB_REF":"refs/tags/test"},false],[{"GITHUB_REF":""},false],[{"NEXT_PUBLIC_DFL_FINANCIAL_EPOCH1":"false"},false],[{"NEXT_PUBLIC_DFL_SITE_CASH_PIX_V1_ENABLED":"false"},false],[{"NEXT_PUBLIC_DFL_SERVER_ORIGIN":"http://dfl-entregas.vercel.app"},false],[{"NEXT_PUBLIC_DFL_SERVER_ORIGIN":"https://dfl-entregas.vercel.app/api"},false],[{"NEXT_PUBLIC_DFL_SERVER_ORIGIN":"https://dfl-entregas.vercel.app.evil.test"},false],[{"NEXT_PUBLIC_DFL_SERVER_ORIGIN":"https://u:p@dfl-entregas.vercel.app"},false],[{"NEXT_PUBLIC_DFL_SERVER_ORIGIN":"https://dfl-entregas.vercel.app:444"},false],[{"NEXT_PUBLIC_DFL_SERVER_ORIGIN":"https://dfl-entregas.vercel.app?x=1"},false],[{"NEXT_PUBLIC_DFL_SERVER_ORIGIN":"https://dfl-entregas.vercel.app#x"},false],[{"NEXT_PUBLIC_DFL_SERVER_ORIGIN":"https://dfl-entregas-preview-123.vercel.app"},true]]){
 const invoke=()=>evaluateOrigin({env:{...canaryEnv,...patch}},URL);
 if(expected)assert.doesNotThrow(invoke);else assert.throws(invoke, /Origem de homologacao invalida/);
}
console.log('FIN01 explicit official-origin canary: 16 allow/deny cases PASS; non-main releases remain blocked.');

// Execute the real client with isolated transport fixtures. Hosting cookies are
// same-origin only; the Firebase bearer, one-use code and admission remain required.
async function checkEnrollmentTransport(){
 const source=ts.transpileModule(fs.readFileSync('lib/operation/financial-epoch-client.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const storage={length:0,key:()=>null,getItem:()=>null};
 for(const native of [false,true]){
  const user={uid:'fixture-owner',getIdToken:async()=> 'fixture-bearer',getIdTokenResult:async()=>({claims:{firebase:{sign_in_provider:'custom'},dfl_finance_epoch:1}})};
  const auth={currentUser:user};const calls=[];const module={exports:{}};
  const imports={'@/lib/access/roles':{isHmlOperator:()=>false},'@/lib/firebase':{auth,db:{}},'firebase/auth':{signInWithCustomToken:async(a,token)=>{assert.equal(a,auth);assert.equal(token,'fixture-custom');return {user};}},'firebase/firestore':{},'@capacitor/core':{Capacitor:{isNativePlatform:()=>native}},'./financial-epoch':{...a,financialEpochBuild:true}};
  const fakeFetch=async(url,init)=>{calls.push({url,init});return {ok:true,json:async()=>({customToken:'fixture-custom'})};};
  new Function('module','exports','require','window','fetch','process',source)(module,module.exports,name=>{assert(Object.hasOwn(imports,name),name);return imports[name];},{localStorage:storage,sessionStorage:storage},fakeFetch,{env:{NEXT_PUBLIC_DFL_SERVER_ORIGIN:'https://fixture.invalid'}});
  await module.exports.enrollFinancialSession('a'.repeat(64));
  assert.equal(calls.length,1);
  assert.equal(calls[0].url,(native?'https://fixture.invalid':'')+'/api/system/financial-enrollment');
  assert.equal(calls[0].init.credentials,native?'omit':'same-origin');
  assert.equal(calls[0].init.headers.authorization,'Bearer fixture-bearer');
  assert.deepEqual(JSON.parse(calls[0].init.body),{code:'a'.repeat(64)});
 }
 // Admissão do contrato novo: sem concessão HML (produção) exigem-se claims e o documento de controle do servidor.
 for(const hml of [false,true]){
  const user={uid:'fixture-tester',getIdToken:async()=>'x'};const module={exports:{}};let controlReads=0;
  const imports={'@/lib/access/roles':{isHmlOperator:uid=>hml&&uid==='fixture-tester'},'@/lib/firebase':{auth:{currentUser:user},db:{}},'firebase/auth':{getIdTokenResult:async()=>({claims:{firebase:{sign_in_provider:'google.com'}}})},'firebase/firestore':{doc:()=>({}),getDocFromServer:async()=>{controlReads++;return {exists:()=>false};}},'@capacitor/core':{Capacitor:{isNativePlatform:()=>false}},'./financial-epoch':{...a,financialEpochBuild:true}};
  new Function('module','exports','require','window','fetch','process',source)(module,module.exports,name=>{assert(Object.hasOwn(imports,name),name);return imports[name];},{},async()=>{throw Error('sem rede');},{env:{}});
  if(hml)await module.exports.assertNewFinancialEncodingAuthorized();
  else await assert.rejects(module.exports.assertNewFinancialEncodingAuthorized(),/ainda não autorizado/);
  assert.equal(controlReads,0);
 }
 console.log('FINANCIAL EPOCH1 enrollment transport: Web same-origin hosting cookies and native bearer-only PASS');
}
checkEnrollmentTransport().catch(error=>{console.error(error);process.exitCode=1;});

// Actual passive snapshots from the planner and CountPage: preserve all bytes.
const baseCount={values:{p:'2',q:'0'},baseline:{p:2,q:0},reviewed:{},reasons:{},memberId:'',category:'todas',quickFilter:'todos',onlyPending:false};
const baseMarket={version:1,updatedAt:'2026-12-12T20:00:00.000Z',checked:{}};
function admissionFixture(key,value){
 const bytes=JSON.stringify(value);let reads=0;
 const storage={length:1,key:()=>key,getItem:k=>{assert.equal(k,key);reads++;return bytes;}};
 const result=a.inventoryLegacyCutover(storage);assert.equal(reads,1);return result;
}
const countKey='dfl-stock-count-session-v2:account:owner',marketKey='dfl-stock-market-list-v1:account:owner';
assert.equal(a.legacyCutoverPending(admissionFixture(countKey,baseCount)),0);
assert.equal(a.legacyCutoverPending(admissionFixture(marketKey,baseMarket)),0);
for(const patch of [{values:{p:'3',q:'0'}},{reviewed:{p:true}},{reasons:{p:'ajuste'}},{memberId:'worker'},{values:{p:'2'}},{values:{p:'invalid',q:'0'}},{baseline:{p:2,q:null}},{unknown:true}])assert.equal(admissionFixture(countKey,{...baseCount,...patch}).stockCounts,1,JSON.stringify(patch));
for(const patch of [{checked:{p:'sig'}},{checked:[]},{version:2},{updatedAt:'invalid'},{unknown:true}])assert.equal(admissionFixture(marketKey,{...baseMarket,...patch}).marketLists,1,JSON.stringify(patch));
assert(a.legacyCutoverSummary(inv).includes('1 tentativas de pedidos'));
assert(new a.LegacyCutoverPendingError(a.legacyCutoverSummary(inv)).message.includes('Pendências:'));
console.log('FINANCIAL EPOCH1 passive stock snapshots and precise pending-work diagnostics PASS');

assert(api.includes('if(!compatibleFinancialClaims(actor))')&&api.includes("tx.create(root.doc('enroll-'+hash)")&&api.includes("last_issued_at_ms")&&api.includes("now+5*60000"),'issuer remains compatible-owner-only and rate-limited');
const more=fs.readFileSync('app/mais/page.tsx','utf8');
assert(more.includes('isDiagnosticsAdmin&&financialEpochBuild&&user&&<FinancialDeviceAuthorization')&&more.includes('Gerar código de autorização'),'explicit authorized-device issuance entry');

 // Explicit local archival + exact receipt transfer. Real remote writes remain guarded.
 const migrationIdentity=loadEpoch('lib/operation/delivery-import-identity.ts',false);
 const migrationDraft=loadEpoch('lib/operation/delivery-form-draft.ts',true);
 const migrationAttempts=loadEpoch('lib/operation/delivery-creation-recovery.ts',true,{'./delivery-import-identity':migrationIdentity,'./delivery-form-draft':migrationDraft});
 const migration=loadEpoch('lib/operation/financial-cutover-recovery.ts',true,{'./financial-epoch':a,'./delivery-creation-recovery':migrationAttempts});
 const memory=()=>{const map=new Map();return {map,get length(){return map.size},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}};
 const fixture=()=>{
  const local=memory(),session=memory(),createdAt='2026-12-12T22:00:00.000Z';
  const order={id:'dfl-00000000-0000-4000-8000-000000000001',manual_contact_revision:'bot-v1-00000000-0000-4000-8000-000000000001',origin:'loja',fulfillment_mode:'counter',route_id:'',customer_id:'',address_string:'',maps_link:'',value:30,is_paid:true,payment_method:'pix',notify_whatsapp:false,manual_messaging_opt_in_v1:false,created_at:createdAt,createdAt,updated_at:createdAt};
  const key='dfl:delivery-creation:v1:owner:'+order.manual_contact_revision;
  const raw=JSON.stringify({version:1,day:'2026-12-12',shiftOpenedAt:null,writer:'single',orders:[order]});
  local.setItem(key,raw);local.setItem('dfl:delivery-form:v1:owner:scope','draft bytes');
  local.setItem('dfl-stock-supply-draft:new:account:owner','purchase draft bytes');session.setItem('dfl-stock-purchase-draft-v1:account:owner','planner bytes');
  return {local,session,key,raw};
 };
 const archiveId='00000000-0000-4000-8000-000000000002';
 {
  const {local,session,key,raw}=fixture();
  const original=[...local.map,...session.map];
  assert.deepEqual(migration.archiveDraftsAndCarryAttempts(local,session,'owner',archiveId),{drafts:3,attempts:1});
  assert.equal(local.getItem(key),null);
  assert.equal(local.getItem('dfl-epoch1:'+key),raw);
  assert.equal(migrationAttempts.listDeliveryAttempts(local,'owner',true)[0].raw,raw);
  const archive=JSON.parse(local.getItem(migration.CUTOVER_ARCHIVE_PREFIX+'owner:'+archiveId));
  assert.deepEqual(archive.entries.map(x=>[x.key,x.raw]).sort(),original.sort());
  assert.equal(a.legacyCutoverPending(a.inventoryLegacyCutover(local)),0);
  assert.equal(a.legacyCutoverPending(a.inventoryLegacyCutover(session)),0);
  assert.deepEqual(migration.archiveDraftsAndCarryAttempts(local,session,'owner',archiveId),{drafts:0,attempts:0});
 }
 for(const reason of ['foreign','purchase-attempt','collision','quota']){
  const {local,session,key,raw}=fixture();
  if(reason==='foreign')local.setItem('dfl:delivery-form:v1:other:scope','other bytes');
  if(reason==='purchase-attempt')local.setItem('dfl-purchase-attempt:planner:account:owner','{}');
  if(reason==='collision')local.setItem('dfl-epoch1:'+key,raw.replace('"value":30','"value":99'));
  if(reason==='quota')local.setItem=()=>{throw Error('quota');};
  const expectedError={foreign:/outro contexto/, 'purchase-attempt':/outros registros pendentes/, collision:/outra tentativa|Outra versão/, quota:{name:'Error',message:'quota'}}[reason];
  assert.throws(()=>migration.archiveDraftsAndCarryAttempts(local,session,'owner',archiveId),expectedError, 'must reject '+reason);
  assert.equal(local.getItem(key),raw);assert.equal(local.getItem('dfl:delivery-form:v1:owner:scope'),'draft bytes');
  assert.equal(session.getItem('dfl-stock-purchase-draft-v1:account:owner'),'planner bytes');
 }
 console.log('Financial cutover recovery: explicit archival, same receipt bytes and identity, no overwrite, account boundary, quota and replay preservation PASS');

 // A verified absent, migrated receipt can be explicitly retired without a
 // fake order, without touching the original archive or other local records.
 {
  const {local,session,key,raw}=fixture();
  migration.archiveDraftsAndCarryAttempts(local,session,'owner',archiveId);
  const receipt=migrationAttempts.listDeliveryAttempts(local,'owner',true)[0];
  const originalArchive=local.getItem(migration.CUTOVER_ARCHIVE_PREFIX+'owner:'+archiveId);
  local.setItem('unrelated','keep');
  assert(migration.hasArchivedCutoverAttempt(local,receipt));
  for(const state of ['confirmed','conflict','uncertain']){
   assert.throws(()=>migration.discardArchivedCutoverAttempt(local,receipt,state),/ausência/);
   assert.equal(local.getItem(receipt.key),raw);
  }
  migration.discardArchivedCutoverAttempt(local,receipt,'absent');
  assert.equal(local.getItem(receipt.key),null);
  assert.equal(local.getItem(migration.CUTOVER_ARCHIVE_PREFIX+'owner:'+archiveId),originalArchive);
  assert.equal(local.getItem('unrelated'),'keep');
  assert.equal(migrationAttempts.listDeliveryAttempts(local,'owner',true).length,0);
  assert.throws(()=>migration.discardArchivedCutoverAttempt(local,receipt,'absent'));
 }
 for(const reason of ['missing','wrong-owner','changed','legacy-present','remove-fails']){
  const {local,session,key,raw}=fixture();
  migration.archiveDraftsAndCarryAttempts(local,session,'owner',archiveId);
  const receipt=migrationAttempts.listDeliveryAttempts(local,'owner',true)[0];
  const archiveKey=migration.CUTOVER_ARCHIVE_PREFIX+'owner:'+archiveId;
  if(reason==='missing')local.removeItem(archiveKey);
  if(reason==='wrong-owner')local.setItem(archiveKey,local.getItem(archiveKey).replace('"owner":"owner"','"owner":"foreign"'));
  if(reason==='changed')local.setItem(receipt.key,raw.replace('"value":30','"value":31'));
  if(reason==='legacy-present')local.setItem(key,raw);
  if(reason==='remove-fails')local.removeItem=()=>{};
  const before=JSON.stringify([...local.map]);
  assert.throws(()=>migration.discardArchivedCutoverAttempt(local,receipt,'absent'),/preservad/);
  assert.equal(JSON.stringify([...local.map]),before);
 }
 const discardHook=fs.readFileSync('hooks/useDeliveryCreationRecovery.ts','utf8');
 const discardBranch=discardHook.slice(discardHook.indexOf("}else if(action==='discard'){"),discardHook.indexOf("}else if(action==='retry'){"));
 assert(discardHook.indexOf('const state=await inspect(entry);')<discardHook.indexOf('discardArchivedCutoverAttempt(localStorage,entry,state)'));
 assert(discardBranch.includes("state!=='absent'")&&discardBranch.includes('sameAccount()')&&discardBranch.includes('mounted.current'));
 assert(!/addDeliver|finishLinkedInboxDraft|confirm\(entry\)/.test(discardBranch));
 console.log('Financial cutover archived attempt disposition: exact archive, absent-only, no replay, no collateral change PASS');
