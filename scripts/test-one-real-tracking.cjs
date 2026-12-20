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
Object.assign(process.env,{DFL_INTEGRATION_SIGNING_SECRET:secret,DFL_INTEGRATION_RELAY_ENABLED:'true',DFL_REVERSE_INTEGRATION_RELAY_ENABLED:'true',DFL_TRACKING_POSITION_REVISION_V1:'1'});
function loader(root,alias,db){
 const cache=new Map();
 const mocks={'server-only':{},'firebase-admin/firestore':firestore,'./admin':{adminDb:db},
  'next/server':{NextResponse:{json:(data,init)=>Response.json(data,init)},after:()=>{}},
  '@/lib/analytics/server/projector':{projectOrderById:async()=>{},projectOrderEvent:async()=>{},projectEntregasNativeDeliveryEvent:async()=>{throw Error('unexpected analytics')}},
  '@/lib/customerPush/server':{notifyCustomerPickupReady:async()=>{}},
  '@/lib/server/observability':{errorCode:()=> 'local-lab',finishRouteTrace:()=>{},startRouteTrace:()=>({id:'local-lab'})},
  './messagingProjection':{ensureCommercialMessagingIntent:async()=>({})},
  './messagingFastLane':{drainMessagingIntentFastLane:async()=>({attempted:false})},
  'firebase/firestore':{doc:()=>{throw Error('client write forbidden')}},
  '@/lib/firebase':{db:{}},
  '@/lib/integration/server/pixConfirmation':{},'@/lib/integration/server/contactCorrection':{},
  '@/lib/integration/server/sitePixCopy':{},'@/lib/integration/server/sitePixConfirmation':{},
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
const siteHandler=site('src/app/api/integration/events/route.ts'),bHandler=entregas('app/api/integration/events/route.ts');
let outage=false;const traces=[];
async function listen(handler,isSite){
 const server=http.createServer(async(req,res)=>{
  try{
   const chunks=[];for await(const chunk of req)chunks.push(chunk);
   const body=Buffer.concat(chunks).toString('utf8');
   if(isSite&&outage){outage=false;res.writeHead(503,{'content-type':'application/json'});res.end('{"ok":false}');return;}
   const response=await handler.POST(new Request('http://127.0.0.1'+req.url,{method:req.method,headers:req.headers,body}));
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
 console.log('ONE REAL FIRESTORE + HTTP: Site producer/relay -> Entregas persisted; A/B/A -> Site persisted; outage/retry, duplicate, conflict, signature, stale, legacy, unassignment, cancellation and physical terminal ACK PASS');
 console.log(JSON.stringify({firestore:'loopback emulator, two demo projects',transport:'real local HTTP',positionRevisions:[e1,e2,e3].map(e=>e.payload.trackingPositionRevision),positionEvents:[first,second,third],http:traces}));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{for(const server of servers)await new Promise(r=>server.close(r));await Promise.all([deleteApp(aApp),deleteApp(bApp)]);});
