'use strict';
// Production store action + transaction double. No service, real order, or message.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const load=require('./helpers/load-ts.cjs');
const h=load('lib/operation/route-departure-readiness.ts');
const drafts=load('lib/operation/departure-local-draft.ts');
const guards=load('lib/operation/remoteOperationGuards.ts');
const returns=load('lib/operation/return-to-store.ts');
const critical=load('lib/operation/critical-write-confirmation.ts');
const attempts=load('lib/delivery-attempts.ts');
const revisions=load('lib/store/guardedEntityUpdate.ts');
const site=load('lib/integration/site-order.ts');
const time=load('lib/operational-time.ts');
const {isFutureScheduledDelivery}=load('lib/scheduled-delivery.ts');
const stamp='2026-12-30T18:00:00.000Z',next='2026-12-30T18:01:00.000Z';
const order=(id,r,extra={})=>({id,route_id:r,source_system:'dfl_site',site_order_status:'Aceito',origin:'loja',fulfillment_mode:'delivery',completed:false,updated_at:stamp,order_updated_at:stamp,address_string:'Rua sintética',order_id:id,value:40,payment_method:'dinheiro',change_for:50,drinks:'Coca',...extra});
const route=id=>({id,name:id,status:'aberta',motoboy_id:'m',motoboy_name:'M',change_money:20,created_at:stamp,updated_at:stamp});
const src=fs.readFileSync('store/useAppStore.ts','utf8');
const start=src.indexOf('      startRoute: async'),end=src.indexOf('\n\n      deleteRoute: async',start);
assert(start>=0&&end>start);
const code=ts.transpileModule('('+src.slice(start+'      startRoute: '.length,end).trim().replace(/,$/,'')+')',{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
function harness(initialRoutes,initialOrders){
  const clone=x=>structuredClone(x);
  let state={routes:clone(initialRoutes),deliveries:clone(initialOrders),user:{uid:'u'},storeSettings:{notificationPreferences:{}},syncError:false,isSyncing:false};
  const remote={routes:new Map(initialRoutes.map(x=>[x.id,clone(x)])),deliveries:new Map(initialOrders.map(x=>[x.id,clone(x)]))};
  const journals=[],notifications=[],kicks=[];
  let beforeAck=null,attemptNo=0;
  const snap=(ref,data)=>({id:ref.id,ref,metadata:{hasPendingWrites:false},exists:()=>!!data,data:()=>clone(data)});
  const snapshot=ref=>snap(ref,remote[ref.name].get(ref.id));
  const globals={...h,...guards,...returns,...critical,...revisions,...site,...time,isFutureScheduledDelivery,
    db:{},doc:(_db,name,id)=>({name,id}),collection:(_db,name)=>name,where:(_f,_op,id)=>id,query:(name,id)=>({name,id}),
    getDocsFromServer:async q=>({docs:[...remote[q.name]].filter(([,x])=>x.route_id===q.id).map(([id,x])=>snap({name:q.name,id},x))}),
    getDocFromServer:async ref=>snapshot(ref),
    runTransaction:async(_db,fn)=>{
      const writes=[];
      const result=await fn({get:async ref=>snapshot(ref),update:(ref,patch)=>writes.push([ref,patch])});
      for(const [ref,patch] of writes)remote[ref.name].set(ref.id,{...remote[ref.name].get(ref.id),...clone(patch)});
      if(beforeAck){const f=beforeAck;beforeAck=null;f(result,state,remote);}
      return result;
    },
    sanitizeForFirebase:x=>JSON.parse(JSON.stringify(x)),queueEntityWrite:async(_a,_b,f)=>f(),
    get:()=>({...state,initData:async()=>{state={...state,routes:[...remote.routes.values()].map(clone),deliveries:[...remote.deliveries.values()].map(clone)}}}),
    set:f=>{state={...state,...f(state)}},
    newCriticalAttemptId:()=>String(++attemptNo),syncOwnerStillCurrent:(a,b)=>a===b,
    beginOperationalWrite:()=>attemptNo,finishOperationalWrite:(_uid,_receipt,status)=>journals.push(status),
    kickSiteRoute:async(id,options)=>{kicks.push([id,options.reason]);return {}},
    notifyRouteStarted:(...args)=>notifications.push(args),scheduleRouteDurationReminder:()=>{},
    groupDeliveriesByStop:rows=>rows,
    resolveDestination:d=>({state:d?.maps_link?'order':d?.address_string?'automatic':'missing'}),
    destinationNeedsCheck:state=>state!=='order'&&state!=='customer'&&state!=='automatic',
    toast:{warning:()=>{}},console:{info:()=>{},warn:()=>{},error:()=>{}}
  };
  return {start:vm.runInNewContext(code,globals),get state(){return state},remote,journals,notifications,kicks,
    beforeAck:f=>{beforeAck=f},sync:()=>globals.get().initData()};
}
(async()=>{
  const r1=route('r1'),r2=route('r2');
  const old=order('historical','r1'),fresh=order('new','r2');
  const rig=harness([r1,r2],[old,fresh]);
  const storage=new Map(),browser={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
  const key=drafts.departureLocalDraftKey('hml:test','u',r1);
  const allKeys=['packages','beverages','cash','instructions'];
  const receipts=h.departureTaskFingerprints(r1,[old]);
  drafts.writeDepartureLocalDraft(browser,key,receipts);
  // Real start action rejects material change; a caller reporting false must not clear progress.
  rig.remote.deliveries.set(old.id,{...old,address_string:'Rua alterada',updated_at:next});
  const initial=h.routeDepartureSignature(r1,[old]);
  await drafts.submitDepartureDraft(async()=>{await assert.rejects(rig.start(r1.id,initial),/atualizada/);return false;},()=>drafts.writeDepartureLocalDraft(browser,key,null));
  const reloaded=drafts.readDepartureLocalDraft(browser,key);
  assert.deepEqual(h.matchingDepartureTasks(h.departureTaskFingerprints(r1,rig.state.deliveries),reloaded,allKeys),['packages','beverages','cash']);
  assert.equal(rig.notifications.length,0);assert.equal(rig.kicks.length,0);
  assert.equal(drafts.readDepartureLocalDraft(browser,drafts.departureLocalDraftKey('production:test','u',r1)),null);
  assert.equal(drafts.readDepartureLocalDraft(browser,drafts.departureLocalDraftKey('hml:test','other',r1)),null);
  const observed=rig.state.deliveries.find(x=>x.id===old.id);
  // Site notice plus administrative revision is not a material change.
  const notice={...observed,site_order_status:'Pronto',site_order_last_event_id:'synthetic',updated_at:'2026-12-30T18:02:00Z',order_updated_at:'2026-12-30T18:02:00Z'};
  rig.remote.deliveries.set(old.id,notice);
  assert.deepEqual(h.matchingDepartureTasks(h.departureTaskFingerprints(r1,[notice]),h.departureTaskFingerprints(r1,[observed]),allKeys),allKeys);
  assert.equal(h.reconcileDepartureSignature(r1,[observed],[{...notice,value:41}],h.routeDepartureSignature(r1,[observed]),guards.isDeliveryRevisionOnlyAdvance),null);
  // Concurrent local revision ahead of the checked screen, but behind the committed ACK.
  rig.beforeAck((_ack,state)=>{state.routes=state.routes.map(x=>x.id===r1.id?{...x,updated_at:next}:x)});
  await drafts.submitDepartureDraft(async()=>{await rig.start(r1.id,h.routeDepartureSignature(r1,[observed]));return true},()=>drafts.writeDepartureLocalDraft(browser,key,null));
  const first=rig.state.routes.find(x=>x.id===r1.id);
  assert.equal(first.departure_operation_id,rig.remote.routes.get(r1.id).departure_operation_id);
  assert.equal(drafts.readDepartureLocalDraft(browser,key),null);
  assert.equal(rig.notifications.length,1);
  await assert.rejects(rig.start(r1.id,initial),/já saiu/);
  assert.equal(rig.notifications.length,1);assert.equal(rig.kicks.length,1);
  // Real return/transition guards; synthesize only the documented persisted patch.
  const visit={id:'visit-1',route_id:r1.id,at:next,reason:'customer_absent',physical_visit_confirmed:true,operational_date:'2026-12-30',motoboy_id:'m'};
  const back={attempt_id:visit.id,route_id:r1.id,at:next,reason:'customer_absent'};
  const returnPatch={return_to_store:back,delivery_attempts:attempts.appendDeliveryAttempt([],visit)};
  guards.assertRemoteDeliveryTransition(notice,notice,returnPatch,first,true);
  const returned={...notice,...returnPatch};
  assert.equal(returns.isAwaitingRedelivery(returned),true);
  assert.equal(h.routeDepartureActiveDeliveries(r1,[returned]).length,0);
  assert.throws(()=>guards.assertRemoteDeliveryTransition(returned,returned,{completed:true},first,true),/voltou para a loja/);
  const reinsert={route_id:r2.id,return_to_store:null,redispatch:{after_attempt_id:visit.id,at:next},updated_at:next};
  guards.assertRemoteDeliveryTransition(returned,returned,reinsert,r2,true);
  rig.remote.deliveries.set(old.id,{...returned,...reinsert});
  // An unrelated unresolved return in the same historical route cannot block active work.
  const historicalAwaiting={...order('old-return',r2.id,{site_order_status:'Pendente'}),return_to_store:{...back,route_id:r2.id}};
  rig.remote.deliveries.set(historicalAwaiting.id,historicalAwaiting);
  await rig.sync();
  const secondObserved=rig.state.routes.find(x=>x.id===r2.id);
  const secondSig=h.routeDepartureSignature(secondObserved,rig.state.deliveries);
  assert.equal(h.routeDepartureActiveDeliveries(secondObserved,rig.state.deliveries).length,2);
  rig.beforeAck((ack,state)=>{
    // A newer local snapshot with the same exact committed attempt must survive.
    state.routes=state.routes.map(x=>x.id===r2.id?{...ack,updated_at:new Date(Date.parse(ack.updated_at)+1000).toISOString(),drinks_summary:'newer'}:x);
  });
  await rig.start(r2.id,secondSig);
  const second=rig.state.routes.find(x=>x.id===r2.id);
  assert.equal(second.drinks_summary,'newer');assert.equal(second.departure_ready_count,2);
  const delivery=rig.remote.deliveries.get(old.id);
  guards.assertRemoteDeliveryTransition(delivery,delivery,{completed:true},second,true);
  assert.equal(h.routeDepartureActiveDeliveries(second,[{...delivery,completed:true},fresh,historicalAwaiting]).length,1);
  assert.equal(returns.confirmedAttemptVisits([{...delivery,delivery_attempts:[visit,visit]}],new Set([r1.id,r2.id]),'2026-12-30',{id:'m',name:'M'}).length,1);
  assert.equal(rig.notifications.length,2);assert.equal(rig.kicks.length,2);
  // Unknown newer local state must not silently overwrite or fabricate success.
  const concurrent={...r2,updated_at:'2099-01-01T00:00:00Z',drinks_summary:'concurrent'};
  assert.equal(h.departureAckProjection(concurrent,second),null);
  assert.equal(h.departureAckProjection(concurrent,second,r2,guards.isRevisionOnlyAdvance).departure_operation_id,second.departure_operation_id);
  assert.equal(h.departureAckProjection({...concurrent,motoboy_id:'other'},second,r2,guards.isRevisionOnlyAdvance),null);
  const changed={...fresh,site_order_commercial:{items:[{name:'X',quantity:1}]}};
  const reordered={...changed,site_order_commercial:{items:[{quantity:1,name:'X'}]}};
  assert.equal(h.departureTaskFingerprints(r2,[changed]).packages,h.departureTaskFingerprints(r2,[reordered]).packages);
  console.log('TERMINAL departure: real start closure, draft ACK/reload, material/nonmaterial CAS, two departures, return/reinsertion/completion guards, concurrent ACK, idempotence PASS (transaction double)');
})().catch(e=>{console.error(e);process.exitCode=1});
