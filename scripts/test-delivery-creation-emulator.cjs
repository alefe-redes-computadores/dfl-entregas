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
const prepare=closure('setRouteDepartureReady','\n\n      startRoute: async');
const single=closure('addDelivery','\n\n      addDeliveries: async'),batch=closure('addDeliveries','\n\n      // R66:'),routeCreation=closure('addRoute','\n\n      updateRoute: async');
const same=source.slice(source.indexOf('const sameExternalDelivery = '),source.indexOf('\n\nasync function autoOrganizeLoadedRouteAfterInsert'));
const stamp='2026-12-11T20:00:00.000Z';
const order=n=>({id:'dfl-guardian-iv-emulator-'+String(n).padStart(12,'0'),manual_contact_revision:'bot-v1-00000000-0000-4000-8000-'+String(n).padStart(12,'0'),origin:'loja',fulfillment_mode:'counter',route_id:'',customer_id:'',address_string:'',maps_link:'',value:30,is_paid:true,payment_method:'pix',notify_whatsapp:false,manual_messaging_opt_in_v1:false,created_at:stamp,createdAt:stamp,updated_at:stamp});
const sanitize=value=>JSON.parse(JSON.stringify(value));
function setup(db,{gate=Promise.resolve(),loseAck=false,failCache=false,routes=[],allowEpoch=false}={}){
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
  ...load('lib/operation/next-route-name.ts'),...load('lib/operation/remoteOperationGuards.ts'),...load('lib/operation/returned-handover.ts'),...load('lib/scheduled-delivery.ts'),...load('lib/integration/site-order.ts'),...load('lib/manual-order-number.ts'),...load('lib/device-slot.ts'),routeOperationKey:r=>r.id,routeCreateLocks:new Set(),firestoreLimit:firestore.limit,
  db,runTransaction:transaction,queueEntityWrite:queue,deliveryMutationLocks:new Set(),sanitizeForFirebase:sanitize,
  get:()=>state,set:patch=>{const value=typeof patch==='function'?patch(state):patch;state={...state,...value};if(failCache&&value.deliveries?.length)throw Error('synthetic cache quota');},
  beginOperationalWrite:()=>('receipt-'+receipts.length),finishOperationalWrite:(_uid,_token,status)=>receipts.push(status),
  prepareSelectedPlaceOrder:load('lib/customer-places-store.ts').prepareSelectedPlaceOrder,isSuperadminUid:uid=>uid===owner,
  newFinancialEncoding:load('lib/operation/financial-epoch.ts').newFinancialEncoding,assertNewFinancialEncodingAuthorized:async()=>{if(!allowEpoch)throw Error('epoch not active in baseline')},
  recordActionLatency:()=>{},toast:{warning:()=>{}},autoOrganizeLoadedRouteAfterInsert:async()=>{},console:{error:()=>{},warn:()=>{}}
 };
 // Actual function bodies and actual queue/transaction/read guards.
 const compiled=ts.transpileModule(same+'\nconst single='+single+';\nconst batch='+batch+';\nconst createRoute='+routeCreation+';\nconst prepare='+prepare+';({single,batch,createRoute,prepare});',{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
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
  const firstLocal=atomic.state().routes.find(r=>r.id===localRoute.id);
  assert.notEqual(remoteRoute.updated_at,stamp,'real membership CAS advances the server revision');
  assert.equal(firstLocal.updated_at,remoteRoute.updated_at,'first preparation sees exact remote revision without refresh');
  assert.equal(firstLocal.departure_ready_revision,remoteRoute.departure_ready_revision,'readiness revision is acknowledged');
  const departure=load('lib/operation/route-departure-readiness.ts');
  const serverOrder=(await firestore.getDocFromServer(firestore.doc(db2,'deliveries',linked.id))).data();
  const firstSignature=departure.routeDepartureSignature(firstLocal,atomic.state().deliveries);
  assert.ok(firstSignature);
  assert.equal(firstSignature,departure.routeDepartureSignature(remoteRoute,[serverOrder]),'first checklist matches server membership');
  await assert.rejects(()=>setup(db2,{routes:[remoteRoute]}).single(stale),/vínculo do local mudou/);
  assert.equal((await evidence(db,[stale]))[0].exists,false,'stale unit cannot leave a committed delivery');
  assert.equal((await firestore.getDocFromServer(firestore.doc(db,'customer_place_orders',await domain.orderDocumentId(stale.id)))).exists(),false);
  await atomic.prepare(localRoute.id,true,firstSignature);
  const confirmed=(await firestore.getDocFromServer(firestore.doc(db2,'routes',localRoute.id))).data();
  assert.ok(confirmed.departure_ready_at);
  assert.equal(confirmed.departure_ready_signature,firstSignature);
  assert.equal(confirmed.departure_ready_by_uid,owner);
  assert.equal(confirmed.departure_ready_revision,remoteRoute.departure_ready_revision+1);
  assert.equal(confirmed.departure_ready_at,atomic.state().routes[0].departure_ready_at);
  assert(departure.isRouteDepartureReady(confirmed,[serverOrder]));
  console.log('VII FIRST PREPARATION PASS: create -> prepare once -> independent server read');
  // R18: o Firestore devolve o retorno com as chaves em outra ordem; o mesmo aparelho reinsere.
  {
    const guards=require('./helpers/load-ts.cjs')('lib/operation/remoteOperationGuards.ts');
    const returned={route_id:'old',attempt_id:'a1',at:'2027-01-02T20:00:00Z',reason:'ausente',motoboy_name:'Teste'};
    const item={id:'r18-return',route_id:'',completed:false,updated_at:'2027-01-02T20:00:01Z',return_to_store:returned};
    await firestore.setDoc(firestore.doc(db,'deliveries',item.id),item);
    const stored=(await firestore.getDocFromServer(firestore.doc(db2,'deliveries',item.id))).data();
    // O emulador pode manter a ordem de escrita; a produção ordena as chaves. As duas formas têm de passar.
    const ordered=Object.fromEntries(Object.keys(stored.return_to_store).sort().map(key=>[key,stored.return_to_store[key]]));
    for(const value of [stored,{...stored,return_to_store:ordered}])
      guards.assertRemoteDeliveryTransition(item,value,{return_to_store:null,route_id:'next'},{id:'next',status:'aberta'},true);
    await firestore.deleteDoc(firestore.doc(db,'deliveries',item.id));
    console.log('R18 RETURN ROUNDTRIP PASS');
  }
  // MASTER-R02b: run the real form loop, capture customer inputs and read each committed delivery.
  const page=fs.readFileSync('app/entregas/nova/page.tsx','utf8');
  const start=page.indexOf('const deliveriesToCreate:Delivery[]=[];');
  const end=page.indexOf('const r228r3ConfirmAt',start);
  assert(start>=0&&end>start);
  const {canonicalizeOperationalAddress}=load('lib/operational-address.ts');
  const batchRoute={...localRoute,id:'r02b-address-route'};
  const street='Rua Teste, 123';
  const drafts=['Centro','Brasil',undefined,'Centro','Brasil'].map((neighborhood,i)=>({
    address:i===4?street+' - Brasil, Patos de Minas - MG':street,neighborhood,
    ifoodId:String(930010+i),orderId:String(6010+i),customerName:'Teste '+i,customerCharge:'30',
    observation:'',drinks:'',notifyWhatsapp:false,deliveryFee:['gratis','R:5,50','','R:','R:5,50'][i]
  }));
  const expected=[street+' - Centro',street+' - Brasil',street,street+' - Centro',street+' - Brasil'];
  const contacts=[];
  const context={drafts,canonicalizeOperationalAddress,cleanStreet:canonicalizeOperationalAddress(street,'Centro').address,
    crypto:globalThis.crypto,origin:'ifood',fulfillmentMode:'delivery',routeId:batchRoute.id,now:stamp,
    parseMoney:Number,explicitBrazilPhone:()=>'',resolvedMapsLink:'',cleanObservation:'',selectedCustomerId:'',
    temporaryCustomerId:'',addressComplement:'',addressReference:'',stopSource:null,placeSelection:null,excludeFromReports:false,excludeCustomerMetrics:false,
    isUrgent:false,platformManaged:true,externalCourier:true,storeReceipt:false,platformPaymentRecord:()=>({is_paid:true,payment_method:'pix'}),
    recordActionLatency:()=>{},deliveryImportDocumentId:identity.deliveryImportDocumentId,originalInboxLink:{current:null},
    reconcileBeverageCatalogLinks:()=>[],ownerOrderContext:null,
    feeField:load('lib/operation/delivery-fee.ts').feeField,
    findOrCreateCustomer:async(name,fields)=>{contacts.push(fields.address);return ''}};
  const code=ts.transpileModule('(async()=>{'+page.slice(start,end)+'return deliveriesToCreate;})()',
    {compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  const payload=sanitize(await vm.runInNewContext(code,context));
  assert.deepEqual(contacts,expected);
  assert.deepEqual(payload.map(x=>x.address_string),expected);
  assert.ok(payload[0].stop_group_id&&payload[1].stop_group_id);
  assert.equal(payload[0].stop_group_id,payload[3].stop_group_id);
  assert.equal(payload[1].stop_group_id,payload[4].stop_group_id);
  assert.notEqual(payload[0].stop_group_id,payload[1].stop_group_id);
  assert.equal(payload[2].stop_group_id,undefined);
  await firestore.setDoc(firestore.doc(db,'routes',batchRoute.id),batchRoute);
  await setup(db,{routes:[batchRoute]}).batch(payload);
  for(const [i,item] of payload.entries()){
    const stored=(await firestore.getDocFromServer(firestore.doc(db2,'deliveries',item.id))).data();
    assert.equal(stored.ifood_id,drafts[i].ifoodId);
    assert.equal(stored.address_string,expected[i]);
    assert.equal(stored.stop_group_id,item.stop_group_id);
    assert.equal(stored.charged_delivery_fee,[0,5.5,undefined,undefined,5.5][i],'taxa: grátis é zero, não informada fica ausente');
  }
  console.log('MASTER-R02b PASS: customer inputs, separate neighborhoods, missing neighborhood, batch readback');
  const raw99={...order(99),origin:'food99',order_id:'0535',fulfillment_mode:'pickup',customer_name:'Cliente de teste',value:50,customer_charge:50};
  const canonical99={...raw99,id:identity.deliveryImportDocumentId(raw99)};
  assert.match(canonical99.id,/food99-order-0535-/);
  const historical={...raw99,id:'legacy-four-digit',value:19,customer_charge:19};
  const legacyRef=firestore.doc(db,'deliveries',historical.id);
  await firestore.setDoc(legacyRef,historical);
  await setup(db).single(raw99);
  const read99=async()=>evidence(db2,[canonical99]);
  const initial99=await read99();
  assert.equal(api.classifyDeliveryAttempt({orders:[canonical99]},initial99),'confirmed');
  await assert.rejects(()=>setup(db2).single(raw99),/já registrado/);
  const conflict={...canonical99,manual_contact_revision:order(100).manual_contact_revision,value:65,customer_charge:65};
  await assert.rejects(()=>setup(db2).single(conflict),/já registrado/);
  const after99=await read99();
  assert.deepEqual(after99,initial99);
  assert.equal(api.classifyDeliveryAttempt({orders:[conflict]},after99),'conflict');
  assert.deepEqual((await firestore.getDocFromServer(legacyRef)).data(),historical);
  console.log('VII 99FOOD PASS: exact replay, conflicting payload and independent legacy document');
  const sequence=load('lib/operation/next-route-name.ts'),day='2026-12-11';
  const route=(id,name,driver='sequence-driver',date=day)=>({id,name,motoboy_id:driver,motoboy_name:'Motoboy sintético',status:'aberta',created_at:stamp,operational_date:date,updated_at:stamp});
  const originalRoute=route('sequence-legacy','R1');
  await firestore.setDoc(firestore.doc(db,'routes',originalRoute.id),originalRoute);
  const sA=setup(db),sB=setup(db2);
  const competing=[route('sequence-race-a','Rota 2'),route('sequence-race-b','R2')];
  const results=await Promise.allSettled([sA.createRoute(competing[0],{suggestedSequence:true}),sB.createRoute(competing[1],{suggestedSequence:true})]);
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1,'concurrent automatic sequences reserve one winner');
  const rejected=results.find(x=>x.status==='rejected');assert.equal(rejected.reason.name,'RouteSequenceConflict');assert(sequence.sameRouteSequence(rejected.reason.suggestedName,'R3'));
  const persistedRoutes=await Promise.all(competing.map(item=>firestore.getDocFromServer(firestore.doc(db,'routes',item.id))));
  assert.equal(persistedRoutes.filter(s=>s.exists()).length,1);
  const claim=firestore.doc(db,'route_sequence_claims',sequence.routeSequenceClaimKey('sequence-driver',day));
  assert.equal((await firestore.getDocFromServer(claim)).data().names.length,1);
  await setup(db2).createRoute(route('sequence-race-next','R3'),{suggestedSequence:true});
  await setup(db2).createRoute(route('sequence-other-driver','Rota 1','another-driver'),{suggestedSequence:true});
  await setup(db2).createRoute(route('sequence-next-day','Rota 1','sequence-driver','2026-12-12'),{suggestedSequence:true});
  await setup(db).createRoute(route('sequence-custom','Entrega especial'));
  assert.equal((await firestore.getDocFromServer(firestore.doc(db,'routes','sequence-custom'))).data().name,'Entrega especial');
  await assertFails(firestore.getDocFromServer(firestore.doc(outsider,'route_sequence_claims',sequence.routeSequenceClaimKey('sequence-driver',day))));
  console.log('GOLD ROUTE SEQUENCE: real transaction, concurrent suggestions, legacy observation, driver/day isolation, manual custom name and owner-only passed.');
  // INBOX-RES-08/09/10/11: real store closures and independent Firestore readback.
  // The synthetic flag only admits the already-tested epoch encoding into this owner-only
  // emulator; production admission is still independently tested with real epoch rules.
  const realParser=load('lib/operation/marketplace-text-parser.ts');
  const builder=load('lib/operation/inboxBatch.ts'),finance=load('lib/delivery-finance.ts');
  const inboxRoute={...localRoute,id:'inbox-res-2027-route',created_at:'2027-01-01T15:00:00Z',createdAt:'2027-01-01T15:00:00Z',updated_at:'2027-01-01T15:00:00Z'};
  await firestore.setDoc(firestore.doc(db,'routes',inboxRoute.id),inboxRoute);
  const oldDay='2026-12-31',newDay='2027-01-01',now=newDay+'T15:00:00Z';
  const toCreate=[],specs=[];
  for(let i=0;i<30;i++){
    const source=['ifood','food99','keeta'][i%3],external=i%2===0,number=String(8100+i);
    const amount=i%5===0?'90 pago':i%5===1?'pago 90':i%5===2?'35\nCupom 16':i%5===3?'90,50':'R$ 90';
    const parsed=realParser.parseUniversalOrders(number+(source==='ifood'?' '+String(87650000+i):'')+'\n\nCliente sintético '+String.fromCharCode(65+i%26)+'\n\n'+amount+'\nKuat 2L\n\nRua das Flores, 100 - Centro',source)[0].parsed;
    if(!external)parsed.paymentMethod='pix'; // operator explicitly chose method for store collections
    const draft={id:'legacy-'+i,dayKey:oldDay,createdAt:oldDay+'T15:00:00Z',updatedAt:oldDay+'T15:00:00Z',source,sourceEvidence:true,status:'ready',rawText:'fixture',parsed,confidence:100,missingFields:[]};
    const modes={ifood:'dfl',food99:'platform',keeta:'platform',[source]:external?'platform':'dfl'};
    const plan=builder.planInboxLaunch(draft,modes);assert.equal(plan.kind,'batch',source+' '+amount);
    const item=builder.buildInboxDelivery(draft,{mode:plan.mode,routeId:inboxRoute.id,customerId:'',now,revision:'bot-v1-'+crypto.randomUUID(),manualId:'legacy-manual-'+i});
    assert.equal(identity.deliveryImportDocumentId(item),item.id,'canonical ID stable at store boundary');
    toCreate.push(item);specs.push({source,external,parsed,amount});
  }
  assert.equal(new Set(toCreate.map(x=>x.id)).size,30);
  const importedStore=setup(db,{routes:[inboxRoute],allowEpoch:true});
  await importedStore.batch(toCreate);
  const serverRead=await evidence(db2,toCreate);
  for(const [i,result] of serverRead.entries()){
    const item=result.data,want=specs[i];assert(result.exists&&!result.fromCache&&!result.hasPendingWrites);
    assert.equal(item.id,toCreate[i].id);assert.equal(item.created_at,now);assert.equal(item.drinks,'Kuat 2L');
    const coupon=want.amount.includes('Cupom')?16:0,charge=coupon?35:want.amount==='90,50'?90.5:90;
    assert.equal(item.customer_charge,charge);assert.equal(item.value,charge+coupon);assert.equal(item.ifood_subsidy??0,coupon);
    assert.equal(finance.directDueCents(item),want.external||want.parsed.isPaid?0:Math.round(charge*100));
    if(want.external){assert.equal(item.receipt_authority,'platform');assert.equal(item.payment_state,'platform_managed');assert.equal(finance.platformPaid(item),true);}
    if(want.source==='ifood')assert.equal(item.ifood_id,want.parsed.ifoodId);else assert(item.id.endsWith(oldDay));
  }
  assert.equal(api.classifyDeliveryAttempt({orders:toCreate},serverRead),'confirmed');
  const repeat=toCreate.find(x=>x.origin==='food99'&&x.fulfillment_mode==='external_delivery');
  await assert.rejects(()=>setup(db2,{allowEpoch:true}).single(repeat),/já registrado/);
  const freshDay={...repeat,id:identity.deliveryImportDocumentId({...repeat,id:undefined},newDay),manual_contact_revision:'bot-v1-'+crypto.randomUUID()};
  await importedStore.single(freshDay);
  assert.equal((await evidence(db2,[freshDay]))[0].exists,true);
  assert.deepEqual((await evidence(db2,[repeat]))[0].data,serverRead.find(x=>x.id===repeat.id).data);
  console.log('INBOX RES: 30 real store transactions/readback, 3 origins, configured receipt authority, coupon, stable commercial day, duplicate/repeated order PASS');

  console.log('GUARDIAN_IV_CREATION_EMULATOR: real transaction, no pre-ACK projection, lost ACK, same-ID race, atomic conflict, cache failure and owner-only PASS');
 }finally{await env.cleanup();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
