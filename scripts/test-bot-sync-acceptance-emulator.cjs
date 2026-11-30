'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const {initializeApp,deleteApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8094');
assert.equal(process.env.GCLOUD_PROJECT,'demo-dfl-entregas-r44-owner');
for(const key of ['FIREBASE_PROJECT_ID','NEXT_PUBLIC_FIREBASE_PROJECT_ID','GOOGLE_APPLICATION_CREDENTIALS'])assert.equal(process.env[key]||'','');
const app=initializeApp({projectId:process.env.GCLOUD_PROJECT},'bot-sync-fixture');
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
   if(id==='./admin'&&/\/(?:siteOrderPersistence|sitePixConfirmation|reverseOutboxRepository)\.ts$/.test(file))return {adminDb:db};
   if(id==='firebase-admin/firestore')return require(id);
   const base=id.startsWith('@/')?path.resolve(id.slice(2)):id.startsWith('.')?path.resolve(path.dirname(file),id):null;
   if(base){for(const p of [base,base+'.ts',path.join(base,'index.ts')])if(fs.existsSync(p)&&fs.statSync(p).isFile())return load(p);}
   throw Error('unexpected dependency '+id+' in '+file);
 };
 new Function('require','module','exports',out.outputText)(req,m,m.exports);return m.exports;
}
const receiver=load('lib/integration/server/siteOrderPersistence.ts');
const policy=load('lib/integration/site-order.ts');
const now=Date.now(),stamp=offset=>new Date(now+offset).toISOString();
function event(id,type,status,at,extra={}){
 return {event_id:id,event_type:type,occurred_at:at,source_system:'dfl_site',entity_type:'order',entity_id:'BOT_FIXTURE_ORDER',schema_version:1,payload:{
 orderId:'BOT_FIXTURE_ORDER',sourceSystem:'dfl_site',orderSchemaVersion:2,userId:'BOT_FIXTURE_CUSTOMER',customerMode:'google',checkoutChannel:'site',
 customerSnapshot:{id:'BOT_FIXTURE_CUSTOMER',name:'Cliente sintético',phone:'34987654321',phoneE164:'+5534987654321'},
 tipoEntrega:'delivery',deliverySnapshot:{cep:'00000000',street:'Rua Sintética',number:'1',district:'Bairro Sintético',complement:'',reference:''},itens:[],subtotal:50,taxaEntrega:0,desconto:0,cupom:null,rewardId:null,total:50,metodoPagamento:'Pix',trocoPara:null,status,isAgendamento:false,statusUpdatedAt:at,...extra}};
}
(async()=>{
 const accepted=stamp(-9000);
 const accept=event('bot-accept-fixture','order.updated','Pendente',accepted,{acceptanceOnly:true,commercialAcceptedAt:accepted});
 // Checkout delivery absent: acceptance itself recovers the same deterministic order.
 const first=await receiver.consumeDflSiteOrderUpdatedPersisted(accept);
 const ref=db.collection('deliveries').doc(first.delivery_id);
 let data=(await ref.get()).data();
 assert.equal(data.site_order_accepted_at,accepted);
 assert.equal(data.site_order_timeline.filter(x=>x.status==='Aceito').length,1);
 assert.equal(data.site_order_status,'Pendente');
 assert.equal((await receiver.consumeDflSiteOrderUpdatedPersisted(accept)).already_processed,true);
 const original=event('bot-created-fixture','order.created','Pendente',stamp(-10000));
 assert.equal((await receiver.consumeDflSiteOrderCreatedPersisted(original)).delivery_id,first.delivery_id);
 await receiver.consumeDflSiteOrderUpdatedPersisted(event('bot-ready-fixture','order.updated','Pronto',stamp(-4000)));
 // Different transport ID for the same commercial acceptance: no rollback/no second timeline item.
 await receiver.consumeDflSiteOrderUpdatedPersisted({...accept,event_id:'bot-accept-replayed'});
 data=(await ref.get()).data();
 assert.equal(data.site_order_status,'Pronto');
 assert.equal(data.site_order_timeline.filter(x=>x.status==='Aceito').length,1);
 assert.equal((await db.collection('deliveries').where('external_order_id','==','BOT_FIXTURE_ORDER').get()).size,1);
 assert.equal((await db.collection('customers').where('name','==','Cliente sintético').get()).size,1);
 await assert.rejects(()=>receiver.consumeDflSiteOrderUpdatedPersisted({...accept,event_id:'bot-bad-proof',payload:{...accept.payload,commercialAcceptedAt:stamp(-8000)}}),/Prova de aceite/);
 assert.equal(policy.commercialAcceptanceProof(original.payload,original.occurred_at),null);
 const {buildAtomicSitePixRecord}=load('lib/integration/atomicPixRecord.ts');
 const at=stamp(-1000),snapshot={...data,id:first.delivery_id,payment_method:'pix',is_paid:true,payment_state:'paid',site_payment_confirmed_at:at};
 const record=await buildAtomicSitePixRecord(snapshot,at);
 const outbox=db.collection('integration_outbox').doc(encodeURIComponent(record.event_id));
 const commit=()=>db.runTransaction(async tx=>{
   const [d,o]=await Promise.all([tx.get(ref),tx.get(outbox)]);
   if(o.exists||d.data().is_paid===true)return false;
   tx.update(ref,{is_paid:true,payment_state:'paid',site_payment_confirmed_at:at});
   tx.create(outbox,record);return true;
 });
 const outcomes=await Promise.all([commit(),commit()]);assert.equal(outcomes.filter(Boolean).length,1);
 assert.equal((await ref.get()).data().is_paid,true);assert.equal((await outbox.get()).data().payload.amountCents,5000);
 const relay=load('lib/integration/server/reverseOutboxRepository.ts');
 process.env.DFL_BOT_PIX_SYNC_ENABLED='false';
 assert.equal((await relay.claimReverseOutboxByEventId({eventId:record.event_id,workerId:'off',lockMs:60000})).kind,'not_claimed');
 process.env.DFL_BOT_PIX_SYNC_ENABLED='true';
 const claims=await Promise.all(['one','two'].map(workerId=>relay.claimReverseOutboxByEventId({eventId:record.event_id,workerId,lockMs:60000})));
 assert.equal(claims.filter(x=>x.kind==='claimed').length,1);
 assert.equal(claims.find(x=>x.kind==='claimed').item.event.event_type,'delivery.payment_confirmed');
 console.log('BOT PIX FIRESTORE PASS: same-transaction payment/outbox, competing commits, OFF gate and competing actual reverse relay claims.');
 console.log('BOT SYNC-01 FIRESTORE PASS: acceptance creates identity, retry, checkout replay, delayed acceptance without status regression, no duplicate customer.');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>deleteApp(app));
