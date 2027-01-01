'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const {initializeApp,deleteApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8094');
assert.equal(process.env.GCLOUD_PROJECT,'demo-dfl-entregas-r44-owner');
for(const key of ['FIREBASE_PROJECT_ID','NEXT_PUBLIC_FIREBASE_PROJECT_ID','GOOGLE_APPLICATION_CREDENTIALS'])assert.equal(process.env[key]||'','');
const app=initializeApp({projectId:process.env.GCLOUD_PROJECT},'customer-identity-360-fixture');
const db=getFirestore(app),cache=new Map();
function load(file){
 file=path.resolve(file);
 if(cache.has(file))return cache.get(file).exports;
 const m={exports:{}};cache.set(file,m);
 const source=fs.readFileSync(file,'utf8');
 const out=ts.transpileModule(source,{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert(!(out.diagnostics||[]).some(d=>d.category===ts.DiagnosticCategory.Error),file);
 const req=id=>{
   if(id==='server-only')return {};
   if(id==='node:crypto')return require(id);
   if(id==='./admin'&&/\/(?:siteOrderPersistence|sitePixConfirmation|reverseOutboxRepository|siteTerminalAuthority)\.ts$/.test(file))return {adminDb:db};
   if(id==='firebase-admin/firestore')return require(id);
   const base=id.startsWith('@/')?path.resolve(id.slice(2)):id.startsWith('.')?path.resolve(path.dirname(file),id):null;
   if(base){for(const p of [base,base+'.ts',path.join(base,'index.ts')])if(fs.existsSync(p)&&fs.statSync(p).isFile())return load(p);}
   throw Error('unexpected dependency '+id+' in '+file);
 };
 new Function('require','module','exports',out.outputText)(req,m,m.exports);return m.exports;
}

const {mergeCustomerIdentity,undoCustomerIdentity,checkCustomerIdentity,customerIdentityHistory,saveIdentityDecisions}=load('lib/integration/server/customerIdentity360.ts');
const {assertActiveCustomerLinks}=load('lib/customer-identity-360.ts');
const stamp=new Date(Date.now()-60000).toISOString();
const customer=(id,over={})=>({id,name:'Pessoa Teste',phone:'34987654321',address:'Rua Sintética, 10 - Centro',updated_at:stamp,...over});
const order=(id,c,over={})=>({id,customer_id:c,customer_name:'Pessoa Teste',origin:'loja',payment_method:'pix',is_paid:true,payment_state:'paid',value:25,completed:true,updated_at:stamp,...over});
(async()=>{
 const source='identity360-source',target='identity360-target',other='identity360-other',active='identity360-active',external='identity360-external',conflict='identity360-conflict';
 const ref=id=>db.collection('customers').doc(id),dref=id=>db.collection('deliveries').doc(id);
 await Promise.all([ref(source).set(customer(source,{name:'Pessoa Teste (2)',observation:'Nota original',addresses:[{id:'src-addr',address:'Rua Sintética, 10 - Centro',primary:true}],relationship_notes:[{id:'rn-src-c',scope:'customer',text:'Prefere troco em notas pequenas',created_at:stamp},{id:'rn-src-a',scope:'address',address_id:'src-addr',address_snapshot:'Rua Sintética, 10 - Centro',text:'Portão azul',created_at:stamp}]})),ref(target).set(customer(target)),ref(other).set(customer(other,{phone:'34977776666'})),ref(active).set(customer(active)),ref(external).set(customer(external)),ref(conflict).set(customer(conflict)),dref('identity360-order').set(order('identity360-order',source)),dref('identity360-pending').set(order('identity360-pending',active,{completed:false})),dref('identity360-conflict-order').set(order('identity360-conflict-order',conflict)),db.collection('integration_external_identities').doc('identity360-external-link').set({local_entity_type:'customer',local_entity_id:external})]);
 await ref('identity360-place-source').set(customer('identity360-place-source'));
 await ref('identity360-place-target').set(customer('identity360-place-target'));
 await db.collection('customer_place_destinations').doc('identity360-protected-place').set({customer_id:'identity360-place-source',place_id:'fixture-place'});
 await assert.rejects(()=>mergeCustomerIdentity(db,'fixture-owner','identity360-place-source','identity360-place-target',true),/vínculos de local/);
 assert.equal((await ref('identity360-place-source').get()).data().merged_into,undefined);
 await assert.rejects(()=>mergeCustomerIdentity(db,'fixture-owner',other,target,true),/evidência/);
 await assert.rejects(()=>mergeCustomerIdentity(db,'fixture-owner',active,target,true),/pedidos ativos/);
 await assert.rejects(()=>mergeCustomerIdentity(db,'fixture-owner',external,target,true),/vínculos externos/);
 await ref(other).set(customer(other,{operational_review:{events:[{id:'protected-review'}]}}));
 await assert.rejects(()=>mergeCustomerIdentity(db,'fixture-owner',other,target,true),/protegido/);
 await assert.rejects(()=>mergeCustomerIdentity(db,'fixture-owner',target,other,true),/protegido/);
 const [one,two]=await Promise.all([mergeCustomerIdentity(db,'fixture-owner',source,target,true),mergeCustomerIdentity(db,'fixture-owner',source,target,true)]);
 assert.equal(one.id,two.id,'retry and concurrent merge idempotent');
 assert.equal((await ref(source).get()).data().merged_into,target);
 assert.equal((await dref('identity360-order').get()).data().customer_id,target);
 assert.equal((await dref('identity360-order').get()).data().customer_name,'Pessoa Teste');
 assert.equal((await ref(target).get()).data().observation,'Nota original');
 const mergedNotes=(await ref(target).get()).data().relationship_notes||[];
 assert.deepEqual(mergedNotes.map(n=>n.id).sort(),['rn-src-a','rn-src-c'],'notas de relacionamento acompanham a unificação');
 const mergedAddressIds=((await ref(target).get()).data().addresses||[]).map(a=>a.id);
 assert(mergedAddressIds.includes(mergedNotes.find(n=>n.id==='rn-src-a').address_id),'nota de endereço aponta para o destino consolidado');
 await saveIdentityDecisions(db,'fixture-owner',['identity:a|b']);
 assert((await customerIdentityHistory(db,'fixture-owner')).dismissed.includes('identity:a|b'));
 await undoCustomerIdentity(db,'fixture-owner',one.id);
 assert.equal((await ref(source).get()).data().merged_into,undefined);
 assert.equal((await ref(source).get()).data().name,'Pessoa Teste (2)');
 assert.equal((await ref(target).get()).data().relationship_notes,undefined,'desfazer restaura o cadastro original sem as notas movidas');
 assert.equal((await dref('identity360-order').get()).data().customer_id,source);
 const changed=await mergeCustomerIdentity(db,'fixture-owner',conflict,target,true);
 await dref('identity360-conflict-order').update({updated_at:new Date(Date.now()+10000).toISOString(),observation:'Alteração posterior'});
 await assert.rejects(()=>undoCustomerIdentity(db,'fixture-owner',changed.id),/Pedidos alterados/);
 assert.equal((await dref('identity360-conflict-order').get()).data().observation,'Alteração posterior');
 // Same guard used by the app, with real transaction reads in the isolated emulator.
 const createLinked=(id,c)=>db.runTransaction(async tx=>{
   const prior=await tx.get(dref(id));
   assert(!prior.exists);
   await assertActiveCustomerLinks([c,c],async key=>{
     const snapshot=await tx.get(ref(key));return snapshot.exists?{...snapshot.data(),id:snapshot.id}:undefined;
   });
   tx.create(dref(id),order(id,c,{completed:false}));
 });
 await assert.rejects(()=>createLinked('identity360-invalid-alias',conflict),/não está mais disponível/);
 await assert.rejects(()=>createLinked('identity360-invalid-missing','identity360-missing'),/não está mais disponível/);
 assert.equal((await dref('identity360-invalid-alias').get()).exists,false);
 assert.equal((await dref('identity360-invalid-missing').get()).exists,false);
 const raceSource='identity360-race-source',raceTarget='identity360-race-target',raceOrder='identity360-race-order';
 await Promise.all([ref(raceSource).set(customer(raceSource)),ref(raceTarget).set(customer(raceTarget))]);
 const outcomes=await Promise.allSettled([mergeCustomerIdentity(db,'fixture-owner',raceSource,raceTarget,true),createLinked(raceOrder,raceSource)]);
 assert.equal(outcomes.filter(x=>x.status==='fulfilled').length,1,'merge and active order cannot both commit to the source');
 const raceDoc=await ref(raceSource).get(),raceDelivery=await dref(raceOrder).get();
 assert(!(raceDoc.data().merged_into&&raceDelivery.exists),'no active order referencing merged source');

 // O cadastro integrado pode ser o mantido: o vínculo e os pedidos do Site ficam onde estão.
 const kept='identity360-kept-linked',local='identity360-local';
 await Promise.all([ref(kept).set(customer(kept)),ref(local).set(customer(local)),db.collection('integration_external_identities').doc('identity360-kept-link').set({local_entity_type:'customer',local_entity_id:kept,source_system:'dfl_site'}),dref('identity360-kept-order').set(order('identity360-kept-order',kept,{source_system:'dfl_site',external_order_id:'fixture-site-order'})),dref('identity360-local-order').set(order('identity360-local-order',local))]);
 const wrongWay=await checkCustomerIdentity(db,kept,local);
 assert.deepEqual(wrongWay.blocks.map(b=>b.code),['external','orders']);assert.equal(wrongWay.reversible,true);assert.equal(wrongWay.sourceLinked,true);
 assert.equal((await ref(kept).get()).data().merged_into,undefined,'conferir não grava');
 assert.deepEqual((await checkCustomerIdentity(db,local,kept)).blocks,[]);
 const linkedMerge=await mergeCustomerIdentity(db,'fixture-owner',local,kept,false);
 assert.equal((await dref('identity360-kept-order').get()).data().external_order_id,'fixture-site-order');
 assert.equal((await db.collection('integration_external_identities').doc('identity360-kept-link').get()).data().local_entity_id,kept);
 await undoCustomerIdentity(db,'fixture-owner',linkedMerge.id);
 assert.equal((await dref('identity360-local-order').get()).data().customer_id,local);
 console.log('Identity 360: real emulator, distinct people, active orders, external links, concurrency, idempotence, tombstone, audit, undo and stale-write protection passed.');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>deleteApp(app));
