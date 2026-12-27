'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),vm=require('node:vm');
const {initializeTestEnvironment,assertFails}=require('@firebase/rules-unit-testing');
const firestore=require('firebase/firestore');
const project='demo-dfl-entregas-r44-owner',host='127.0.0.1:8094';
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,host);
assert.equal(process.env.GCLOUD_PROJECT,project);
for(const name of ['NEXT_PUBLIC_FIREBASE_PROJECT_ID','FIREBASE_PROJECT_ID','GOOGLE_APPLICATION_CREDENTIALS'])assert.equal(process.env[name]||'','');
const rules=fs.readFileSync('security/firestore.v111-r23-owner-only.rules','utf8');
const owner=rules.match(/request\.auth\.uid == '([^']+)'/)[1];
const day='2026-11-29',now=day+'T18:00:00.000Z';
const dateKey=value=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
function load(source,bindings={},globals={}){
 const mod={exports:{}};
 vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:mod,exports:mod.exports,require:name=>{if(!(name in bindings))throw Error('unexpected import '+name);return bindings[name];},...globals});
 return mod.exports;
}
const freight=load(fs.readFileSync('lib/operation/stock-freight.ts','utf8'),{'@/lib/operational-time':{dateKey}});
const authority=load(fs.readFileSync('lib/motoboy-settlement-authority.ts','utf8'));
const purchaseAuthority=load(fs.readFileSync('lib/operation/purchase-draft-authority.ts','utf8'));
const {syncOwnerStillCurrent}=load(fs.readFileSync('lib/operation/snapshot-sync-safety.ts','utf8'));
if(!globalThis.crypto)Object.defineProperty(globalThis,'crypto',{value:require('node:crypto').webcrypto});
const guards=load(fs.readFileSync('lib/operation/remoteOperationGuards.ts','utf8'),{'@/lib/integration/site-order':{isCancelledSiteDelivery:()=>false},'./returned-handover':load(fs.readFileSync('lib/operation/returned-handover.ts','utf8'))});
const path=require('node:path');
const identityCache=new Map();
function loadIdentity(file){
 file=path.resolve(file);if(identityCache.has(file))return identityCache.get(file).exports;
 const m={exports:{}};identityCache.set(file,m);
 const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','module','exports',js)(id=>{
   if(id==='firebase/firestore')return firestore;
   if(!id.startsWith('@/')&&!id.startsWith('.'))throw Error('unexpected identity import '+id);
   const base=id.startsWith('@/')?path.resolve(id.slice(2)):path.resolve(path.dirname(file),id);
   for(const candidate of [base+'.ts',path.join(base,'index.ts')])if(fs.existsSync(candidate))return loadIdentity(candidate);
   throw Error('missing identity import '+id);
 },m,m.exports);return m.exports;
}
const identity=loadIdentity('lib/customer-identity-360.ts');
const store=fs.readFileSync('store/useAppStore.ts','utf8');
const fragment=store.slice(store.indexOf('type FreightPendingIndex='),store.indexOf('const stockWriteConnectionError'));
const closure=store.slice(store.indexOf('closeMotoboySettlement: async (expense, adjustmentIds) => {')+'closeMotoboySettlement: '.length,store.indexOf('\n\n      addOperationalExpense: async')).trim().replace(/,$/,'');
assert(closure.startsWith('async (expense, adjustmentIds) => {'));
const adjustmentClosure=store.slice(store.indexOf('addMotoboyAdjustment: async (adjustment) => {')+'addMotoboyAdjustment: '.length,store.indexOf('\n\n      cancelMotoboyAdjustment: async')).trim().replace(/,$/,'');
const sanitizeForFirebase=value=>JSON.parse(JSON.stringify(value));
const supply=(id,driverId,extra={})=>({id,supplier_id:'supplier-test',supplier:'Padaria fictícia',occurred_at:now,updated_at:now,products_amount:100,transport_amount:25,other_costs:0,total_amount:125,status:'solicitado',freight_kind:'motoboy',freight_motoboy_id:driverId,...extra});
const expense=driverId=>({id:'temporary',source_kind:'motoboy_settlement',source_id:authority.settlementSourceId(driverId,day),motoboy_id:driverId,operational_date:day,occurred_at:now,amount:0,type:'motoboy',description:'Acerto fictício',created_at:now,updated_at:now});
async function main(){
 const env=await initializeTestEnvironment({projectId:project,firestore:{host:'127.0.0.1',port:8094,rules:fs.readFileSync('security/firestore.v111-r23-owner-only.rules','utf8')}});
 await env.clearFirestore();
 try{
  const db=env.authenticatedContext(owner).firestore(),db2=env.authenticatedContext(owner).firestore();
  const outsider=env.authenticatedContext('staff-test').firestore(),anon=env.unauthenticatedContext().firestore();
  const setup=(database,adjustments=[],uid=owner,currentUid=()=>uid??undefined)=>{const ops=load(fragment+'\nexport {commitPurchaseFreight,deleteUnpostedStockSupply,commitLinkedUberCorrection};\nexport const close='+closure+';\nexport const addAdjustment='+adjustmentClosure+';',{},{
    ...firestore,...freight,...authority,...guards,...purchaseAuthority,syncOwnerStillCurrent,useAppStore:{getState:()=>({user:{uid:currentUid()}})},db:database,dateKey,sanitizeForFirebase,
    // Translate cross-realm VM objects into plain SDK objects; all reads/writes/retries remain real Firestore transactions.
    runTransaction:(db,fn)=>firestore.runTransaction(db,tx=>fn({get:ref=>tx.get(ref),set:(ref,data)=>tx.set(ref,sanitizeForFirebase(data)),update:(ref,data)=>tx.update(ref,sanitizeForFirebase(data)),delete:ref=>tx.delete(ref)})),
    get:()=>({user:{uid:currentUid()},motoboyAdjustments:adjustments,operationalExpenses:[]}),set:()=>{}
  });return {...ops,commitPurchaseFreight:(next,previous)=>ops.commitPurchaseFreight(next,previous,{uid:uid??undefined})};};
  const ownerOps=setup(db),secondOps=setup(db2);
  // Two devices: a membership write between prequery and departure must invalidate the observed revision.
  // This exercises the shared membership protocol against the real Firestore emulator.
  const membership=loadIdentity('lib/operation/route-departure-readiness.ts');
  const routeA=firestore.doc(db,'routes','residual-route-race'),routeB=firestore.doc(db2,'routes','residual-route-race');
  await firestore.setDoc(routeA,{id:'residual-route-race',status:'aberta',updated_at:now});
  const observed=(await firestore.getDocFromServer(routeA)).data();
  const staleMembers=await firestore.getDocs(firestore.query(firestore.collection(db,'deliveries'),firestore.where('route_id','==','residual-route-race')));
  assert.equal(staleMembers.size,0);
  const newer=new Date(Date.parse(now)+1).toISOString();
  await firestore.runTransaction(db2,async tx=>{
    const current=(await tx.get(routeB)).data();
    membership.assertAssociationStartState(observed,current);
    tx.update(routeB,sanitizeForFirebase(membership.routeMembershipPatch(current,newer)));
    tx.set(firestore.doc(db2,'deliveries','residual-route-member'),{id:'residual-route-member',route_id:'residual-route-race',origin:'loja'});
  });
  await assert.rejects(()=>firestore.runTransaction(db,async tx=>{
    const current=(await tx.get(routeA)).data();
    if(current.updated_at!==observed.updated_at)throw Error('Revisão de rota alterada');
    tx.update(routeA,{started_at:now});
  }),/Revisão de rota alterada/);
  assert.equal((await firestore.getDocFromServer(routeA)).data().started_at,undefined);
  assert.equal((await firestore.getDocFromServer(firestore.doc(db,'deliveries','residual-route-member'))).data().route_id,'residual-route-race');

  // Actual transaction: one confirmed collection in the fixed driver's quota;
  // mismatched tariff, duplicate fee and malformed snapshot must write nothing.
  const quotaDriver='driver-fixed-quota';
  const quotaRule={type:'fixed_plus_variable',fixed_amount:100,threshold:15,extra_fee:7};
  await firestore.setDoc(firestore.doc(db,'motoboys',quotaDriver),{id:quotaDriver,name:'Fixo sintético',type:'fixo',active:true,settlement_required:true,payment_rule:quotaRule});
  const quotaPending=await ownerOps.commitPurchaseFreight(supply('quota-collection',quotaDriver),undefined);
  const quotaReceived=await ownerOps.commitPurchaseFreight({...quotaPending.supply,status:'recebido'},quotaPending.supply);
  const quotaAdjustment=quotaReceived.adjustment;
  assert(quotaAdjustment);
  const quotaOps=setup(db,[quotaAdjustment]);
  const quotaReceipt={...expense(quotaDriver),schema_version:4,amount:100,settlement_gross_amount:100,settlement_net_payable:100,settlement_excess_deductions:0,settlement_delivery_count:14,settlement_remunerable_count:15,settlement_included_collection_ids:[quotaAdjustment.id],settlement_driver_rule:{type:'fixo',payment_rule:quotaRule},settlement_adjustments:authority.settlementAdjustmentSnapshot([quotaAdjustment]),settlement_cash_balance:0,settlement_balance_disposition:'zero',settlement_cash_conference_confirmed:true,settlement_carry_forward:false};
  await assert.rejects(()=>quotaOps.close({...quotaReceipt,settlement_net_payable:125},[quotaAdjustment.id]),/Líquido/);
  await assert.rejects(()=>quotaOps.close({...quotaReceipt,settlement_included_collection_ids:[]},[quotaAdjustment.id]),/Coletas/);
  await firestore.updateDoc(firestore.doc(db,'motoboys',quotaDriver),{payment_rule:{...quotaRule,extra_fee:8}});
  await assert.rejects(()=>quotaOps.close(quotaReceipt,[quotaAdjustment.id]),/Regra de pagamento/);
  const quotaRef=firestore.doc(db,'operational_expenses',authority.settlementDocumentId(authority.settlementSourceId(quotaDriver,day)));
  assert.equal((await firestore.getDocFromServer(quotaRef)).exists(),false);
  assert.equal((await firestore.getDocFromServer(firestore.doc(db,'motoboy_adjustments',quotaAdjustment.id))).data().status,'pending');
  await firestore.updateDoc(firestore.doc(db,'motoboys',quotaDriver),{payment_rule:quotaRule});
  await quotaOps.close(quotaReceipt,[quotaAdjustment.id]);
  const quotaSaved=(await firestore.getDocFromServer(quotaRef)).data();
  assert.equal(quotaSaved.settlement_net_payable,100);
  assert.deepEqual(quotaSaved.settlement_included_collection_ids,[quotaAdjustment.id]);
  assert.equal((await firestore.getDocFromServer(firestore.doc(db,'motoboy_adjustments',quotaAdjustment.id))).data().status,'incorporated');
  console.log('Rota 0 quota: real emulator rejects duplicate payment and stale rule; atomic receipt confirmed.');
  const guarded=load(fs.readFileSync('lib/store/guardedEntityUpdate.ts','utf8'),{'firebase/firestore':{...firestore,runTransaction:(database,fn)=>firestore.runTransaction(database,tx=>fn({get:ref=>tx.get(ref),update:(ref,patch)=>tx.update(ref,sanitizeForFirebase(patch))}))}});
  await firestore.setDoc(firestore.doc(db,'customers','gold-revision-test'),{name:'Cliente sintético',updated_at:now});
  const revisionRace=await Promise.allSettled([guarded.guardedEntityUpdate(db,'customers','gold-revision-test',{name:'A',updated_at:guarded.nextEntityRevision(now)},now),guarded.guardedEntityUpdate(db2,'customers','gold-revision-test',{name:'B',updated_at:guarded.nextEntityRevision(now)},now)]);
  assert.equal(revisionRace.filter(x=>x.status==='fulfilled').length,1);
  const finalRevision=(await firestore.getDocFromServer(firestore.doc(db,'customers','gold-revision-test'))).data();
  assert.notEqual(finalRevision.updated_at,now);
  await assert.rejects(()=>guarded.guardedEntityUpdate(db,'customers','gold-revision-test',{name:'C'},now),/alterado/);
  await assertFails(guarded.guardedEntityUpdate(outsider,'customers','gold-revision-test',{name:'D'},finalRevision.updated_at));
  console.log('GOLD guarded edit: real Firestore race, stale rejection and owner rules passed.');
  // Exercise the EXACT transaction closure in the store, not a reimplemented mock.
  const begin=store.indexOf('const commitCritical = () => runTransaction(db, async (transaction) => {',store.indexOf('updateDelivery: async'));
  const endMarker='}).then(applied=>{customerProjectionApplied=applied;});';
  const end=store.indexOf(endMarker,begin)+endMarker.length;
  assert(begin>=0&&end>begin,'critical delivery transaction extracted');
  const criticalSource=store.slice(begin,end);
  const beverageCatalog=load(fs.readFileSync('lib/operation/beverage-normalization.ts','utf8'),{});
  const fin01=load(fs.readFileSync('lib/delivery-finance.ts','utf8'),{});
  const critical=load('export async function run(input){const membership=membershipReceipt();const {db,id,nextRouteId,routeChanged,isCompleting,isReopening,isReturning,deliveryToUpdate,pixRecord,linkedContactPatch,updatedCustomerData,customer,dataWithTimestamp,safeData,expectedUpdatedAt}=input;const updatedData=input.updatedData??{};const now=input.at??dataWithTimestamp.updated_at;const agreeingLater=Boolean(updatedData.deferred_payment)&&!deliveryToUpdate.deferred_payment;const exceptionalLimit=agreeingLater&&Boolean(updatedData.deferred_payment.limit_override);const customerLinkChanged=dataWithTimestamp.customer_id!==undefined&&dataWithTimestamp.customer_id!==deliveryToUpdate.customer_id;const nextDelivery={...deliveryToUpdate,...dataWithTimestamp};let criticalRemoteStartedAt=0,customerProjectionApplied=true;const conflictSnapshot={};const state={user:{uid:input.actorUid||owner},routes:input.routes||[]};const get=()=>({user:{uid:input.currentUid||owner}});'+criticalSource+';await commitCritical();return customerProjectionApplied;}',{},{
    ...firestore,...membership,...guards,...identity,...beverageCatalog,...fin01,...loadIdentity('lib/operation/receivables.ts'),owner,isSuperadminUid:uid=>uid===owner,syncOwnerStillCurrent,prepareSelectedPlaceOrder:loadIdentity('lib/customer-places-store.ts').prepareSelectedPlaceOrder,assertEntityRevision:guarded.assertEntityRevision,isDeliveryFulfillment:()=>true,isCancelledSiteDelivery:d=>d.site_order_status==='cancelado',sanitizeForFirebase,
    runTransaction:(database,fn)=>firestore.runTransaction(database,tx=>fn({get:ref=>tx.get(ref),set:(ref,data)=>tx.set(ref,sanitizeForFirebase(data)),update:(ref,data)=>tx.update(ref,sanitizeForFirebase(data))}))
  }).run;
  const routeId='gold-completion-route',customerId='gold-deleted-customer',deliveryId='gold-completion-order';
  const route={id:routeId,status:'aberta',started_at:now,updated_at:now};
  const original={id:deliveryId,route_id:routeId,customer_id:customerId,completed:false,updated_at:now,source_system:'dfl_site'};
  const patch={completed:true,completed_at:now,updated_at:guarded.nextEntityRevision(now),site_completion_sync_pending:true,operational_completion_source:'dfl_entregas'};
  const input={db,id:deliveryId,nextRouteId:routeId,routeChanged:false,isCompleting:true,isReopening:false,isReturning:false,deliveryToUpdate:original,pixRecord:null,linkedContactPatch:null,updatedCustomerData:{orderCount:1,totalSpent:56,updated_at:now},customer:{id:customerId},dataWithTimestamp:patch,safeData:patch};
  await firestore.setDoc(firestore.doc(db,'routes',routeId),route);
  await firestore.setDoc(firestore.doc(db,'deliveries',deliveryId),original);
  assert.equal(await critical(input),false,'missing derived customer projection cannot block confirmed delivery');
  assert.equal((await firestore.getDocFromServer(firestore.doc(db,'deliveries',deliveryId))).data().completed,true);
  assert.equal((await firestore.getDocFromServer(firestore.doc(db,'customers',customerId))).exists(),false,'do not recreate customer');
  await firestore.setDoc(firestore.doc(db,'deliveries',deliveryId),original);
  await assert.rejects(()=>critical({...input,linkedContactPatch:{id:customerId,expected:{},next:{phone:'34999990000'}}}),/Cadastro não está mais disponível/);
  assert.equal((await firestore.getDocFromServer(firestore.doc(db,'deliveries',deliveryId))).data().completed,false);
  await firestore.setDoc(firestore.doc(db,'customers',customerId),{id:customerId,name:'Cliente fictício',updated_at:now});
  await firestore.updateDoc(firestore.doc(db,'deliveries',deliveryId),{updated_at:guarded.nextEntityRevision(now)});
  await assert.rejects(()=>critical(input),/outro aparelho/);
  assert.equal((await firestore.getDocFromServer(firestore.doc(db,'deliveries',deliveryId))).data().completed,false);
  await firestore.setDoc(firestore.doc(db,'deliveries',deliveryId),original);
  await firestore.updateDoc(firestore.doc(db,'routes',routeId),{status:'fechada'});
  await assert.rejects(()=>critical(input),/rota/);
  await firestore.setDoc(firestore.doc(db,'routes',routeId),route);
  await assertFails(critical({...input,db:outsider}));
  assert.equal(await critical(input),true,'existing customer summary still commits atomically');
  assert.equal((await firestore.getDocFromServer(firestore.doc(db,'customers',customerId))).data().orderCount,1);
  await firestore.setDoc(firestore.doc(db,'deliveries',deliveryId),original);
  await firestore.setDoc(firestore.doc(db,'customers',customerId),{id:customerId,name:'Alias fictício',merged_into:'canonical',updated_at:now});
  assert.equal(await critical(input),false,'derived metrics never update an alias');
  assert.equal((await firestore.getDocFromServer(firestore.doc(db,'customers',customerId))).data().orderCount,undefined);
  await firestore.setDoc(firestore.doc(db,'deliveries',deliveryId),original);
  const newLink={customer_id:'missing-identity-fixture',updated_at:guarded.nextEntityRevision(now)};
  await assert.rejects(()=>critical({...input,isCompleting:false,dataWithTimestamp:newLink,safeData:newLink}),/Cadastro não está mais disponível/);
  assert.equal((await firestore.getDocFromServer(firestore.doc(db,'deliveries',deliveryId))).data().customer_id,customerId);
  console.log('GOLD completion: missing linked customer, alias protection, invalid new link, strict contact patch, stale revision, closed route, owner permission and valid atomic customer summary passed.');
  // Receber depois: liberação e limite valem pelo servidor, inclusive com dois aparelhos ao mesmo tempo.
  {
    const laterCustomer='later-customer',ref=firestore.doc(db,'customers',laterCustomer);
    const authority={allowed:true,limit_cents:10000,updated_at:now,actor_uid:owner,revision:0};
    const order=(id,value)=>({...original,id,customer_id:laterCustomer,value,customer_charge:value,payment_method:'pix',source_system:'manual'});
    const read=async id=>(await firestore.getDocFromServer(firestore.doc(db,'deliveries',id))).data();
    const attemptLater=async(id,value,{exception=false,database=db}={})=>{
      const base=order(id,value),deferred={at:patch.updated_at,actor_uid:owner,customer_id:laterCustomer,receipts:[],...(exception?{limit_override:{at:'',actor_uid:'',limit_cents:0,balance_before_cents:0,order_cents:0}}:{})};
      const change={...patch,site_completion_sync_pending:false,deferred_payment:deferred,payment_state:'pending',is_paid:false};
      return critical({...input,db:database,id,deliveryToUpdate:base,updatedData:{completed:true,deferred_payment:deferred},dataWithTimestamp:{...change},safeData:{...change},updatedCustomerData:{orderCount:1,updated_at:now},customer:{id:laterCustomer}});
    };
    const seed=async(rows)=>{for(const [id,value] of rows)await firestore.setDoc(firestore.doc(db,'deliveries',id),order(id,value));};
    await firestore.setDoc(ref,{id:laterCustomer,name:'Cliente fictício',updated_at:now,receivable_authority:authority});
    await seed([['later-a',80],['later-b',30]]);
    assert.equal(await attemptLater('later-a',80),true);
    assert.equal((await read('later-a')).deferred_payment.customer_id,laterCustomer);
    assert.equal((await firestore.getDocFromServer(ref)).data().receivable_authority.revision,1,'a concessão marca o cadastro');
    await assert.rejects(()=>attemptLater('later-b',30),/limite/);
    assert.equal((await read('later-b')).completed,false);
    assert.equal(await attemptLater('later-b',30,{exception:true}),true);
    const override=(await read('later-b')).deferred_payment.limit_override;
    assert.deepEqual([override.limit_cents,override.balance_before_cents,override.order_cents],[10000,8000,3000]);
    assert.equal((await firestore.getDocFromServer(ref)).data().receivable_authority.limit_cents,10000,'exceção não muda o limite');
    await firestore.setDoc(ref,{id:laterCustomer,name:'Cliente fictício',updated_at:now,receivable_authority:authority});
    for(const id of ['later-a','later-b'])await firestore.deleteDoc(firestore.doc(db,'deliveries',id));
    await seed([['later-c',60],['later-d',60]]);
    const race=await Promise.allSettled([attemptLater('later-c',60),attemptLater('later-d',60,{database:db2})]);
    assert.equal(race.filter(x=>x.status==='fulfilled').length,1,'duas concessões simultâneas não ultrapassam o limite');
    await firestore.updateDoc(ref,{'receivable_authority.allowed':false});
    await seed([['later-e',1]]);
    await assert.rejects(()=>attemptLater('later-e',1),/não está mais liberado/);
    console.log('RECEBER DEPOIS: limite no servidor, exceção por pedido, concorrência e revogação PASS');
  }
  // VI: exact production closure, two real emulator clients. Keep the previous
  // strict legacy fixture and exercise the new explicit completion intent.
  const originalVI={...original,id:'vi-first-attempt',value:56,customer_charge:56,payment_method:'pix'};
  const viRef=firestore.doc(db,'deliveries',originalVI.id);
  const viCustomer=firestore.doc(db,'customers',customerId);
  const revisionVI=new Date(Date.parse(now)+1).toISOString();
  const atVI=new Date(Date.parse(now)+1000).toISOString();
  const viPatch={...patch,updated_at:atVI,completed_at:atVI};
  const viInput={...input,id:originalVI.id,deliveryToUpdate:{...originalVI,is_expanded:true},updatedData:{completed:true},at:atVI,dataWithTimestamp:viPatch,safeData:viPatch};
  await firestore.setDoc(viCustomer,{id:customerId,name:'Cliente fictício',updated_at:now,orderCount:0});
  await firestore.setDoc(viRef,{...originalVI,updated_at:revisionVI});
  assert.equal(await critical(viInput),true,'first attempt reconciles only advancing revision');
  let viSaved=(await firestore.getDocFromServer(viRef)).data();
  assert.equal(viSaved.completed,true);
  assert.equal(viSaved.completed_at,atVI);
  assert.equal((await firestore.getDocFromServer(viCustomer)).data().orderCount,1);
  await assert.rejects(()=>critical(viInput),/outro aparelho/,'no duplicate completion');
  assert.equal((await firestore.getDocFromServer(viRef)).data().completed_at,atVI);
  for(const change of [{value:57},{customer_charge:57},{payment_method:'dinheiro'},{customer_id:'other'},{observation:'changed'}]){
    await firestore.setDoc(viRef,{...originalVI,...change,updated_at:revisionVI});
    await assert.rejects(()=>critical(viInput),/outro aparelho/);
    assert.equal((await firestore.getDocFromServer(viRef)).data().completed,false);
  }
  await firestore.setDoc(viRef,{...originalVI,updated_at:revisionVI});
  await assert.rejects(()=>critical({...viInput,expectedUpdatedAt:now}),/outro aparelho/);
  await assert.rejects(()=>critical({...viInput,currentUid:'other-account'}),/conta mudou/);
  await firestore.setDoc(viRef,{...originalVI,updated_at:revisionVI});
  const viRace=await Promise.allSettled([critical(viInput),critical({...viInput,db:db2})]);
  assert.equal(viRace.filter(x=>x.status==='fulfilled').length,1,'one real completion wins');
  assert.equal((await firestore.getDocFromServer(viRef)).data().completed_at,atVI);
  console.log('VI FIRST ATTEMPT: revision-only, material conflicts, explicit CAS, session isolation, concurrent writes PASS');
  // Actual Firestore write with an intentionally lost transport response.
  // The wrapper reads the same document and must never execute a second write.
  const confirmation=load(fs.readFileSync('lib/operation/critical-write-confirmation.ts','utf8'));
  const attempt='0123456789abcdef0123456789abcdef',ackPatch={...viPatch,completion_operation_id:attempt};
  await firestore.setDoc(viRef,{...originalVI,updated_at:revisionVI});
  let ackWrites=0,ackReads=0;
  const lostAck=Object.assign(Error('synthetic response lost after real commit'),{code:'unavailable'});
  const recovered=await confirmation.confirmCriticalWrite({
    stillCurrent:()=>true,
    persist:async()=>{ackWrites++;await critical({...viInput,dataWithTimestamp:ackPatch,safeData:ackPatch});throw lostAck;},
    readVerified:async()=>{ackReads++;const row=(await firestore.getDocFromServer(viRef)).data();return confirmation.confirmsSiteCompletion(row,{id:originalVI.id,attempt,at:atVI})?row:null;}
  });
  assert.equal(ackWrites,1);assert.equal(ackReads,1);assert.equal(recovered.completed_at,atVI);
  assert.equal((await firestore.getDocFromServer(viCustomer)).data().orderCount,1);
  await assert.rejects(()=>confirmation.confirmCriticalWrite({
    stillCurrent:()=>true,persist:async()=>{throw lostAck;},
    readVerified:async()=>{const row=(await firestore.getDocFromServer(viRef)).data();return confirmation.confirmsSiteCompletion(row,{id:originalVI.id,attempt:'other-attempt',at:atVI})?row:null;}
  }),/Não foi possível confirmar/,'same final state is not proof of this attempt');
  console.log('VI ACK readback: actual commit, one read, no replay, mismatched attempt rejected');
  // The exact production departure transaction and readback closure.
  // Only transport loss is injected; persistence and races use the real emulator.
  const departureBegin=store.indexOf("const saved=await queueEntityWrite('routes',routeId,async()=>{",store.indexOf('startRoute: async'));
  const departureEnd=store.indexOf('departureConfirmed=true;',departureBegin);
  assert(departureBegin>0&&departureEnd>departureBegin);
  const departureSource=store.slice(departureBegin,departureEnd);
  const time=loadIdentity('lib/operational-time.ts'),site=loadIdentity('lib/integration/site-order.ts'),schedule=loadIdentity('lib/scheduled-delivery.ts');
  const departure=async({database=db,current,routeDeliveries,departureAttempt,loseAck=false,currentUid=owner})=>{
    let transactionCalls=0,readbacks=0;
    const signature=membership.routeDepartureSignature(current,routeDeliveries);
    const run=load('export async function run(input){const {db,current,routeDeliveries,departureAttempt,signature,currentUid}=input;const routeId=current.id;const actor={uid:owner};const audit={started_by_uid:owner,started_by_name:"Operador sintético"};const get=()=>({user:{uid:currentUid}});'+departureSource+'return saved;}',{},{
      ...firestore,...membership,...guards,...guarded,...confirmation,...time,...site,...schedule,owner,syncOwnerStillCurrent,sanitizeForFirebase,
      queueEntityWrite:(_collection,_id,work)=>work(),
      getDocFromServer:ref=>{readbacks++;return firestore.getDocFromServer(ref);},
      runTransaction:async(database,fn)=>{transactionCalls++;const value=await firestore.runTransaction(database,tx=>fn({get:ref=>tx.get(ref),update:(ref,patch)=>tx.update(ref,sanitizeForFirebase(patch))}));if(loseAck)throw lostAck;return value;}
    }).run;
    const saved=await run({db:database,current,routeDeliveries,departureAttempt,signature,currentUid});
    return {saved,transactionCalls,readbacks};
  };
  const viRoute={id:'vi-departure-real',name:'Rota sintética',status:'aberta',motoboy_id:'fixture-courier',motoboy_name:'Entregador',change_money:0,updated_at:now};
  const viMember={id:'vi-departure-member',route_id:viRoute.id,origin:'loja',fulfillment_mode:'delivery',completed:false,customer_id:'fixture-client',payment_method:'dinheiro',value:30,customer_charge:30,updated_at:now};
  const vr=firestore.doc(db,'routes',viRoute.id),vmember=firestore.doc(db,'deliveries',viMember.id);
  const resetDeparture=async(routePatch={},memberPatch={})=>{
    await firestore.setDoc(vr,{...viRoute,...routePatch});
    await firestore.setDoc(vmember,{...viMember,...memberPatch});
  };
  await resetDeparture({updated_at:revisionVI},{updated_at:revisionVI});
  const departureInput={current:viRoute,routeDeliveries:[{...viMember,is_expanded:true}],departureAttempt:attempt};
  const dispatched=await departure({...departureInput,loseAck:true});
  const persistedDeparture=(await firestore.getDocFromServer(vr)).data();
  assert.equal(dispatched.transactionCalls,1);assert.equal(dispatched.readbacks,1);
  assert.equal(dispatched.saved.departure_operation_id,attempt);
  assert.equal(persistedDeparture.started_at,persistedDeparture.departure_time);
  assert.equal(persistedDeparture.departure_ready_signature,membership.routeDepartureSignature(viRoute,[{...viMember,updated_at:revisionVI}]));
  await assert.rejects(()=>departure({...departureInput,departureAttempt:'other-attempt'}),/rota mudou/i);
  assert.equal((await firestore.getDocFromServer(vr)).data().departure_operation_id,attempt);
  for(const change of [{value:31},{customer_charge:31},{observation:'Nova instrução'},{route_id:'other-route'}]){
    await resetDeparture({}, {...change,updated_at:revisionVI});
    await assert.rejects(()=>departure(departureInput),/rota mudou/i);
    assert.equal((await firestore.getDocFromServer(vr)).data().started_at,undefined);
  }
  await resetDeparture({motoboy_id:'other-courier',updated_at:revisionVI});
  await assert.rejects(()=>departure(departureInput),/rota mudou/i);
  await resetDeparture();
  await assert.rejects(()=>departure({...departureInput,currentUid:'other-account'}),/conta mudou/);
  const departureRace=await Promise.allSettled([departure(departureInput),departure({...departureInput,database:db2,departureAttempt:'second-attempt'})]);
  assert.equal(departureRace.filter(x=>x.status==='fulfilled').length,1,'one physical departure wins');
  const winner=departureRace.find(x=>x.status==='fulfilled').value;
  assert.equal(winner.readbacks,0,'normal confirmed path does not read back');
  assert.equal((await firestore.getDocFromServer(vr)).data().departure_operation_id,winner.saved.departure_operation_id);
  console.log('VI DEPARTURE: exact production transaction, first attempt, lost response, actual two-client race, material conflict and session protection PASS');
  // Explicit draft CAS is exercised using the very same real store transaction.
  const editId='gold-form-revision-order',formBase={id:editId,route_id:routeId,completed:false,source_system:'dfl_entregas',observation:'original'};
  const ref=firestore.doc(db,'deliveries',editId);
  await firestore.setDoc(ref,formBase);
  const newRevision=guarded.nextEntityRevision(null);
  const editPatch={observation:'first edit',updated_at:newRevision};
  const editInput={...input,id:editId,isCompleting:false,deliveryToUpdate:formBase,customer:null,updatedCustomerData:undefined,expectedUpdatedAt:null,dataWithTimestamp:editPatch,safeData:editPatch};
  assert.equal(await critical(editInput),true);
  await assert.rejects(()=>critical({...editInput,safeData:{observation:'stale legacy draft'}}),/alterado/);
  assert.equal((await firestore.getDocFromServer(ref)).data().observation,'first edit');
  // New beverage link must resolve to the intended active unit product in the same transaction.
  const beverageId='gold-beverage-link-order',productId='gold-beverage-product';
  const beverageBase={...formBase,id:beverageId};
  const beverageRef=firestore.doc(db,'deliveries',beverageId);
  const productRef=firestore.doc(db,'stock_products',productId);
  await firestore.setDoc(beverageRef,beverageBase);
  const link={name:'COCA 2L',product_id:productId,product_name:'Coca 2L',qty:2,unit:'un'};
  const beveragePatch={drinks:'2x COCA 2L',drinks_catalog_links:[link],updated_at:guarded.nextEntityRevision(null)};
  const beverageInput={...editInput,id:beverageId,deliveryToUpdate:beverageBase,dataWithTimestamp:beveragePatch,safeData:beveragePatch};
  await assert.rejects(()=>critical(beverageInput),/não está mais disponível/);
  assert.equal((await firestore.getDocFromServer(beverageRef)).data().drinks,undefined);
  await firestore.setDoc(productRef,{id:productId,name:'Coca 2L',unit:'un',active:false,quantity:12});
  await assert.rejects(()=>critical(beverageInput),/não está mais disponível/);
  await firestore.updateDoc(productRef,{active:true});
  assert.equal(await critical(beverageInput),true);
  assert.equal((await firestore.getDocFromServer(beverageRef)).data().drinks_catalog_links[0].product_id,productId);
  assert.equal((await firestore.getDocFromServer(productRef)).data().quantity,12,'ordering a beverage does not deduct stock');
  console.log('GOLD beverage relation: missing/inactive denied, active persisted, inventory unchanged.');
  const opened={...formBase,...editPatch},r1={observation:'winner A',updated_at:guarded.nextEntityRevision(newRevision)},r2={observation:'winner B',updated_at:guarded.nextEntityRevision(newRevision)};
  const raced=await Promise.allSettled([critical({...editInput,deliveryToUpdate:opened,expectedUpdatedAt:newRevision,dataWithTimestamp:r1,safeData:r1}),critical({...editInput,db:db2,deliveryToUpdate:opened,expectedUpdatedAt:newRevision,dataWithTimestamp:r2,safeData:r2})]);
  assert.equal(raced.filter(x=>x.status==='fulfilled').length,1,'one explicitly opened revision may commit');
  const actual=(await firestore.getDocFromServer(ref)).data();assert(['winner A','winner B'].includes(actual.observation));
  console.log('GOLD FORM real store CAS: legacy null revision, stale rejection, concurrent editors passed.');
  // FIN01: use the same production closure and real Firestore transactions.
  // No synthetic proof bypass: stale financial fields with identical revision
  // must still be rejected, and concurrent conversions commit one outbox only.
  const cashOrderId='site_fin01_emulator',cashId='site-order-v1__'+cashOrderId;
  const cashBase={id:cashId,route_id:'',completed:false,source_system:'dfl_site',external_order_id:cashOrderId,fulfillment_mode:'delivery',payment_method:'dinheiro',payment_state:'collect_on_delivery',is_paid:false,value:63,customer_charge:63,change_for:100,site_order_status:'Pronto',site_order_commercial:{payment_method_raw:'dinheiro',total:63,change_for:100},updated_at:now};
  const cashRef=firestore.doc(db,'deliveries',cashId);
  const cashAt=guarded.nextEntityRevision(now);
  const cashProof=fin01.buildSiteCashPixProof(cashBase,cashAt);
  const cashPatch={payment_method:'pix',payment_state:'paid',is_paid:true,site_payment_confirmed_at:cashAt,site_cash_pix_conversion_v1:cashProof,updated_at:cashAt};
  const cashBuilder=loadIdentity('lib/integration/atomicPixRecord.ts');
  const cashRecord=await cashBuilder.buildAtomicSitePixRecord({...cashBase,...cashPatch},cashAt);
  const cashOutRef=firestore.doc(db,'integration_outbox',encodeURIComponent(cashRecord.event_id));
  const cashInput={...editInput,id:cashId,nextRouteId:'',deliveryToUpdate:cashBase,expectedUpdatedAt:now,pixRecord:cashRecord,dataWithTimestamp:cashPatch,safeData:{...cashPatch,change_for:null}};
  await firestore.setDoc(cashRef,{...cashBase,change_for:90});
  await assert.rejects(()=>critical(cashInput),/prova do pedido em dinheiro mudou/);
  assert.equal((await firestore.getDocFromServer(cashRef)).data().payment_method,'dinheiro');
  assert.equal((await firestore.getDocFromServer(cashOutRef)).exists(),false);
  await firestore.setDoc(cashRef,cashBase);
  await assertFails(critical({...cashInput,db:outsider}));
  const cashRace=await Promise.allSettled([critical(cashInput),critical({...cashInput,db:db2})]);
  assert.equal(cashRace.filter(x=>x.status==='fulfilled').length,1);
  const cashSaved=(await firestore.getDocFromServer(cashRef)).data();
  assert.equal(cashSaved.payment_method,'pix');assert.equal(cashSaved.is_paid,true);
  assert.equal(cashSaved.change_for,null);assert.deepEqual(cashSaved.site_cash_pix_conversion_v1,sanitizeForFirebase(cashProof));
  const cashOut=(await firestore.getDocFromServer(cashOutRef)).data();
  assert.equal(cashOut.event_id,cashRecord.event_id);assert.equal(cashOut.payload.cashToPixV1,true);
  await assert.rejects(()=>critical(cashInput),/Confirmação Pix já registrada|outro aparelho|pedido em dinheiro/);
  assert.deepEqual((await firestore.getDocFromServer(cashOutRef)).data(),cashOut);
  console.log('FIN01 GOLD real Firestore: changed cash proof rejected, owner-only, concurrent confirmation and atomic outbox replay passed.');
  const placeDomain=loadIdentity('lib/customer-places.ts'),placeRepo=loadIdentity('lib/customer-places-store.ts').createPlaceRepository(db,()=>{});
  const loc=(await placeRepo.create({...placeDomain.EMPTY_PLACE,name:'Local edição sintético',street:'Rua Edição',number:'150',neighborhood:'Bairro Teste',city:'Cidade Teste',uf:'MG'})).place;
  const placeCustomer='gold-edit-place-customer',placeAddress='Rua Edição, 150 - Bairro Teste';
  await firestore.setDoc(firestore.doc(db,'customers',placeCustomer),{id:placeCustomer,name:'Pessoa sintética',addresses:[{id:'dest-a',address:'Rua Diferente, 1',primary:true},{id:'dest-b',address:placeAddress,primary:false}]});
  const bound=await placeRepo.bind({placeId:loc.id,customerId:placeCustomer,addressId:'dest-b',addressSnapshot:placeAddress,unit:{kind:'apartamento',tower:'Torre B',number:'202'},expectedBinding:null,confirmMove:false});
  const selection={placeId:loc.id,bindingId:bound.id,unitId:bound.unit_id,customerId:placeCustomer,addressId:'dest-b',addressSnapshot:placeAddress,unitLabel:'Torre B · Apartamento 202'};
  const placeBase={...formBase,id:'gold-edit-place-order',customer_id:placeCustomer,customer_name:'Pessoa sintética',fulfillment_mode:'delivery',address_string:'Rua Diferente, 1'};
  const placeOrderRef=firestore.doc(db,'deliveries',placeBase.id),placeHistoryRef=firestore.doc(db,'customer_place_orders',await placeDomain.orderDocumentId(placeBase.id));
  await firestore.setDoc(placeOrderRef,placeBase);
  const placePatch={address_string:placeAddress,selected_place:selection,updated_at:guarded.nextEntityRevision(null)};
  const placeInput={...editInput,id:placeBase.id,deliveryToUpdate:placeBase,dataWithTimestamp:placePatch,safeData:placePatch};
  await assert.rejects(()=>critical({...placeInput,currentUid:'other-account'}),/conta mudou/);
  assert.equal((await firestore.getDocFromServer(placeHistoryRef)).exists(),false);
  const wrongUnit={...placePatch,selected_place:{...selection,unitId:'unit-'+'f'.repeat(64)}};
  await assert.rejects(()=>critical({...placeInput,dataWithTimestamp:wrongUnit,safeData:wrongUnit}),/vínculo do local mudou/);
  assert.equal((await firestore.getDocFromServer(placeOrderRef)).data().address_string,placeBase.address_string);
  assert.equal((await firestore.getDocFromServer(placeHistoryRef)).exists(),false);
  assert.equal(await critical(placeInput),true);
  const savedRelation=(await firestore.getDocFromServer(placeHistoryRef)).data();
  assert.equal(savedRelation.unit_id,selection.unitId);assert.equal(savedRelation.address_id,'dest-b');
  assert.deepEqual((await firestore.getDocFromServer(placeOrderRef)).data().selected_place,selection);
  const editedPlace=(await firestore.getDocFromServer(placeOrderRef)).data();
  const observationPatch={observation:'later unrelated edit',updated_at:guarded.nextEntityRevision(editedPlace.updated_at)};
  await critical({...placeInput,deliveryToUpdate:editedPlace,expectedUpdatedAt:editedPlace.updated_at,dataWithTimestamp:observationPatch,safeData:observationPatch});
  assert.deepEqual((await firestore.getDocFromServer(placeHistoryRef)).data(),savedRelation,'unrelated edit does not rewrite historical link');
  console.log('GOLD OP10B EDIT: real CAS, selected unit, account switch, stale relation and immutable historical receipt passed.');
  // Exercise the real owner-profile store against owner-only emulator rules.
  const profilePolicy=load(fs.readFileSync('lib/operation/owner-profile.ts','utf8'),{},{URL});
  const profileStore=database=>load(fs.readFileSync('store/useOwnerProfile.ts','utf8'),{
    zustand:require('zustand'),
    'firebase/firestore':{...firestore,runTransaction:(db,fn)=>firestore.runTransaction(db,tx=>fn({get:ref=>tx.get(ref),set:(ref,data)=>tx.set(ref,sanitizeForFirebase(data))}))},
    '@/lib/firebase':{db:database,auth:{currentUser:{uid:owner}}},
    '@/lib/access/roles':{isSuperadminUid:uid=>uid===owner},
    '@/lib/operation/owner-profile':profilePolicy
  }).useOwnerProfile;
  await firestore.setDoc(firestore.doc(db,'team_members','profile-test'),{id:'profile-test',active:true,name:'Pessoa fictícia'});
  const profileA=profileStore(db),profileB=profileStore(db2);
  await Promise.all([profileA.getState().load(owner),profileB.getState().load(owner)]);
  assert.equal(profileA.getState().status,'ready');assert.equal(profileB.getState().status,'ready');
  const raceProfile=await Promise.allSettled([profileA.getState().save({linkedMemberId:'profile-test',photoData:'data:image/jpeg;base64,YWJj'}),profileB.getState().save({linkedMemberId:'profile-test'})]);
  assert.equal(raceProfile.filter(x=>x.status==='fulfilled').length,1);
  const savedProfile=(await firestore.getDocFromServer(firestore.doc(db,'store','owner_profile'))).data();
  assert.equal(savedProfile.revision,1);assert.equal(savedProfile.linkedMemberId,'profile-test');
  await assertFails(firestore.getDocFromServer(firestore.doc(outsider,'store','owner_profile')));
  await assertFails(firestore.getDocFromServer(firestore.doc(anon,'store','owner_profile')));
  await profileB.getState().load(owner);await profileB.getState().save({photoData:null});
  assert.equal((await firestore.getDocFromServer(firestore.doc(db,'store','owner_profile'))).data().revision,2);
  console.log('R85 owner profile: transaction race, linked ID, read denial and reset passed.');
  for(const id of ['driver-a','driver-b','driver-race','driver-advance','driver-collection-gold']){
   await firestore.setDoc(firestore.doc(db,'motoboys',id),{id,name:'Motoboy fictício',active:true,settlement_required:true});
  }
  const advance={id:'advance-synthetic',kind:'advance',direction:'deduction',description:'Adiantamento fictício',amount:35,motoboy_id:'driver-advance',motoboy_name:'Motoboy fictício',operational_date:day,status:'pending',author_uid:owner,created_at:now,updated_at:now};
  await ownerOps.addAdjustment(advance);
  await secondOps.addAdjustment(advance);
  await assert.rejects(()=>secondOps.addAdjustment({...advance,amount:36}),/já foi registrado/);
  await assert.rejects(()=>secondOps.close(expense('driver-advance'),[]),/ajustes novos/);
  const indexedDriver=(await firestore.getDocFromServer(firestore.doc(db,'motoboys','driver-advance'))).data();
  assert.deepEqual(indexedDriver.settlement_pending_by_date[day],[advance.id]);
  await setup(db,[advance]).close({...expense('driver-advance'),settlement_adjustments:authority.settlementAdjustmentSnapshot([advance]),settlement_net_payable:0},[advance.id]);
  assert.equal((await firestore.getDocFromServer(firestore.doc(db,'motoboy_adjustments',advance.id))).data().status,'incorporated');
  assert.deepEqual((await firestore.getDocFromServer(firestore.doc(db,'motoboys','driver-advance'))).data().settlement_pending_by_date,{});
  console.log('Advance: replay, conflicting amount, stale closure and atomic incorporation passed.');
  const start=await ownerOps.commitPurchaseFreight(supply('test-collection','driver-a'),undefined);
  const retry=await secondOps.commitPurchaseFreight(supply('test-collection','driver-a'),undefined);
  assert.equal(retry.supply.id,start.supply.id);
  await assert.rejects(()=>secondOps.commitPurchaseFreight(supply('test-collection','driver-a',{transport_amount:26,total_amount:126}),undefined),/dados diferentes/);
  await assert.rejects(()=>setup(db,[],owner,()=> 'switched-test').commitPurchaseFreight(supply('switched-collection','driver-a'),undefined),/conta mudou/);
  assert.equal((await firestore.getDocFromServer(firestore.doc(db,'stock_supplies','switched-collection'))).exists(),false);
  await assert.rejects(()=>secondOps.close(expense('driver-a'),[]),/coleta/);
  const moved=await ownerOps.commitPurchaseFreight({...start.supply,freight_motoboy_id:'driver-b'},start.supply);
  const readDriver=async id=>(await firestore.getDocFromServer(firestore.doc(db,'motoboys',id))).data();
  assert.deepEqual((await readDriver('driver-a')).freight_pending_by_date,{});
  assert.deepEqual((await readDriver('driver-b')).freight_pending_by_date[day],[freight.freightPostingId(moved.supply.id)]);
  await assert.rejects(()=>secondOps.close(expense('driver-b'),[]),/coleta/);
  const received=await ownerOps.commitPurchaseFreight({...moved.supply,status:'recebido'},moved.supply);
  const closedOps=setup(db2,[received.adjustment]);
  await closedOps.close({...expense('driver-b'),settlement_adjustments:authority.settlementAdjustmentSnapshot([received.adjustment]),settlement_net_payable:25},[received.adjustment.id]);
  assert.equal((await firestore.getDocFromServer(firestore.doc(db,'motoboy_adjustments',received.adjustment.id))).data().status,'incorporated');
  assert.deepEqual((await readDriver('driver-b')).freight_pending_by_date,{});
  const confirmedReplay=await secondOps.commitPurchaseFreight({...moved.supply,status:'recebido'},undefined);
  assert.equal(confirmedReplay.supply.id,received.supply.id);assert.equal(confirmedReplay.adjustment,undefined,'same receipt can be read after settlement closure');
  await assert.rejects(()=>ownerOps.commitPurchaseFreight(supply('late-collection','driver-b'),undefined),/acerto/);
  const cancellable=await ownerOps.commitPurchaseFreight(supply('cancel-collection','driver-a'),undefined);
  await ownerOps.deleteUnpostedStockSupply(cancellable.supply.id);
  assert.deepEqual((await readDriver('driver-a')).freight_pending_by_date,{});
  await assertFails(setup(outsider,[],'staff-test').commitPurchaseFreight(supply('staff-collection','driver-a'),undefined));
  await assert.rejects(()=>setup(anon,[],null).commitPurchaseFreight(supply('anon-uber','driver-a',{freight_kind:'uber',status:'recebido'}),undefined),/conta mudou/);
  await assertFails(firestore.setDoc(firestore.doc(anon,'stock_supplies','anon-uber'),supply('anon-uber','driver-a',{freight_kind:'uber',status:'recebido'})));
  const uber=await ownerOps.commitPurchaseFreight(supply('uber-collection','driver-a',{freight_kind:'uber',status:'recebido'}),undefined);
  const replayUber=await secondOps.commitPurchaseFreight(supply('uber-collection','driver-a',{freight_kind:'uber',status:'recebido'}),undefined);
  assert.equal(replayUber.supply.id,uber.supply.id);assert.equal(replayUber.expense,undefined,'replay never generates a second expense');
  const stored=(await firestore.getDocFromServer(firestore.doc(db,'operational_expenses',uber.expense.id))).data();
  assert.equal(freight.stockPurchaseAccountingTotal(uber.supply)+stored.amount,125);
  const correction={expectedUpdatedAt:stored.updated_at,amount:29,reason:'Recibo real'};
  const actor={uid:owner,name:'Operador laboratório'};
  await assertFails(setup(outsider).commitLinkedUberCorrection(uber.expense.id,correction,actor));
  const correctedRace=await Promise.allSettled([
    ownerOps.commitLinkedUberCorrection(uber.expense.id,correction,actor),
    secondOps.commitLinkedUberCorrection(uber.expense.id,{...correction,amount:31},actor)
  ]);
  assert.equal(correctedRace.filter(x=>x.status==='fulfilled').length,1);
  const correctedExpense=(await firestore.getDocFromServer(firestore.doc(db,'operational_expenses',uber.expense.id))).data();
  const correctedSupply=(await firestore.getDocFromServer(firestore.doc(db,'stock_supplies',uber.supply.id))).data();
  assert.equal(correctedSupply.transport_amount,correctedExpense.amount);
  assert.equal(correctedSupply.total_amount,100+correctedExpense.amount);
  assert.equal(freight.stockPurchaseAccountingTotal(correctedSupply),100);
  assert.equal(correctedExpense.freight_corrections.length,1);
  assert.equal(correctedExpense.freight_corrections[0].previous_amount,25);
  // Actual stock receipt/integration and correction closures, with real Firestore races.
  const integrateStart=store.indexOf('integrateStockSupply: async (id,expectedUpdatedAt) => {')+'integrateStockSupply: '.length;
  const integrateEnd=store.indexOf('\n\n      reverseStockSupply: async',integrateStart);
  const reviseStart=store.indexOf('reviseStockCollection: async(id,input)=>{')+'reviseStockCollection: '.length;
  const reviseEnd=store.indexOf('\n\n      deleteStockSupply: async',reviseStart);
  assert(integrateEnd>integrateStart&&reviseEnd>reviseStart);
  const integrationClosure=store.slice(integrateStart,integrateEnd).trim().replace(/,$/,'');
  const revisionClosure=store.slice(reviseStart,reviseEnd).trim().replace(/,$/,'');
  const receiptGuard=loadIdentity('lib/operation/purchase-receipt.ts');
  const ledger=loadIdentity('lib/stock-supply-ledger.ts');
  const collectionOps=(database,uid=owner,currentUid=()=>uid)=>load(fragment+'\nexport const integrate='+integrationClosure+';\nexport const revise='+revisionClosure+';',{},{
    ...firestore,...freight,...authority,...purchaseAuthority,...guarded,...receiptGuard,...ledger,syncOwnerStillCurrent,
    db:database,dateKey,sanitizeForFirebase,useAppStore:{getState:()=>({user:{uid:currentUid()}})},
    get:()=>({user:{uid:currentUid()},stockSupplies:[],stockProducts:[],stockMovements:[],motoboyAdjustments:[]}),set:()=>{},
    isSuperadminUid:id=>id===owner,waitForStockSupplyWrite:async()=>{},beginOperationalWrite:()=>null,finishOperationalWrite:()=>{},recordActionLatency:()=>{},cancelStockSupplyCheckReminder:async()=>{},
    runTransaction:(database,fn)=>firestore.runTransaction(database,tx=>fn({get:ref=>tx.get(ref),set:(ref,data)=>tx.set(ref,sanitizeForFirebase(data)),update:(ref,data)=>tx.update(ref,sanitizeForFirebase(data)),delete:ref=>tx.delete(ref)}))
  });
  const collectionId='gold-physical-collection',stockId='gold-physical-product',collectionDriver='driver-collection-gold';
  const productDoc=firestore.doc(db,'stock_products',stockId),supplyDoc=firestore.doc(db,'stock_supplies',collectionId);
  const feeDoc=firestore.doc(db,'motoboy_adjustments',freight.freightPostingId(collectionId));
  const movementDoc=firestore.doc(db,'stock_movements','supply-'+collectionId+'-line-a');
  const readDoc=async ref=>(await firestore.getDocFromServer(ref)).data();
  await firestore.setDoc(productDoc,{id:stockId,name:'Pão sintético',unit:'un',current_quantity:5,average_cost:10,active:true});
  const pendingCollection=await ownerOps.commitPurchaseFreight(supply(collectionId,collectionDriver,{items:[{id:'line-a',name:'Pão sintético',stock_product_id:stockId,quantity:2,unit:'un',unit_price:50,total_price:100}],observation:'Retirar no balcão'}),undefined);
  await assert.rejects(()=>collectionOps(db).integrate(collectionId,pendingCollection.supply.updated_at),/frete|recebida/);
  assert.equal((await readDoc(productDoc)).current_quantity,5);
  const receiptCandidate={...pendingCollection.supply,status:'recebido',received_at:now,updated_at:guarded.nextEntityRevision(pendingCollection.supply.updated_at)};
  const receiptRace=await Promise.allSettled([ownerOps.commitPurchaseFreight(receiptCandidate,pendingCollection.supply),secondOps.commitPurchaseFreight(receiptCandidate,pendingCollection.supply)]);
  assert.equal(receiptRace.filter(x=>x.status==='fulfilled').length,1,'one physical receipt and fee commit');
  const recorded=await readDoc(supplyDoc);
  assert.equal(recorded.status,'recebido');assert.equal((await readDoc(feeDoc)).amount,25);
  assert.equal((await readDoc(productDoc)).current_quantity,5,'receipt alone is not stock entry');
  assert.equal((await firestore.getDocFromServer(movementDoc)).exists(),false);
  await assert.rejects(()=>collectionOps(db).integrate(collectionId,pendingCollection.supply.updated_at),/alterad/);
  const integrateRace=await Promise.allSettled([collectionOps(db).integrate(collectionId,recorded.updated_at),collectionOps(db2).integrate(collectionId,recorded.updated_at)]);
  assert(integrateRace.some(x=>x.status==='fulfilled'));
  const integratedCollection=await readDoc(supplyDoc);
  assert.equal(integratedCollection.status,'conferido');assert(integratedCollection.stock_integrated_at);
  assert.equal((await readDoc(productDoc)).current_quantity,7);
  assert.equal((await readDoc(movementDoc)).quantity,2);
  const movementBefore=await readDoc(movementDoc);
  await collectionOps(db2).integrate(collectionId,integratedCollection.updated_at);
  assert.equal((await readDoc(productDoc)).current_quantity,7,'replay never adds stock twice');
  assert.deepEqual(await readDoc(movementDoc),movementBefore);
  const revisionInput={expectedUpdatedAt:integratedCollection.updated_at,amount:27,paymentState:'paid',paymentAmount:0,reason:'Taxa conferida'};
  const correctionRace=await Promise.allSettled([collectionOps(db).revise(collectionId,revisionInput),collectionOps(db2).revise(collectionId,{...revisionInput,amount:28})]);
  assert.equal(correctionRace.filter(x=>x.status==='fulfilled').length,1);
  const correctedCollection=await readDoc(supplyDoc),correctedFee=await readDoc(feeDoc);
  assert.equal(correctedCollection.transport_amount,correctedFee.amount);
  assert.equal(correctedCollection.total_amount,100+correctedFee.amount);
  assert.equal(correctedCollection.stock_integrated_at,integratedCollection.stock_integrated_at);
  assert.equal(correctedCollection.collection_corrections.length,1);
  assert.equal(correctedCollection.observation,'Retirar no balcão');
  assert.equal((await readDoc(productDoc)).current_quantity,7);
  assert.deepEqual(await readDoc(movementDoc),movementBefore);
  await setup(db,[correctedFee]).close({...expense(collectionDriver),settlement_adjustments:authority.settlementAdjustmentSnapshot([correctedFee]),settlement_net_payable:correctedFee.amount},[correctedFee.id]);
  await assert.rejects(()=>collectionOps(db2).revise(collectionId,{...revisionInput,expectedUpdatedAt:correctedCollection.updated_at,amount:29}),/Acerto já fechado/);
  assert.equal((await readDoc(feeDoc)).status,'incorporated');
  assert.equal((await readDoc(supplyDoc)).collection_corrections.length,1);
  const linkedFees=await firestore.getDocs(firestore.query(firestore.collection(db,'motoboy_adjustments'),firestore.where('stock_supply_id','==',collectionId)));
  const linkedMovements=await firestore.getDocs(firestore.query(firestore.collection(db,'stock_movements'),firestore.where('supply_id','==',collectionId)));
  assert.equal(linkedFees.size,1);assert.equal(linkedMovements.size,1);
  console.log('GOLD Rota 0: receipt race, stock replay, correction race and closed settlement passed.');
  const race=await Promise.allSettled([ownerOps.commitPurchaseFreight(supply('racing-collection','driver-race'),undefined),secondOps.close(expense('driver-race'),[])]);
  assert.equal(race.filter(x=>x.status==='fulfilled').length,1,'exactly one concurrent operation may win');
  const finalDriver=await readDriver('driver-race');
  const settlement=await firestore.getDocFromServer(firestore.doc(db,'operational_expenses',authority.settlementDocumentId(authority.settlementSourceId('driver-race',day))));
  const purchase=await firestore.getDocFromServer(firestore.doc(db,'stock_supplies','racing-collection'));
  assert.notEqual(settlement.exists(),purchase.exists());
  assert.equal(Boolean(finalDriver.freight_pending_by_date?.[day]?.length),purchase.exists());
  console.log('R85 FIRESTORE REAL EMULATOR: owner-only, reservation, move, receive, delete, close, Uber, access denial and concurrent settlement passed.');
 }finally{await env.cleanup();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
