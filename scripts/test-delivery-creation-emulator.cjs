'use strict';
// Guardian IV: production addDelivery/addDeliveries closures against real Firestore.
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),path=require('node:path'),vm=require('node:vm');
const {initializeTestEnvironment,assertFails}=require('@firebase/rules-unit-testing');
const firestore=require('firebase/firestore');
if(!globalThis.crypto)Object.defineProperty(globalThis,'crypto',{value:require('node:crypto').webcrypto});
const project='demo-dfl-entregas-r44-owner';
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8094');
assert.equal(process.env.GCLOUD_PROJECT,project);
for(const k of ['NEXT_PUBLIC_FIREBASE_PROJECT_ID','FIREBASE_PROJECT_ID','GOOGLE_APPLICATION_CREDENTIALS'])assert.equal(process.env[k]||'','');
const owner=fs.readFileSync('security/firestore.v111-r23-owner-only.rules','utf8').match(/request\.auth\.uid == '([^']+)'/)[1];
const cache=new Map();
function load(file){
 file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;
 const m={exports:{}};cache.set(file,m);
 const source=fs.readFileSync(file,'utf8');
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','module','exports',js)(id=>{
  if(id==='firebase/firestore')return firestore;
  if(!id.startsWith('@/')&&!id.startsWith('.'))throw Error('unexpected dependency '+id);
  const next=id.startsWith('@/')?path.resolve(id.slice(2)):path.resolve(path.dirname(file),id);
  for(const candidate of [next+'.ts',path.join(next,'index.ts')])if(fs.existsSync(candidate))return load(candidate);
  throw Error('missing dependency '+id);
 },m,m.exports);return m.exports;
}
const api=load('lib/operation/delivery-creation-recovery.ts'),identity=load('lib/operation/delivery-import-identity.ts');
const source=fs.readFileSync('store/useAppStore.ts','utf8');
function closure(name,next){
 const start=source.indexOf('      '+name+': async '),end=source.indexOf(next,start);
 assert(start>=0&&end>start);
 return source.slice(start+'      '.length+name.length+2,end).trim().replace(/,$/,'');
}
const single=closure('addDelivery','\n\n      addDeliveries: async'),batch=closure('addDeliveries','\n\n      // R66:');
const same=source.slice(source.indexOf('const sameExternalDelivery = '),source.indexOf('\n\nasync function autoOrganizeLoadedRouteAfterInsert'));
const stamp='2026-12-11T20:00:00.000Z';
const order=n=>({id:'dfl-guardian-iv-emulator-'+String(n).padStart(12,'0'),manual_contact_revision:'bot-v1-00000000-0000-4000-8000-'+String(n).padStart(12,'0'),origin:'loja',fulfillment_mode:'counter',route_id:'',customer_id:'',address_string:'',maps_link:'',value:30,is_paid:true,payment_method:'pix',notify_whatsapp:false,manual_messaging_opt_in_v1:false,created_at:stamp,createdAt:stamp,updated_at:stamp});
const sanitize=value=>JSON.parse(JSON.stringify(value));
function setup(db,{gate=Promise.resolve(),loseAck=false,failCache=false,routes=[]}={}){
 let state={user:{uid:owner},deliveries:[],customers:[],routes,storeSettings:{isOpen:false},syncError:false};
 const receipts=[];
 const queue=load('lib/store/keyedWriteQueue.ts').createKeyedWriteQueue();
 const transaction=async(database,fn)=>{
  await gate;
  const saved=await firestore.runTransaction(database,tx=>fn({get:ref=>tx.get(ref),set:(ref,data)=>tx.set(ref,sanitize(data)),update:(ref,data)=>tx.update(ref,sanitize(data))}));
  if(loseAck)throw Error('synthetic lost ACK after commit');
  return saved;
 };
 const globals={...firestore,...api,...identity,...load('lib/operation/shift-context.ts'),...load('lib/operation/optimisticRollback.ts'),...load('lib/operation/snapshot-sync-safety.ts'),...load('lib/operation/route-departure-readiness.ts'),...load('lib/operation/route-sparse-order.ts'),...load('lib/operational-time.ts'),...load('lib/delivery-mode.ts'),...load('lib/customer-identity-360.ts'),...load('lib/operation/beverage-normalization.ts'),...load('lib/store/atomicDeliveryWriteQueue.ts'),...load('lib/store/guardedEntityUpdate.ts'),
  db,runTransaction:transaction,queueEntityWrite:queue,deliveryMutationLocks:new Set(),sanitizeForFirebase:sanitize,isCancelledSiteDelivery:()=>false,
  get:()=>state,set:patch=>{const value=typeof patch==='function'?patch(state):patch;state={...state,...value};if(failCache&&value.deliveries?.length)throw Error('synthetic cache quota');},
  beginOperationalWrite:()=>('receipt-'+receipts.length),finishOperationalWrite:(_uid,_token,status)=>receipts.push(status),
  prepareSelectedPlaceOrder:load('lib/customer-places-store.ts').prepareSelectedPlaceOrder,isSuperadminUid:uid=>uid===owner,
  newFinancialEncoding:load('lib/operation/financial-epoch.ts').newFinancialEncoding,assertNewFinancialEncodingAuthorized:async()=>{throw Error('epoch not active in baseline')},
  recordActionLatency:()=>{},toast:{warning:()=>{}},autoOrganizeLoadedRouteAfterInsert:async()=>{},console:{error:()=>{},warn:()=>{}}
 };
 // Actual function bodies and actual queue/transaction/read guards.
 const compiled=ts.transpileModule(same+'\nconst single='+single+';\nconst batch='+batch+';\n({single,batch});',{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const ops=vm.runInNewContext(compiled,globals);
 return {...ops,state:()=>state,receipts};
}
async function evidence(db,orders){
 return Promise.all(orders.map(async d=>{const s=await firestore.getDocFromServer(firestore.doc(db,'deliveries',d.id));return {id:s.id,exists:s.exists(),fromCache:s.metadata.fromCache,hasPendingWrites:s.metadata.hasPendingWrites,data:s.exists()?s.data():undefined};}));
}
async function main(){
 const env=await initializeTestEnvironment({projectId:project,firestore:{host:'127.0.0.1',port:8094}});
 try{
  const db=env.authenticatedContext(owner).firestore(),db2=env.authenticatedContext(owner).firestore();
  const outsider=env.authenticatedContext('synthetic-outsider').firestore();
  let release;const gate=new Promise(r=>release=r);
  const first=setup(db,{gate}),d=order(1),pending=first.single(d);
  assert.equal(first.state().deliveries.length,0,'no optimistic persisted delivery before ACK');
  release();await pending;
  assert.equal(first.state().deliveries.length,1);
  assert.deepEqual(first.receipts,['confirmed']);
  assert.equal(api.classifyDeliveryAttempt({orders:[d]},await evidence(db2,[d])),'confirmed');
  await assertFails(firestore.getDocFromServer(firestore.doc(outsider,'deliveries',d.id)));
  const lost=setup(db,{loseAck:true}),d2=order(2);
  await assert.rejects(()=>lost.single(d2),/lost ACK/);
  assert.equal(lost.state().deliveries.length,0,'uncertain ACK stays out of operational state');
  assert.equal(api.classifyDeliveryAttempt({orders:[d2]},await evidence(db2,[d2])),'confirmed');
  await assert.rejects(()=>setup(db2).single(d2),/já registrado/);
  const d3=order(3),d4=order(4);
  const all=await Promise.allSettled([setup(db).batch([d3,d4]),setup(db2).batch([d3,d4])]);
  assert.equal(all.filter(x=>x.status==='fulfilled').length,1,'two devices one atomic batch');
  assert.equal(api.classifyDeliveryAttempt({orders:[d3,d4]},await evidence(db,[d3,d4])),'confirmed');
  const d5=order(5);
  await assert.rejects(()=>setup(db2).batch([d3,d5]),/já registrado/);
  assert.equal((await evidence(db,[d5]))[0].exists,false,'collision does not partially create batch');
  const d6=order(6),cacheFailure=setup(db,{failCache:true});
  await cacheFailure.single(d6);
  assert.deepEqual(cacheFailure.receipts,['confirmed'],'cache failure after ACK cannot turn remote write into failure');
  assert.equal(api.classifyDeliveryAttempt({orders:[d6]},await evidence(db2,[d6])),'confirmed');
  const domain=load('lib/customer-places.ts'),repo=load('lib/customer-places-store.ts').createPlaceRepository(db,()=>{});
  const fields={...domain.EMPTY_PLACE,name:'Local de criação sintético',street:'Rua Transacional',number:'150',neighborhood:'Bairro Teste',city:'Cidade Teste',uf:'MG'};
  const place=(await repo.create(fields)).place,customerId='atomic-place-customer',address='Rua Transacional, 150 - Bairro Teste';
  await firestore.setDoc(firestore.doc(db,'customers',customerId),{id:customerId,name:'Pessoa sintética',addresses:[{id:'dest-secondary',address,primary:false},{id:'dest-primary',address:'Rua Diferente, 5',primary:true}]});
  const binding=await repo.bind({placeId:place.id,customerId,addressId:'dest-secondary',addressSnapshot:address,unit:{kind:'apartamento',tower:'Torre B',number:'202'},expectedBinding:null,confirmMove:false});
  const choice={placeId:place.id,bindingId:binding.id,unitId:binding.unit_id,customerId,addressId:'dest-secondary',addressSnapshot:address,unitLabel:'Torre B · Apartamento 202'};
  const localRoute={id:'atomic-place-route',name:'Rota 1',status:'aberta',motoboy_id:'synthetic-driver',created_at:stamp,createdAt:stamp,updated_at:stamp};
  await firestore.setDoc(firestore.doc(db,'routes',localRoute.id),localRoute);
  const linked={...order(7),fulfillment_mode:'delivery',route_id:localRoute.id,customer_id:customerId,address_string:address,selected_place:choice};
  const atomic=setup(db,{routes:[localRoute]});
  await atomic.single(linked);
  const persisted=(await firestore.getDocFromServer(firestore.doc(db,'customer_place_orders',await domain.orderDocumentId(linked.id)))).data();
  assert.equal(persisted.unit_id,choice.unitId);assert.equal(persisted.address_id,'dest-secondary');assert.equal(persisted.customer_id,customerId);
  const linkedEvidence=(await evidence(db2,[linked]))[0];assert.equal(api.classifyDeliveryAttempt({orders:[linked]},[{...linkedEvidence,placeLink:persisted}]),'confirmed');
  assert.equal(api.classifyDeliveryAttempt({orders:[linked]},[{...linkedEvidence,placeLink:null}]),'conflict');
  const stale={...order(8),fulfillment_mode:'delivery',route_id:localRoute.id,customer_id:customerId,address_string:address,selected_place:{...choice,unitId:'unit-'+'f'.repeat(64)}};
  const remoteRoute=(await firestore.getDocFromServer(firestore.doc(db,'routes',localRoute.id))).data();
  await assert.rejects(()=>setup(db2,{routes:[remoteRoute]}).single(stale),/vínculo do local mudou/);
  assert.equal((await evidence(db,[stale]))[0].exists,false,'stale unit cannot leave a committed delivery');
  assert.equal((await firestore.getDocFromServer(firestore.doc(db,'customer_place_orders',await domain.orderDocumentId(stale.id)))).exists(),false);
  console.log('GUARDIAN_IV_CREATION_EMULATOR: real transaction, no pre-ACK projection, lost ACK, same-ID race, atomic conflict, cache failure and owner-only PASS');
 }finally{await env.cleanup();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
