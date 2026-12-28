'use strict';
// Real Firestore SDK/emulator, actual producers, outboxes, relays, signed POST
// handlers and receivers. Only external notification/analytics/push effects
// are isolated. Never use a production project, credential or network target.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto');
const ts=require('typescript'),{initializeApp,deleteApp}=require('firebase-admin/app'),firestore=require('firebase-admin/firestore');
assert.match(process.env.FIRESTORE_EMULATOR_HOST||'',/^127\.0\.0\.1:\d+$/,'loopback Firestore emulator required');
const B=path.resolve(__dirname,'..'),A=path.resolve(process.env.ONE_SITE_ROOT||'../site');
assert(fs.existsSync(path.join(A,'src/lib/integration/server/reversePersistence.ts')));
const suffix=crypto.randomBytes(4).toString('hex');
const aApp=initializeApp({projectId:'demo-one-site-'+suffix},'site'),bApp=initializeApp({projectId:'demo-one-entregas-'+suffix},'entregas');
const aDb=firestore.getFirestore(aApp),bDb=firestore.getFirestore(bApp);
const secret='one-local-only-'+crypto.randomBytes(24).toString('hex');
Object.assign(process.env,{DFL_INTEGRATION_SIGNING_SECRET:secret,DFL_INTEGRATION_RELAY_ENABLED:'true',DFL_REVERSE_INTEGRATION_RELAY_ENABLED:'true',DFL_TRACKING_POSITION_REVISION_V1:'1',DFL_BOT_PIX_SYNC_ENABLED:'true',DFL_FINANCE_PROJECTION_DEV:'1'});
function loader(root,alias,db){
 const cache=new Map();
 const mocks={'server-only':{},'firebase-admin/firestore':firestore,'./admin':{adminDb:db,adminApp:db===aDb?aApp:bApp},
  '@/lib/integration/server/admin':{adminDb:db,adminApp:db===aDb?aApp:bApp},
  '@/lib/integration/server/adminAuth':{adminAuth:{verifyIdToken:async token=>{if(token!=='synthetic-admin')throw Error('unauthorized');return {uid:'synthetic-uid',email:'admin@example.invalid'}}}},
  '@/lib/adminAuthorization':{isAdminEmail:email=>email==='admin@example.invalid'},
  'next/cache':{revalidateTag:()=>{}},'next/server':{NextResponse:{json:(data,init)=>Response.json(data,init)},after:()=>{}},
  '@/lib/analytics/server/projector':{projectOrderById:async()=>{},projectOrderEvent:async()=>{},projectEntregasNativeDeliveryEvent:async()=>{throw Error('unexpected analytics')}},
  '@/lib/customerPush/server':{notifyCustomerPickupReady:async()=>{}},
  '@/lib/server/observability':{errorCode:()=> 'local-lab',finishRouteTrace:()=>{},startRouteTrace:()=>({id:'local-lab'})},
  './messagingProjection':{ensureCommercialMessagingIntent:async()=>({})},
  './messagingFastLane':{drainMessagingIntentFastLane:async()=>({attempted:false})},
  'firebase/firestore':{doc:()=>{throw Error('client write forbidden')}},
  '@/lib/firebase':{db:{}},
  '@/lib/integration/server/contactCorrection':{},
  '@/lib/integration/server/sitePixCopy':{},
 };
 function load(file){
  file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;
  const m={exports:{}};cache.set(file,m);
  const out=ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
  assert(!(out.diagnostics||[]).some(d=>d.category===ts.DiagnosticCategory.Error),file);
  new Function('require','module','exports',out.outputText)(name=>{
   if(name in mocks)return mocks[name];
   if(name.startsWith('node:'))return require(name);
   const resolved=name.startsWith('@/')?path.resolve(alias,name.slice(2)):name.startsWith('.')?path.resolve(path.dirname(file),name):null;
   if(!resolved)throw Error('Unexpected dependency '+name);
   return load(fs.existsSync(resolved)&&fs.statSync(resolved).isFile()?resolved:resolved+'.ts');
  },m,m.exports);return m.exports;
 }
 return p=>load(path.join(root,p));
}
const site=loader(A,path.join(A,'src'),aDb),entregas=loader(B,B,bDb);
const siteHandler=site('src/app/api/integration/events/route.ts'),bHandler=entregas('app/api/integration/events/route.ts'),fenceHandler=entregas('app/api/integration/commercial-revision-fence/route.ts');
let outage=false,loseFenceReply=false;const traces=[];
async function listen(handler,isSite){
 const server=http.createServer(async(req,res)=>{
  try{
   const chunks=[];for await(const chunk of req)chunks.push(chunk);
   const body=Buffer.concat(chunks).toString('utf8');
   if(isSite&&outage){outage=false;res.writeHead(503,{'content-type':'application/json'});res.end('{"ok":false}');return;}
   const response=await (!isSite&&req.url==='/api/integration/commercial-revision-fence'?fenceHandler:handler).POST(new Request('http://127.0.0.1'+req.url,{method:req.method,headers:req.headers,body}));
   if(!isSite&&loseFenceReply&&req.url==='/api/integration/commercial-revision-fence'&&response.ok&&JSON.parse(body).action==='reserve'){
    loseFenceReply=false;res.writeHead(503,{'content-type':'application/json'});res.end('{"ok":false}');return;
   }
   traces.push({side:isSite?'site':'entregas',status:response.status});
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());
  }catch(e){console.error(e);res.writeHead(500);res.end('error');}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 return {server,url:'http://127.0.0.1:'+server.address().port+'/api/integration/events'};
}
async function direct(url,event,siteTarget,valid=true){
 const body=JSON.stringify(event),timestamp=siteTarget?String(Date.now()):new Date().toISOString();
 const sig=crypto.createHmac('sha256',secret).update(timestamp+'.'+body).digest('hex');
 return fetch(url,{method:'POST',body,headers:{'content-type':'application/json','x-dfl-event-id':event.event_id,'x-dfl-timestamp':timestamp,'x-dfl-signature':(siteTarget?'':'sha256=')+(valid?sig:'invalid')}});
}
const fixture=require('./fixtures/one-order-roundtrip-v1.json');
const raw={userId:fixture.forward.payload.userId,userName:fixture.forward.payload.customerSnapshot.name,customerMode:'guest',tipoEntrega:'delivery',deliverySnapshot:fixture.forward.payload.deliverySnapshot,itens:[{id:'one-fixture-item',name:'Lanche sintético',category:'tradicionais',quantity:1,price:20}],subtotal:20,taxaEntrega:6,total:26,metodoPagamento:'pix',status:'Pendente',sourceSystem:'dfl_site'};
const orderId='one-fixture-order',routeId='one-fixture-route';
const orderRef=aDb.collection('Pedidos').doc(orderId);
const outbox=(db,id)=>db.collection('integration_outbox').doc(encodeURIComponent(id));
const inbox=(db,id)=>db.collection('integration_inbox').doc(encodeURIComponent(id));
let servers=[];
(async()=>{
 const s=await listen(siteHandler,true),b=await listen(bHandler,false);servers=[s.server,b.server];
 process.env.DFL_SITE_INTEGRATION_URL=s.url;process.env.DFL_ENTREGAS_INTEGRATION_URL=b.url;
 const forward=site('src/lib/integration/orderEvents.ts').buildOrderCreatedEvent({orderId,order:raw,occurredAt:new Date().toISOString()});
 // Real producer -> durable outbox -> actual relay -> signed endpoint -> real consumer.
 await orderRef.set(raw);
 const build=site('src/lib/integration/contracts.ts').buildOutboxRecord;
 await outbox(aDb,forward.event_id).create(build(forward));
 const fRelay=site('src/lib/integration/server/relay.ts');
 const forwardResult=await fRelay.drainIntegrationOutboxEvent(forward.event_id);
 assert.equal(forwardResult.sent,1,JSON.stringify(forwardResult));
 assert.equal((await outbox(aDb,forward.event_id).get()).data().status,'sent');
 assert.equal((await inbox(bDb,forward.event_id).get()).data().status,'processed');
 assert.equal((await direct(b.url,forward,false)).status,200);
 assert.equal((await direct(b.url,{...forward,payload:{...forward.payload,observacao:'synthetic collision'}},false)).status,409);
 assert.equal((await direct(b.url,forward,false,false)).status,401);
 const deliveryId=fixture.reverse.entity_id,dRef=bDb.collection('deliveries').doc(deliveryId);
 assert.equal((await dRef.get()).data().external_order_id,orderId);
 // Independent kitchen order: the actual Site producer and signed receiver
 // persist a review after preparation; unrelated price/state updates do not.
 const kitchenOrderId='one-fixture-kitchen',kitchenRef=bDb.collection('deliveries').doc('site-order-v1__'+kitchenOrderId);
 const kitchenProducer=site('src/lib/integration/orderEvents.ts');
 const combo={id:'synthetic-live-combo',name:'Combo sintético + Fanta 1L',category:'combos',price:10,bundleItems:[{productId:'synthetic-live-child',quantity:3},{productId:'synthetic-unresolved',quantity:1}]};
 const liveChild={id:'synthetic-live-child',name:'Componente do catálogo sintético',category:'tradicionais',price:5};
 const kitchenRaw={...raw,itens:[{...combo,quantity:2,...kitchenProducer.snapshotOrderBundleComponents(combo,[liveChild],2)}]};
 const kitchenCreated=kitchenProducer.buildOrderCreatedEvent({orderId:kitchenOrderId,order:kitchenRaw,occurredAt:new Date().toISOString()});
 assert.equal((await direct(b.url,kitchenCreated,false)).status,201);
 const kitchenBefore=(await kitchenRef.get()).data();
 const preparation=entregas('lib/preparation-checklist.ts');
 const kitchenItems=preparation.preparationItems(kitchenBefore);
 assert.deepEqual(kitchenItems[0].details,['6x Componente do catálogo sintético','Composição incompleta no registro — conferir cadastro']);
 assert.equal(kitchenBefore.site_order_commercial.items[0].compositionMissingCount,1);
 assert.equal(kitchenBefore.site_order_commercial.items[0].compositionSnapshotVersion,2);
 assert.equal(kitchenBefore.drinks??'','');
 const stockPlan=entregas('lib/stock-beverage-auto.ts').planBeverageAutoDeductions;
 assert.equal(stockPlan([{...kitchenBefore,completed:true,completed_at:new Date().toISOString()}],[{id:'stock-fanta',name:'Fanta 1L',unit:'un',active:true,current_quantity:24}],[]).length,0);
 const firstKeys=kitchenItems.map(i=>i.key);
 await kitchenRef.update({preparation_started_at:kitchenCreated.occurred_at,preparation_checklist:firstKeys});
 const editAt=new Date(Date.parse(kitchenCreated.occurred_at)+1000).toISOString();
 const kitchenChanged=kitchenProducer.buildOrderUpdatedEvent({orderId:kitchenOrderId,order:{...kitchenRaw,observacao:'Synthetic packing note'},status:'Em Produção',occurredAt:editAt,occurrenceId:'kitchen-edit-one'});
 assert.equal((await direct(b.url,kitchenChanged,false)).status,201);
 const changed=(await kitchenRef.get()).data();
 assert.equal(changed.preparation_review.event_id,kitchenChanged.event_id);
 assert.equal(changed.preparation_review.added,1);
 assert.deepEqual(changed.preparation_checklist,firstKeys);
 // Same event cannot reset acknowledgement, including replays after reconnect.
 assert.throws(()=>preparation.confirmPreparationReview(changed,kitchenChanged.event_id,[],editAt),/cada alteração/);
 const selected=preparation.preparationReviewTasks(changed.preparation_review).map(t=>t.id);
 await bDb.runTransaction(async tx=>{const snap=await tx.get(kitchenRef);const patch=preparation.confirmPreparationReview(snap.data(),kitchenChanged.event_id,selected,editAt);assert(patch);tx.update(kitchenRef,patch);});
 assert.equal((await direct(b.url,kitchenChanged,false)).status,200);
 assert.equal((await kitchenRef.get()).data().preparation_review.acknowledged_at,editAt);
 assert.equal((await kitchenRef.get()).data().preparation_checklist.length,firstKeys.length+1);
 const kitchenNext=kitchenProducer.buildOrderUpdatedEvent({orderId:kitchenOrderId,order:{...kitchenRaw,observacao:'Another synthetic note'},status:'Em Produção',occurredAt:new Date(Date.parse(editAt)+1000).toISOString(),occurrenceId:'kitchen-edit-two'});
 assert.equal((await direct(b.url,kitchenNext,false)).status,201);
 const nextReview=(await kitchenRef.get()).data().preparation_review;
 assert.equal(nextReview.event_id,kitchenNext.event_id);assert.equal(nextReview.acknowledged_at,undefined);
 assert.throws(()=>preparation.acknowledgePreparationReview(nextReview,kitchenChanged.event_id,editAt),/outra revisão/);
 console.log('ONE kitchen revision persisted: actual signed producer, duplicate, acknowledgement, stale acknowledgement rejected');

 // M02 actual admin edit handler -> atomic order/outbox/receipt -> signed relay -> selective review.
 const editId='one-fixture-commercial',editRef=aDb.collection('Pedidos').doc(editId),editDelivery=bDb.collection('deliveries').doc('site-order-v1__'+editId);
 const editProduct={id:'synthetic-edit-product',name:'Lanche sintético de revisão',category:'tradicionais',price:10};
 const editRaw={...raw,status:'Em Produção',tipoEntrega:'pickup',metodoPagamento:'dinheiro',trocoPara:'50',subtotal:20,taxaEntrega:0,desconto:0,total:20,itens:[{...editProduct,quantity:2,observation:'',selectedAddons:[],...kitchenProducer.snapshotOrderBundleComponents(editProduct,[editProduct],2)}]};
 await editRef.set(editRaw);
 const editCreate=kitchenProducer.buildOrderCreatedEvent({orderId:editId,order:editRaw,occurredAt:new Date().toISOString()});
 assert.equal((await direct(b.url,editCreate,false)).status,201);
 const prepared=(await editDelivery.get()).data();
 const preparedKeys=preparation.preparationItems(prepared).map(x=>x.key);
 await editDelivery.update({preparation_started_at:editCreate.occurred_at,preparation_checklist:preparedKeys});
 const revisionPolicy=site('src/lib/adminOrderRevision.ts'),revisionHandler=site('src/app/api/admin/orders/revise/route.ts');
 const revisionBody={orderId:editId,base:revisionPolicy.revisionFingerprint(editRaw),attempt:'synthetic-revision-001',lines:[{quantity:3,observation:'Sem cebola'}]};
 const request=(body,token='synthetic-admin')=>revisionHandler.POST(new Request('http://127.0.0.1/api/admin/orders/revise',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body)}));
 assert.equal((await request(revisionBody,'invalid')).status,401);
 const revised=await request(revisionBody);assert.equal(revised.status,200,await revised.clone().text());const editResult=await revised.json();
 assert.equal((await editRef.get()).data().total,30);
 assert.equal((await editDelivery.get()).data().site_commercial_revision_fence.eventId,editResult.eventId,'Entregas fenced until commercial projection');
 assert.equal((await editRef.get()).data().commercialRevision,1);
 assert.equal((await editRef.collection('CommercialRevisions').get()).size,1);
 assert.equal((await request(revisionBody)).status,200);
 assert.equal((await request({...revisionBody,attempt:'synthetic-revision-002'})).status,409);
 assert.equal((await request({...revisionBody,lines:[{quantity:4,observation:''}]})).status,409);
 assert.equal((await editRef.collection('CommercialRevisions').get()).size,1);
 const editedRelay=await fRelay.drainIntegrationOutboxEvent(editResult.eventId);assert.equal(editedRelay.sent,1,JSON.stringify(editedRelay));
 const editedDelivery=(await editDelivery.get()).data();
 assert.equal(editedDelivery.site_commercial_revision_fence,null,'exact projection consumes reservation atomically');
 assert.equal(editedDelivery.preparation_review.event_id,editResult.eventId);
 assert.equal(editedDelivery.site_order_commercial.items[0].quantity,3);
 assert.equal(editedDelivery.site_order_commercial.items[0].observation,'Sem cebola');
 assert(preparation.preparationReviewTasks(editedDelivery.preparation_review).some(task=>task.kind==='added'));
 console.log('M02 commercial edit real transaction, auth rejection, replay, stale/conflict, signed outbox and selective kitchen review PASS');
 // V18: authoritative new catalog product with server-only quote, conflict and replay.
 const extraId='synthetic-extra-product';
 await aDb.collection('CatalogoProdutos').doc(extraId).set({name:'Extra sintético',category:'tradicionais',price:5,disponivel:true});
 const catalogSnapshot=site('src/lib/integration/server/publicCatalogSnapshot.ts');
 const authority=site('src/lib/catalog.ts');
 const adminCatalog=site('src/app/api/admin/catalog/route.ts');
 const catalogMutation=(price)=>adminCatalog.POST(new Request('http://127.0.0.1/api/admin/catalog',{method:'POST',headers:{authorization:'Bearer synthetic-admin','content-type':'application/json'},body:JSON.stringify({action:'saveProduct',id:extraId,data:{name:'Extra sintético',description:'Composição atual',image:'/img/uai.webp',category:'tradicionais',price,disponivel:true,addonIds:[],detailsItems:['Queijo']}})}));
 const publicPrice=async()=>authority.publishedProducts((await catalogSnapshot.getPublicCatalogSnapshot()).products).find(p=>p.id===extraId)?.price;
 assert.equal(await publicPrice(),5,'old materialization exists prior to mutation');

 const extraBody={orderId:editId,base:revisionPolicy.revisionFingerprint((await editRef.get()).data()),attempt:'synthetic-revision-003',lines:[{quantity:3,observation:'Sem cebola'}],additions:[{id:extraId,quantity:1,observation:'',addonIds:[]}]};
 const quoteResponse=await request({...extraBody,preview:true});assert.equal(quoteResponse.status,200,await quoteResponse.clone().text());
 const quote=await quoteResponse.json();assert.equal(quote.total,35);assert.equal((await editRef.get()).data().total,30,'preview is read-only');
 assert.equal((await request(extraBody)).status,409,'server quote mandatory');
 const updatedCatalog=await catalogMutation(7);assert.equal(updatedCatalog.status,200,await updatedCatalog.clone().text());
 assert.equal((await aDb.collection('public_materialized').doc('catalog_v1').get()).exists,false,'mutation invalidates projection atomically');
 assert.equal(await publicPrice(),7,'the first post-mutation projection has current price');
 assert.equal((await request({...extraBody,quote:quote.quote})).status,409,'stale catalog quote rejected');
 const latest=await (await request({...extraBody,preview:true})).json();assert.equal(latest.total,37);
 const extraResponse=await request({...extraBody,quote:latest.quote});assert.equal(extraResponse.status,200,await extraResponse.clone().text());
 const added=await extraResponse.json();assert.equal((await editRef.get()).data().total,37);
 assert.equal((await request({...extraBody,quote:latest.quote})).status,200,'same receipt replay');
 assert.equal((await editRef.collection('CommercialRevisions').get()).size,2);
 assert.equal((await fRelay.drainIntegrationOutboxEvent(added.eventId)).sent,1);
 const addedDelivery=(await editDelivery.get()).data();
 assert(addedDelivery.site_order_commercial.items.some(i=>i.id===extraId&&i.quantity===1&&i.unit_price===7));
 assert.equal(addedDelivery.preparation_review.event_id,added.eventId);
 console.log('V20-R1 catalog real: atomic invalidation, first price correct, stale quote refused PASS');
 console.log('V18: new authoritative catalog item, read-only quote, stale price rejected, idempotent receipt, real signed delivery review PASS');
 // V19/V20: exact commercial review ACK, written with the local review and
 // relayed through the existing signed transport. No status/tracking mutation.
 const ackBuilder=entregas('lib/integration/atomicPreparationReviewRecord.ts');
 const selectedCurrent=preparation.preparationReviewTasks(addedDelivery.preparation_review).map(task=>task.id);
 const confirmedAt=new Date(Date.now()+100).toISOString();
 const ackPatch=preparation.confirmPreparationReview(addedDelivery,added.eventId,selectedCurrent,confirmedAt);
 const record=ackBuilder.buildAtomicPreparationReviewRecord({...addedDelivery,...ackPatch,id:editDelivery.id});
 assert.equal(record.causation_id,added.eventId);
 assert.equal(record.payload.commercialRevisionRef.revision,2);
 await bDb.runTransaction(async tx=>{const snap=await tx.get(editDelivery);assert.equal(snap.data().preparation_review.event_id,added.eventId);
   tx.update(editDelivery,ackPatch);tx.create(outbox(bDb,record.event_id),record);});
 const ackEvent=Object.fromEntries(Object.entries(record).filter(([key])=>['event_id','event_type','occurred_at','source_system','entity_type','entity_id','schema_version','payload','correlation_id','causation_id'].includes(key)));
 const beforeAck=(await editRef.get()).data();
 const ackRelay=entregas('lib/integration/server/reverseRelay.ts');
 const receipt=await ackRelay.drainReverseIntegrationEventIds([record.event_id]);
 assert.equal(receipt.sent,1,JSON.stringify(receipt));
 const afterAck=(await editRef.get()).data();
 assert.equal(afterAck.commercialRevisionAcknowledgement.eventId,added.eventId);
 assert.equal(afterAck.commercialRevisionAcknowledgement.revision,2);
 assert.equal(afterAck.status,beforeAck.status);assert.equal(afterAck.total,beforeAck.total);
 assert.equal(afterAck.deliveryTrackingLastEventId,beforeAck.deliveryTrackingLastEventId);
 assert.equal((await direct(s.url,ackEvent,true)).status,200);
 const forged={...ackEvent,payload:{...ackEvent.payload,acknowledgedAt:new Date(Date.parse(confirmedAt)+1).toISOString()},occurred_at:new Date(Date.parse(confirmedAt)+1).toISOString()};
 assert.equal((await direct(s.url,forged,true)).status,409);
 const oldPatch=preparation.confirmPreparationReview(editedDelivery,editResult.eventId,preparation.preparationReviewTasks(editedDelivery.preparation_review).map(t=>t.id),confirmedAt);
 const oldRecord=ackBuilder.buildAtomicPreparationReviewRecord({...editedDelivery,...oldPatch,id:editDelivery.id});
 const oldEvent=Object.fromEntries(Object.entries(oldRecord).filter(([key])=>Object.hasOwn(ackEvent,key)));
 const oldResponse=await direct(s.url,oldEvent,true);assert.equal(oldResponse.status,201);
 assert.equal((await oldResponse.json()).stale_ignored,true);
 assert.equal((await editRef.get()).data().commercialRevisionAcknowledgement.eventId,added.eventId);
 console.log('V20 exact revision ACK: transactional source, signed relay, replay, collision, stale receipt, unchanged status/total/tracking PASS');
 // V20-R1: real signed reservation vs a route departure reading that same delivery.
 const raceRoute=bDb.collection('routes').doc('synthetic-revision-race');
 await raceRoute.set({status:'aberta',id:raceRoute.id});
 await editDelivery.update({route_id:raceRoute.id,fulfillment_mode:'delivery'});
 const readiness=entregas('lib/operation/route-departure-readiness.ts');
 const fenceClient=site('src/lib/integration/server/commercialRevisionFence.ts');
 const raceFence={orderId:editId,eventId:'evt-v1__order.updated__'+editId+'__commercial-race-attempt-0001',revision:3,baseCents:3700,nextCents:3700};
 async function depart(){return bDb.runTransaction(async tx=>{
  const [r,d]=await Promise.all([tx.get(raceRoute),tx.get(editDelivery)]);
  if(!readiness.routeDepartureSignature({...r.data(),id:r.id},[{...d.data(),id:d.id}]))throw Error('blocked');
  tx.update(raceRoute,{started_at:new Date().toISOString()});
 });}
 const results=await Promise.allSettled([fenceClient.sendRevisionFence(raceFence,'reserve'),depart()]);
 assert.equal(results.filter(x=>x.status==='fulfilled').length,1,'only reservation OR route departure can win');
 if(results[0].status==='fulfilled'){
   await fenceClient.sendRevisionFence(raceFence,'reserve');
   await fenceClient.sendRevisionFence(raceFence,'release');
   await assert.rejects(()=>fenceClient.sendRevisionFence(raceFence,'reserve'));
   await depart();
 }else await assert.rejects(()=>fenceClient.sendRevisionFence(raceFence,'reserve'));
 // End-to-end rejection at Site after Entregas departure, before reverse
 // tracking reaches the Site. No commercial write/outbox/receipt is allowed.
 const blockedLines=revisionPolicy.revisionLines(afterAck).map((row,i)=>i===0?{...row,observation:'Sem cebola, conferir'}:row);
 const blockedBody={orderId:editId,base:revisionPolicy.revisionFingerprint(afterAck),attempt:'synthetic-revision-route-block',lines:blockedLines};
 const blocked=await request(blockedBody);assert.equal(blocked.status,409,await blocked.clone().text());assert.equal((await blocked.json()).error,'REVISION_OPERATIONAL_CONFLICT');
 assert.equal((await editRef.get()).data().total,37);
 assert.equal((await editRef.get()).data().commercialRevision,2);
 assert.equal((await editRef.collection('CommercialRevisions').get()).size,2);
 assert.equal((await editRef.collection('CommercialRevisionState').doc('current').get()).exists,false);
 await editDelivery.update({route_id:'',fulfillment_mode:'pickup'});
 console.log('V20-R1 signed fence vs departure transaction: exactly one winner, replay/release/tombstone PASS');
 // Paid state at Entregas can be ahead of Site; refuse a monetary change
 // without inventing a collection/refund rule. Observation-only stays legal.
 await editDelivery.update({is_paid:true});
 const paidBody={...blockedBody,attempt:'synthetic-revision-paid-block',lines:blockedLines.map((row,i)=>i===0?{...row,quantity:row.quantity+1}:row)};
 const paidRevision=await request(paidBody);assert.equal(paidRevision.status,409,await paidRevision.clone().text());assert.equal((await paidRevision.json()).error,'REVISION_PAYMENT_REVIEW');
 assert.equal((await editDelivery.get()).data().is_paid,true);
 assert.equal((await editRef.get()).data().total,37);
 // Lose an ACK after the actual reservation transaction. Same proposal is
 // resumable and cannot silently release the fence or duplicate a receipt.
 const lostBody={...blockedBody,attempt:'synthetic-revision-lost-ack'};
 loseFenceReply=true;
 const lost=await request(lostBody);assert.equal(lost.status,409,await lost.clone().text());assert.equal((await lost.json()).error,'REVISION_UNAVAILABLE');
 const pending=await (await request({orderId:editId,pendingStatus:true})).json();assert.equal(pending.attempt,lostBody.attempt);assert.equal(pending.state,'pending');
 assert.equal((await editRef.get()).data().commercialRevision,2);
 assert((await editDelivery.get()).data().site_commercial_revision_fence);
 const retry=await request(lostBody);assert.equal(retry.status,200,await retry.clone().text());const resumed=await retry.json();
 assert.equal((await request(lostBody)).status,200);
 assert.equal((await editRef.collection('CommercialRevisions').get()).size,3);
 assert.equal((await editRef.get()).data().total,37);
 assert.equal((await fRelay.drainIntegrationOutboxEvent(resumed.eventId)).sent,1);
 assert.equal((await editDelivery.get()).data().site_commercial_revision_fence,null);
 assert.equal((await editDelivery.get()).data().is_paid,true);
 assert.equal((await editRef.collection('CommercialRevisionState').doc('current').get()).exists,false);
 console.log('V20-R3 actual Site refusal after departure, confirmed payment protection, lost reservation ACK and idempotent resume PASS');




 await bDb.collection('routes').doc(routeId).set({name:'Synthetic route',started_at:new Date().toISOString(),status:'na_rua'});
 await dRef.update({route_id:routeId,order_index:1,completed:false});
 const other=bDb.collection('deliveries').doc('synthetic-other');
 await other.set({route_id:routeId,order_index:2,completed:false,address_string:'Synthetic other stop'});
 const rec=entregas('lib/integration/server/reverseReconciler.ts');
 const relay=entregas('lib/integration/server/reverseRelay.ts');
 const position=async()=>{
  const result=await rec.reconcileReverseTrackingOutbox({tracking:true,recovery:false,analytics:false,routeId});
  assert.equal(result.positionEventIds.length,1);
  return result.positionEventIds[0];
 };
 const getEvent=async id=>{const x=(await outbox(bDb,id).get()).data();const {event_id,event_type,occurred_at,source_system,entity_type,entity_id,schema_version,payload,correlation_id}=x;return {event_id,event_type,occurred_at,source_system,entity_type,entity_id,schema_version,payload,correlation_id};};
 const [first,concurrent]=await Promise.all([position(),position()]);assert.equal(concurrent,first,"concurrent unchanged observation emits one event");assert.equal(await position(),first,'unchanged does not create event');
 await other.update({order_index:0});
 const second=await position();assert.notEqual(second,first);
 await other.update({order_index:2});
 const third=await position();assert.notEqual(third,first,'A -> B -> A receives a distinct revision');
 const [e1,e2,e3]=await Promise.all([first,second,third].map(getEvent));
 assert(e1.payload.trackingPositionRevision<e2.payload.trackingPositionRevision&&e2.payload.trackingPositionRevision<e3.payload.trackingPositionRevision);
 assert.deepEqual([e1.payload.stopsAhead,e2.payload.stopsAhead,e3.payload.stopsAhead],[0,1,0]);
 assert.equal((await relay.drainReverseIntegrationEventIds([first])).ok,true);
 outage=true;assert.equal((await relay.drainReverseIntegrationEventIds([third])).ok,false);
 assert.equal((await outbox(bDb,third).get()).data().status,'failed');
 assert.equal((await relay.drainReverseIntegrationEventIds([third])).ok,true);
 assert.equal((await relay.drainReverseIntegrationEventIds([second])).ok,true,'stale receipt must acknowledge without applying');
 const state=async()=> (await orderRef.get()).data();
 assert.equal((await state()).deliveryTrackingPositionRevision,e3.payload.trackingPositionRevision);
 assert.equal((await state()).deliveryStopsAhead,0);
 assert.equal((await inbox(aDb,second).get()).data().processing_outcome,'ignored_stale');
 assert.equal((await direct(s.url,e3,true)).status,200);
 const modified={...e3,payload:{...e3.payload,routeName:'different synthetic route'}};
 assert.equal((await direct(s.url,modified,true)).status,409);
 assert.equal((await direct(s.url,e3,true,false)).status,401);
 const legacy={...e2,event_id:'synthetic-legacy-position',occurred_at:new Date().toISOString(),payload:{...e2.payload}};
 delete legacy.payload.trackingPositionRevision;delete legacy.payload.trackingPositionState;
 assert.equal((await direct(s.url,legacy,true)).status,201);
 assert.equal((await state()).deliveryStopsAhead,0);
 assert.equal((await state()).deliveryTrackingPositionRevision,e3.payload.trackingPositionRevision);
 assert.equal((await aDb.collection('integration_notification_intents').get()).size,0,'silent geometry must not notify');
 // Source unassignment is another authoritative snapshot, not an old route position.
 await dRef.update({route_id:''});
 const unassigned=await rec.reconcileReverseTrackingOutbox({tracking:true,recovery:false,analytics:false,deliveryId});
 assert.equal(unassigned.positionEventIds.length,1);
 assert.equal((await relay.drainReverseIntegrationEventIds(unassigned.positionEventIds)).ok,true);
 assert.equal((await state()).deliveryStopsAhead,null);assert.equal((await state()).deliveryRouteId,null);
 // A canceled order cannot be resurrected by a later authorized source snapshot.
 await orderRef.update({status:'Cancelado'});
 await dRef.update({route_id:routeId,order_index:1});
 const afterCancel=await position();
 assert.equal((await relay.drainReverseIntegrationEventIds([afterCancel])).ok,true);
 assert.equal((await state()).status,'Cancelado');assert.equal((await state()).deliveryRouteId,null);
 // Separate order: actual dispatch and physical completion remain authoritative.
 const terminalOrderId='one-fixture-terminal',terminalOrder=aDb.collection('Pedidos').doc(terminalOrderId);
 const terminalForward=site('src/lib/integration/orderEvents.ts').buildOrderCreatedEvent({orderId:terminalOrderId,order:raw,occurredAt:new Date().toISOString()});
 await terminalOrder.set(raw);
 await outbox(aDb,terminalForward.event_id).create(build(terminalForward));
 assert.equal((await fRelay.drainIntegrationOutboxEvent(terminalForward.event_id)).sent,1);
 const terminalDeliveryId='site-order-v1__'+terminalOrderId,terminalDelivery=bDb.collection('deliveries').doc(terminalDeliveryId);
 const pixAt=new Date().toISOString();
 const paid={...(await terminalDelivery.get()).data(),id:terminalDeliveryId,payment_method:'pix',is_paid:true,payment_state:'paid',site_payment_confirmed_at:pixAt};
 const pix=await entregas('lib/integration/atomicPixRecord.ts').buildAtomicSitePixRecord(paid,pixAt);
 await bDb.runTransaction(async tx=>{tx.update(terminalDelivery,{payment_method:'pix',is_paid:true,payment_state:'paid',site_payment_confirmed_at:pixAt});tx.create(outbox(bDb,pix.event_id),pix);});
 assert.equal((await relay.drainReverseIntegrationEventIds([pix.event_id])).ok,true);
 assert.equal((await terminalOrder.get()).data().isPaid,true);
 const terminalRoute='one-fixture-terminal-route',started=new Date().toISOString();
 await bDb.collection('routes').doc(terminalRoute).set({name:'Synthetic terminal route',started_at:started,status:'na_rua'});
 await terminalDelivery.update({route_id:terminalRoute,order_index:1,completed:false});
 const dispatch=await rec.reconcileReverseTrackingOutbox({tracking:true,recovery:false,analytics:false,routeId:terminalRoute});
 assert.equal(dispatch.positionEventIds.length,1);
 const dispatchId=dispatch.eventIds.find(id=>id.includes('delivery.out_for_delivery'));
 assert(dispatchId);
 assert.equal((await relay.drainReverseIntegrationEventIds([dispatch.positionEventIds[0],dispatchId])).ok,true);
 assert.equal((await terminalOrder.get()).data().status,'Saiu para Entrega');
 const completedAt=new Date().toISOString();
 await terminalDelivery.update({completed:true,completed_at:completedAt,site_completion_sync_pending:true,operational_completion_source:'dfl_entregas'});
 const terminal=await rec.reconcileReverseTrackingOutbox({tracking:true,recovery:false,analytics:false,deliveryId:terminalDeliveryId,terminalOnly:true});
 assert.equal(terminal.terminalEventIds.length,1);
 const terminalRelay=await relay.drainReverseIntegrationEventIds(terminal.terminalEventIds);
 assert.equal(terminalRelay.ok,true,JSON.stringify(terminalRelay));
 assert.equal((await terminalOrder.get()).data().status,'Finalizado');
 assert.equal((await terminalOrder.get()).data().deliveryOperationalCompleted,true);
 assert.equal((await terminalDelivery.get()).data().site_completion_sync_pending,false);
 const oldTerminalPosition=await getEvent(dispatch.positionEventIds[0]);
 assert.equal((await direct(s.url,oldTerminalPosition,true)).status,200);
 assert.equal((await terminalOrder.get()).data().status,'Finalizado');
 assert(!traces.some(x=>x.status===400),'all commercial mirrors accepted');
 if(process.env.ONE_FINANCE_ROOT){
  const financeRoot=path.resolve(process.env.ONE_FINANCE_ROOT),finance=loader(financeRoot,path.join(financeRoot,'src'),null);
  const {PGlite}=require(path.join(financeRoot,'node_modules/@electric-sql/pglite'));
  const {mkdtempSync,rmSync}=fs,dir=mkdtempSync(path.join(require('node:os').tmpdir(),'one-finance-real-'));
  let pg=new PGlite(dir);
  const {isFinanceFact,projectFinanceFacts}=finance('src/lib/one/financeProjection.ts');
  const {verifySignedProjection}=finance('src/lib/one/financeTransport.ts');
  const {createFinanceGateway}=finance('src/lib/one/financeGateway.ts');
  const {reconcileFinanceProjection}=finance('src/lib/one/financeReconciliation.ts');
  const key=crypto.randomBytes(32),tenant='demo-one',keyId='lab';
  const bridge=site('src/lib/integration/server/financeProjectionDev.ts');
  const gateway=createFinanceGateway({enabled:true,
   verify:(body,headers)=>verifySignedProjection(body,headers,{nowEpochSeconds:Math.floor(Date.now()/1000),validate:isFinanceFact,resolveKey:(t,s,k)=>t===tenant&&s==='dfl_site'&&k===keyId?{secret:key,active:true}:undefined}),
   accept:async fact=>(await pg.query('select one_projection_lab.accept_fact($1::jsonb) as receipt',[JSON.stringify(fact)])).rows[0].receipt,
   authorizeReader:async()=>({tenant,context:'dfl',permission:'finance:projection:read'}),
   readSnapshot:async t=>({tenant:t,complete:true,facts:(await pg.query('select fact from one_projection_lab.receipts where tenant=$1 union all select fact from one_projection_lab.conflicts where tenant=$1',[t])).rows.map(row=>row.fact)}),
   project:projectFinanceFacts,reconcile:reconcileFinanceProjection});
  let failAfterCommit=true;
  const server=http.createServer(async(req,res)=>{try{
   const chunks=[];for await(const c of req)chunks.push(c);
   const h=req.headers,ack=await gateway.ingest(Buffer.concat(chunks),{tenant:h['x-one-tenant'],source:h['x-one-source'],keyId:h['x-one-key-id'],audience:h['x-one-audience'],issuedAt:h['x-one-issued-at'],signature:h['x-one-signature']});
   if(failAfterCommit&&ack.status==='accepted'){failAfterCommit=false;res.writeHead(503);res.end('{}');return;}
   res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(ack));
  }catch(err){res.writeHead(500);res.end('{}');console.error(err);}});
  try{
   await pg.exec(fs.readFileSync(path.join(financeRoot,'docs/one/finance-projection-lab.sql'),'utf8'));
   await new Promise(r=>server.listen(0,'127.0.0.1',r));
   const input={tenant,orderId:terminalOrderId,completionEventId:terminal.terminalEventIds[0]};
   const ids=await bridge.queueFinalizedFinanceDev(input);assert.equal(ids.length,2);
   assert.deepEqual(await bridge.queueFinalizedFinanceDev(input),ids);
   assert.deepEqual(await bridge.queueFinalizedFinanceDev({...input,orderId:orderId}),[]);
   const cfg={url:'http://127.0.0.1:'+server.address().port+'/projection',keyId,secret:key};
   assert.equal(await bridge.relayFinanceDev(ids[1],{...cfg,secret:crypto.randomBytes(32)}),'pending');
   assert.equal(await bridge.relayFinanceDev(ids[1],cfg),'pending','payment persisted but ACK lost');
   assert.equal((await gateway.read()).status,'review','payment before sale must remain review');
   await pg.close();pg=new PGlite(dir);
   assert.equal(await bridge.relayFinanceDev(ids[1],cfg),'sent','restart and replay acknowledge exact original');
   assert.equal(await bridge.relayFinanceDev(ids[0],cfg),'sent');
   const result=await gateway.read();assert.equal(result.status,'ready');assert.equal(result.rows.length,1);
   assert.equal(result.rows[0].saleCents,2600);assert.equal(result.rows[0].paymentCents,2600);assert.equal(result.rows[0].settlementCents,null);
   assert.equal(result.rows[0].state,'payment-matched');
   assert.equal(Number((await pg.query('select count(*) as n from one_projection_lab.receipts')).rows[0].n),2);
   console.log('ONE FINANCE REAL: authenticated Site/Entregas receipts -> separate durable outbox -> signed HTTP -> Finance PostgreSQL/PGlite gateway; invalid signature, payment before sale, lost ACK, disk reopen and replay, exactly two facts, no ledger PASS');
  }finally{await new Promise(r=>server.close(r));await pg.close();rmSync(dir,{recursive:true,force:true});}
 }else throw Error('ONE_FINANCE_ROOT is required for full three-app gate');
 console.log('ONE REAL FIRESTORE + HTTP: Site producer/relay -> Entregas persisted; A/B/A -> Site persisted; outage/retry, duplicate, conflict, signature, stale, legacy, unassignment, cancellation and physical terminal ACK PASS');
 console.log(JSON.stringify({firestore:'loopback emulator, two demo projects',transport:'real local HTTP',positionRevisions:[e1,e2,e3].map(e=>e.payload.trackingPositionRevision),positionEvents:[first,second,third],http:traces}));
// Uma biblioteca carregada no teste (PGlite) pode redefinir o código de saída: a falha é reafirmada ao sair.
})().catch(e=>{console.error(e);process.on('exit',()=>{process.exitCode=1})}).finally(async()=>{for(const server of servers)await new Promise(r=>server.close(r));await Promise.all([deleteApp(aApp),deleteApp(bApp)]);});
