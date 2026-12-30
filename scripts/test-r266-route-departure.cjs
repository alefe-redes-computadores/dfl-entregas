'use strict';
/** R266 hermetic: no network, no real Firestore, no WhatsApp. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
let n=0;
const eq=(actual,expected,label)=>{assert.deepEqual(actual,expected,label);n++};
const ok=(actual,label)=>{assert.ok(actual,label);n++};
const read=name=>fs.readFileSync(name,'utf8');
// R19: a conferência usa o helper verdadeiro de avisos do Site, também isolado.
const siteNoticeGuards=require("./helpers/load-residual-pure.cjs").loadPure('lib/operation/remoteOperationGuards.ts');
const mod={exports:{}};
new Function('require','module','exports',ts.transpileModule(
 read('lib/operation/route-departure-readiness.ts'),
 {fileName:'route-departure-readiness.ts',compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}
).outputText)((id)=>{
 if(id==='@/lib/integration/site-order')return {isCancelledSiteDelivery:delivery=>delivery.site_order_status==='Cancelado'||Boolean(delivery.operational_dismissed_at)};
 if(id==='./remoteOperationGuards')return siteNoticeGuards;
 if(id==='./return-to-store')return require('./helpers/load-residual-pure.cjs').loadPure('lib/operation/return-to-store.ts');
 throw Error('R266 unexpected dependency: '+id);
},mod,mod.exports);
const h=mod.exports;
const delivery=(id,more={})=>({id,route_id:'route1',order_index:id==='d1'?0:1,customer_id:'c'+id,
 address_string:'Rua '+id,source_system:'dfl_entregas',origin:'loja',completed:false,updated_at:'2026-11-05T11:00:00Z',...more});
const route={id:'route1',status:'aberta',motoboy_id:'m1',motoboy_name:'Entregador',updated_at:'2026-11-05T11:00:00Z'};
const members=[delivery('d1'),delivery('d2')];
const siteItem={id:'burger',name:'Lanche',quantity:2,selected_addons:[{id:'egg',name:'Ovo',price:2}]};
const manifest=(note,item)=>h.departureManifest(route,[{...members[0],source_system:'dfl_site',site_order_commercial:{order_note:note,items:[item]}}]);
const baselineSite=manifest('Separar',siteItem);
for(const changed of [manifest('Outra',siteItem),manifest('Separar',{...siteItem,selected_addons:[...siteItem.selected_addons,...siteItem.selected_addons]}),manifest('Separar',{...siteItem,observation:'Sem sal'})]){
  ok(changed.signature!==baselineSite.signature,'material Site content invalidates preparation even at unchanged revision');
}
const component={id:'a',name:'Lanche',quantity:2};
const richItem={...siteItem,detailsTitle:'Combo',detailsItems:['A'],includedExtras:'Batata',components:[component]};
const richSig=manifest('Separar',richItem).signature;
eq(manifest('Separar',JSON.parse(JSON.stringify(richItem))).signature,richSig,'same composition remains valid');
for(const delta of [{detailsTitle:'Outro'},{detailsItems:['B']},{includedExtras:'Onion'},{components:[{...component,id:'b'}]},{components:[{...component,quantity:3}]}]){
 ok(manifest('Separar',{...richItem,...delta}).signature!==richSig,'same revision material change invalidates preparation');
}
const pendingReview={event_id:'rev-one',occurred_at:'2026-11-05T11:01:00Z',added:1,removed:1};
const reviewMembers=[{...members[0],preparation_review:pendingReview},members[1]];
eq(h.routeDepartureSignature(route,reviewMembers),null,'pending kitchen revision prevents signing dispatch');
eq(h.pendingPreparationReviews(reviewMembers).length,1,'pending kitchen revision visible to dispatch');
const reviewedMembers=[{...members[0],preparation_review:{...pendingReview,acknowledged_at:'2026-11-05T11:02:00Z'}},members[1]];
ok(h.routeDepartureSignature(route,reviewedMembers),'acknowledged revision can be signed');
ok(h.routeDepartureSignature(route,reviewedMembers)!==h.routeDepartureSignature(route,members),'acknowledged revision is bound in manifest');
eq(h.routeDepartureSignature(route,[{...reviewMembers[0],completed:true},members[1]]),h.routeDepartureSignature(route,[members[1]]),'completed order never blocks independent dispatch');
const sig=h.routeDepartureSignature(route,members);
ok(/^r266-v2-2-[a-f0-9]{16}$/.test(sig),'signature format stable and bounded');
eq(h.routeDepartureSignature(route,[members[1],members[0]]),sig,'array order does not affect operational order');
const ready={...route,departure_ready_at:'2026-11-05T11:01:00Z',departure_ready_signature:sig,departure_ready_count:2};
eq(h.isRouteDepartureReady(ready,members),true,'confirmed route is ready');
eq(h.routeDepartureNeedsReview(ready,members),false,'no false review');
for(const [label,data] of [
 ['new delivery',[...members,delivery('d3')]],
 ['changed address',[{...members[0],address_string:'Outro local'},members[1]]],
 ['changed order',[{...members[0],order_index:9},members[1]]],
 ['changed confirmation',[{...members[0],site_order_status:'Em Produção'},members[1]]],
 ['completed one',[{...members[0],completed:true},members[1]]],
 ['changed destination',[{...members[0],customer_id:'novo'},members[1]]],
 ['updated delivery timestamp',[{...members[0],updated_at:'2026-11-05T11:04:00Z'},members[1]]],
 ['urgent changed',[{...members[0],is_urgent:true},members[1]]],
 ['beverage changed',[{...members[0],drinks:'2 Coca'},members[1]]],
 ['payment changed',[{...members[0],payment_method:'pix'},members[1]]],
 ['cash change changed',[{...members[0],change_for:100},members[1]]],
 ['paid changed',[{...members[0],is_paid:true},members[1]]],
 ['code changed',[{...members[0],confirmation_code:'1234'},members[1]]],
 ['pin changed',[{...members[0],maps_link:'https://maps.google.com/?q=-18,-46'},members[1]]],
 ['split changed',[{...members[0],payment_splits:[{method:'pix',amountCents:1000},{method:'dinheiro',amountCents:1000,tenderedCents:2000}]},members[1]]],
]){eq(h.isRouteDepartureReady(ready,data),false,label+' invalidates ready');eq(h.routeDepartureNeedsReview(ready,data),true,label+' forces review')}
eq(h.isRouteDepartureReady({...ready,departure_ready_signature:sig.replace('r266-v2','r266-v1')},members),false,'legacy readiness must be reconfirmed once');
eq(h.isRouteDepartureReady({...ready,motoboy_id:'m2'},members),false,'courier change invalidates');
eq(h.isRouteDepartureReady({...ready,change_money:20},members),false,'initial cash change invalidates');
eq(h.departureTaskKeys({orders:2,hasBeverages:false,hasCash:false,needsCard:false}),['packages','instructions'],'only applicable checklist rows');
eq(h.departureTaskKeys({orders:2,hasBeverages:true,hasCash:true,needsCard:true}),['packages','beverages','card','cash','instructions'],'complete checklist applicability');
eq(h.departureTaskKeys({orders:0,hasBeverages:false,hasCash:false,needsCard:false}),[],'empty route cannot be confirmed');
const departureUi=read('components/routes/RouteDepartureChecklist.tsx');
ok(departureUi.includes('matchingDepartureTasks(taskFingerprints,draft??savedTaskReceipts,taskKeys)')&&departureUi.includes('disabled={busy||!complete||pixHold.length>0}')&&departureUi.includes('onConfirm(signature)'),'local draft is bound to task facts and incomplete actions disabled');
eq(h.isRouteDepartureReady({...ready,departure_ready_count:1},members),false,'count mismatch invalidates');
eq(h.isRouteDepartureReady({...ready,started_at:'2026-11-05T11:03:00Z'},members),false,'dispatch supersedes ready');
eq(h.isRouteDepartureReady({...ready,status:'fechada'},members),false,'closed route not ready');
eq(h.routeDepartureNeedsReview({...ready,started_at:'2026-11-05T11:03:00Z'},members),false,'dispatch does not require recheck');
eq(h.isRouteDepartureReady({...ready,departure_ready_at:null},members),false,'revoked readiness not shown');
eq(h.routeDepartureSignature(route,[delivery('d1',{fulfillment_mode:'pickup'})]),null,'pickup not part of route departure');
eq(h.routeDepartureSignature(route,[delivery('d1',{origin:'loja',site_order_status:'Cancelado'})]),null,'cancelled excluded');
eq(h.routeDepartureSignature(route,[delivery('d1',{operational_dismissed_at:'2026-11-05T11:00:00Z'})]),null,'dismissed excluded');
eq(h.routeDepartureSignature(route,[delivery('d1',{fulfillment_mode:'external_delivery'})]),null,'external platform delivery excluded');
// V18: persisted task receipts survive reload/revision-only changes, never authorize departure.
const taskKeys=['packages','beverages','card','cash','instructions'];
const complex=[delivery('d1',{drinks:'2 Coca',payment_method:'dinheiro',value:30,change_for:50}),delivery('d2',{payment_method:'cartao',value:40})];
const savedTasks=h.departureTaskFingerprints(route,complex);
const restored=JSON.parse(JSON.stringify(savedTasks));
const matches=(rows,r=route)=>h.matchingDepartureTasks(h.departureTaskFingerprints(r,rows),restored,taskKeys);
eq(matches(complex),taskKeys,'all explicit receipts restored after reload');
eq(matches(complex.slice().reverse()),taskKeys,'array reordering harmless');
eq(matches([{...complex[0],address_string:'Rua nova'},complex[1]]),['packages','beverages','card','cash'],'address only invalidates instructions');
eq(matches([{...complex[0],drinks:'3 Coca'},complex[1]]),['packages','card','cash','instructions'],'beverage only invalidates beverage task');
eq(matches([{...complex[0],change_for:60},complex[1]]),['packages','beverages','card','instructions'],'cash tender only invalidates cash task');
eq(matches([complex[0],{...complex[1],value:45}]),['packages','beverages','cash','instructions'],'card amount only invalidates card task');
eq(matches([{...complex[0],manual_order_items:'Pedido adicional'},complex[1]]),['beverages','card','cash','instructions'],'package change only invalidates package task');
eq(matches([{...complex[0],updated_at:'new'},complex[1]]),taskKeys,'metadata-only revision preserves tasks');
eq(matches(complex,{...route,motoboy_id:'m2'}),[],'new courier must reconfirm');
eq(matches([complex[0]]),[],'DV35 membership change invalidates all persisted receipts');
eq(matches([{...complex[0],source_system:'dfl_site'},complex[1]]),[],'DV35 source authority change invalidates all tasks');
eq(matches([{...complex[0],scheduled_for:'2026-11-06T12:00:00Z'},complex[1]]),[],'DV35 scheduling change invalidates all tasks');
eq(h.matchingDepartureTasks(savedTasks,null,taskKeys),[],'no invented legacy receipt');
eq(h.isRouteDepartureReady({...route,departure_task_receipts:restored},complex),false,'task receipts alone never unlock departure');
eq(h.matchingDepartureTasks(savedTasks,{...restored,card:'stale'},taskKeys),['packages','beverages','cash','instructions'],'stale receipt rejected');
// V19: partial receipt replacement follows strict route CAS, independent task facts and no dispatch.
const draftVersion=h.departureDraftVersion(route),partialAt='2026-11-05T11:09:00Z';
const partialPatch=h.partialDeparturePatch(route,complex,draftVersion,{beverages:savedTasks.beverages,cash:savedTasks.cash},partialAt);
const fencedRows=[{...complex[0],site_commercial_revision_fence:{eventId:'pending'}},complex[1]];
eq(h.routeDepartureSignature(route,fencedRows),null,'distributed reservation blocks departure');
assert.throws(()=>h.partialDeparturePatch(route,fencedRows,draftVersion,{beverages:savedTasks.beverages},partialAt),h.RouteDepartureConflict);
const partialSaved={...route,...JSON.parse(JSON.stringify(partialPatch))};
eq(partialSaved.departure_task_receipts,{beverages:savedTasks.beverages,cash:savedTasks.cash},'only checked facts persist');
eq(h.matchingDepartureTasks(savedTasks,partialSaved.departure_task_receipts,taskKeys),['beverages','cash'],'partial progress restores on reopen');
eq(h.isRouteDepartureReady(partialSaved,complex),false,'partial progress never marks readiness');
eq(partialSaved.started_at,undefined,'partial progress never records physical departure');
eq(partialSaved.departure_ready_signature,null,'partial progress has no dispatch signature');
eq(partialSaved.departure_ready_revision,1,'partial progress advances CAS revision');
const unrevised=[{...complex[0],address_string:'Outro endereço'},complex[1]];
eq(h.partialDeparturePatch(route,unrevised,draftVersion,{beverages:savedTasks.beverages},partialAt).departure_task_receipts,{beverages:savedTasks.beverages},'unrelated address fact does not discard beverage progress');
assert.throws(()=>h.partialDeparturePatch(route,[{...complex[0],drinks:'3 Coca'},complex[1]],draftVersion,{beverages:savedTasks.beverages},partialAt),h.RouteDepartureConflict);
assert.throws(()=>h.partialDeparturePatch(partialSaved,complex,draftVersion,{cash:savedTasks.cash},partialAt),h.RouteDepartureConflict,'stale save cannot replace other device receipts');
assert.throws(()=>h.partialDeparturePatch({...route,departure_ready_revision:1},complex,draftVersion,{},partialAt),h.RouteDepartureConflict,'same timestamp but changed readiness revision conflicts');
assert.throws(()=>h.partialDeparturePatch({...route,started_at:partialAt},complex,draftVersion,{},partialAt),h.RouteDepartureConflict);
assert.throws(()=>h.partialDeparturePatch({...route,status:'fechada'},complex,draftVersion,{},partialAt),h.RouteDepartureConflict);
assert.throws(()=>h.partialDeparturePatch(route,[],draftVersion,{},partialAt),h.RouteDepartureConflict);
assert.throws(()=>h.partialDeparturePatch(route,complex,draftVersion,{unknown:'invalid'},partialAt),h.RouteDepartureConflict);
const contextOrders=[{...complex[0],origin:'ifood'},complex[1]],contextFacts=h.departureTaskFingerprints(route,contextOrders);
assert.throws(()=>h.partialDeparturePatch(route,contextOrders,draftVersion,{instructions:contextFacts.instructions},partialAt),h.RouteDepartureConflict,'external contextual instructions cannot become persisted confirmations');
eq(h.partialDeparturePatch(route,contextOrders,draftVersion,{cash:contextFacts.cash},partialAt).departure_task_receipts,{cash:contextFacts.cash},'external instructions do not block independent partial receipts');
const pendingRows=[{...complex[0],preparation_review:pendingReview},complex[1]];
const pendingPatch=h.partialDeparturePatch(route,pendingRows,draftVersion,{cash:savedTasks.cash},partialAt);
eq(h.isRouteDepartureReady({...route,...pendingPatch},pendingRows),false,'pending kitchen review retains full departure gate');
const previouslyReady={...partialSaved,departure_ready_at:partialAt,departure_ready_signature:h.routeDepartureSignature(route,complex),departure_ready_count:complex.length};
const cleared=h.partialDeparturePatch(previouslyReady,complex,h.departureDraftVersion(previouslyReady),{},'2026-11-05T11:10:00Z');
eq(cleared.departure_task_receipts,{},'explicit unchecking all persists empty receipt set');
eq(cleared.departure_ready_revoked_at,'2026-11-05T11:10:00Z','partial replacement revokes prior readiness');
eq(cleared.departure_ready_last_confirmed_at,partialAt,'last full confirmation audit is preserved');
eq(cleared.departure_ready_count,0,'partial replacement clears full readiness counter');
const store=read('store/useAppStore.ts');
const ui=read('app/rotas/details/page.tsx');
const home=read('components/home/RouteAccordion.tsx');
const listing=read('app/rotas/page.tsx');
const contract=read('lib/tracking/gate1/core.ts');
const pre=read('scripts/pre-apk.cjs');
const types=read('types/index.ts');
for(const field of ['departure_ready_at','departure_ready_signature','departure_ready_revision','departure_ready_revoked_at'])ok(types.includes(field),'route model field '+field);
ok(store.includes("setRouteDepartureReady: async (routeId, ready, expectedSignature) =>"),'single store action with signature from checked draft');
ok(store.includes("await queueEntityWrite('routes', routeId, async () =>")&&store.includes('getDocsFromServer(query(collection(db,\'deliveries\'),where(\'route_id\',\'==\',routeId)))')&&store.includes('reconcileDepartureSignature(remote,items,remoteItems,signature,isDeliveryRevisionOnlyAdvance,reason=>'),'server scoped reads and transactional write serialized');
ok(store.includes("if ((remote.updated_at || null) !== expectedUpdate)"),'stale route guard');
ok(store.includes("!isRouteDepartureReady(current, routeDeliveries)"),'dispatch guard after ready becomes stale');
ok(store.includes("const actorUid=get().user?.uid;")&&store.includes("if (!actorUid) throw new Error('Faça login antes de confirmar a rota.');")&&store.includes('syncOwnerStillCurrent(actorUid,get().user?.uid)'),'requires authenticated operator and retains account guard');
ok(!store.includes('notifyRouteReady'),'no new message trigger');
ok(store.includes('saveRouteDepartureTaskDraft: async(routeId,expected,receipts)')&&store.includes('partialDeparturePatch(remote,remoteItems,expected,receipts,nextEntityRevision(remote.updated_at??null))'),'partial save reads current route and deliveries in transaction');
ok(departureUi.includes('currentDraftVersion=departureDraftVersion(route)')&&departureUi.includes('onSavePartial(currentDraftVersion,partialReceipts)')&&departureUi.includes('Salvar conferência parcial'),'explicit save uses current route CAS plus revalidated task receipts');
ok(ui.includes('await saveRouteDepartureTaskDraft(route.id,expected,receipts)')&&home.includes('await saveRouteDepartureTaskDraft(route.id,expected,receipts)'),'both operational entry points persist partial receipts');

ok(ui.includes('Conferir e iniciar rota')&&!ui.includes('Marcar rota pronta para sair'),'details has one departure entry point');
ok(ui.includes('Conferência precisa ser refeita')&&ui.includes('onPrepare={signature=>changeDepartureReady(true,signature)}'),'material recheck and optional preparation preserved');
ok(ui.includes('Voltar para montagem'),'details undo');
ok(home.includes("departureReady ? 'Conferir e iniciar rota' : 'Conferir saída'")&&home.includes('handleDepartureReady(false)')&&home.includes('onPrepare={signature=>handleDepartureReady(true,signature)}'),'home action: one checklist, explicit readiness revocation, secondary prepare preserved');
eq(home.split('data-dfl-route-departure="true"').length-1,1,'one primary departure action per route');
ok(departureUi.includes('Salvar conferência para sair depois')&&departureUi.includes('submit(true)')&&departureUi.includes('submit(false)'),'same checklist preserves independent prepare and dispatch');
ok(!home.includes('Preparar saída sem iniciar'),'duplicate checklist opener removed from card');
ok(home.includes('Conferência precisa ser refeita'),'home stale state');
ok(listing.includes("'pronta-saida'"),'distinct filter for ready-to-depart');
ok(listing.includes('Para finalizar'),'existing finish-ready status still distinct');
ok(pre.includes('scripts/test-r265-link-handoff.cjs'),'R265 tests preserved');
eq(pre.split('scripts/test-r266-route-departure.cjs').length-1,1,'R266 test registered exactly once');
ok(!contract.includes('route_ready_for_departure'),'no public tracking event before joint certification');
console.log(`R266: ${n} hermetic checks PASS; no network/Firestore/WhatsApp.`);

const bumped=h.routeMembershipPatch(route,'2026-11-05T11:05:00Z');eq(bumped.updated_at,'2026-11-05T11:05:00Z','membership advances route revision even if never prepared');eq(bumped.departure_ready_at,null,'membership revokes readiness');
assert.throws(()=>h.assertAssociationStartState(route,{...route,started_at:'2026-11-05T11:01:00Z'}),/situação da rota mudou/);h.assertAssociationStartState({...route,started_at:'2026-11-05T11:01:00Z'},{...route,started_at:'2026-11-05T11:01:00Z'});eq(h.routeMembershipPatch({...route,started_at:'2026-11-05T11:01:00Z'},'new'),{updated_at:'new'},'started route keeps historical departure evidence');

// IV-R3: contextual recovery, no automatic retry and no claim of another device.
(async()=>{
 let reads=0;const base={refresh:async()=>{reads++},stillCurrent:()=>true,syncing:()=>false,syncFailed:()=>false};
 const conflict=new h.RouteDepartureConflict();
 await assert.rejects(h.recoverRouteDepartureConflict({...base,error:conflict}),/atualizada.*nesta tela/);
 assert.equal(reads,1);
 const original=new Error('permission-denied');
 await assert.rejects(h.recoverRouteDepartureConflict({...base,error:original}),e=>e===original);
 assert.equal(reads,1,'other errors must not trigger a sync');
 await assert.rejects(h.recoverRouteDepartureConflict({...base,error:conflict,syncing:()=>true}),/andamento/);
 assert.equal(reads,1,'no duplicate refresh');
 await assert.rejects(h.recoverRouteDepartureConflict({...base,error:conflict,syncFailed:()=>true}),/não foi confirmada/);
 assert.equal(reads,2);
 await assert.rejects(h.recoverRouteDepartureConflict({...base,error:conflict,stillCurrent:()=>false}),/conta mudou/);
 assert.equal(reads,2);
 let current=true;
 await assert.rejects(h.recoverRouteDepartureConflict({...base,error:conflict,stillCurrent:()=>current,refresh:async()=>{current=false}}),/conta mudou/);
 await assert.rejects(h.recoverRouteDepartureConflict({...base,error:conflict,refresh:async()=>{throw Error('offline')}}),/Não foi possível atualizar/);
 ok(store.includes('recoverRouteDepartureConflict({error,refresh:()=>get().initData()'),'both store actions use existing synchronization');
 eq(store.split('recoverRouteDepartureConflict({error,refresh:()=>get().initData()').length-1,3,'partial save, prepare and dispatch share conflict recovery');
 ok(departureUi.includes("route.status==='aberta'&&!route.started_at&&!route.departure_time"),'already departed route cannot submit a stale checklist');
 console.log('IV-R3: contextual route recovery PASS');
})().catch(e=>{console.error(e);process.exitCode=1});

// VI: preserve signature and membership protection.
const guards={exports:{}};
new Function('require','module','exports',ts.transpileModule(read('lib/operation/remoteOperationGuards.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(id=>{
 if(id==='@/lib/integration/site-order')return {isCancelledSiteDelivery:d=>d.site_order_status==='Cancelado'};
 if(id==='./returned-handover'){const m={exports:{}};new Function('module','exports',ts.transpileModule(read('lib/operation/returned-handover.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports);return m.exports;}
 throw Error('unexpected import '+id);
},guards,guards.exports);
const revisionOnly=guards.exports.isRevisionOnlyAdvance;
const revised={...route,updated_at:'2026-11-05T11:06:00Z'};
eq(revisionOnly(route,revised),true,'revision-only advance');
eq(revisionOnly(route,{...revised,motoboy_id:'m2'}),false,'courier changed');
eq(revisionOnly(route,{...revised,started_at:'2026-11-05T11:05:00Z'}),false,'already departed');
eq(revisionOnly(route,{...revised,...h.routeMembershipPatch(route,revised.updated_at)}),false,'membership changed');
eq(h.routeDepartureSignature(revised,members),sig,'route revision alone does not invalidate checklist');
ok(store.includes("if(!departureRouteRevisionOnly(current,remote,isRevisionOnlyAdvance))throw new RouteDepartureConflict('route_revision')"),'strict dispatch exception');

ok(!departureUi.includes("label:'Bebidas · unidades'")&&!departureUi.includes("label:'Trocos'")&&departureUi.includes("key==='beverages'&&<div hidden={!expanded}")&&departureUi.includes("key==='cash'&&<div hidden={!expanded}")&&departureUi.includes('{drinks.length > 0 && (')&&departureUi.includes('(cashFlow.cashOrders.length > 0 || routeCash > 0) && ('),'one checklist, no duplicate beverage/cash summary, facts attached only to relevant tasks');
ok(departureUi.includes("beverages:beverageReview.unknown.length>0,cash:routeCashShortage>0")&&departureUi.includes("openTasks[key]??Boolean(needsAttention[key])")&&departureUi.includes('Atenção antes da saída'),'critical facts remain visible');

ok(departureUi.includes("submitMode==='prepare'")&&departureUi.includes('sem registrar saída'),'preparation feedback distinct from departure');

const memberRevision=guards.exports.isDeliveryRevisionOnlyAdvance;
const freshMembers=[{...members[0],updated_at:'2026-11-05T11:02:00Z'},members[1]];
const freshSignature=h.routeDepartureSignature(route,freshMembers);
eq(h.reconcileDepartureSignature(route,members,freshMembers,sig,memberRevision),freshSignature,'same manifest can reconcile revision-only member update at commit');
eq(h.reconcileDepartureSignature(route,[{...members[0],is_expanded:true},members[1]],freshMembers,sig,memberRevision),freshSignature,'client expansion does not block');
for(const bad of [[{...freshMembers[0],payment_method:'pix'},freshMembers[1]],[{...freshMembers[0],address_string:'other'},freshMembers[1]],[{...freshMembers[0],site_order_status:'Cancelado'},freshMembers[1]],[{...freshMembers[0],id:'other'},freshMembers[1]],[...freshMembers,delivery('d3')]])eq(h.reconcileDepartureSignature(route,members,bad,sig,memberRevision),null,'material or membership change remains blocked');
eq(h.reconcileDepartureSignature({...route,motoboy_id:'m2'},members,freshMembers,sig,memberRevision),null,'courier change remains blocked');
eq(h.isRouteDepartureReady(ready,freshMembers),false,'old persisted checklist still needs review');

const ack=h.membershipReceipt();
const verifiedPatch=ack.stage(route,revised.updated_at);
eq(verifiedPatch,h.routeMembershipPatch(route,revised.updated_at),'exact persisted membership patch');
const [projected]=ack.apply([route]);
eq(projected,{...route,...verifiedPatch},'first checklist observes acknowledged revision without refresh');
eq(ack.apply([projected])[0],projected,'duplicate ACK harmless');
eq(ack.apply([revised])[0],revised,'stale ACK never overwrites newer revision');
const reassigned={...route,motoboy_id:'other'};
eq(ack.apply([reassigned])[0],reassigned,'material conflict retained');
ack.reset();
eq(ack.apply([route])[0],route,'aborted transaction attempt discarded');

const contextModule={exports:{}};
new Function('require','module','exports',ts.transpileModule(read('lib/operation/intelligent-route-choice.ts'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(id=>{
 assert.equal(id,'@/lib/operational-time');
 return {routeStartedAt:r=>r.started_at||r.departure_time};
},contextModule,contextModule.exports);
const {routeContext,recommendRouteForNewDelivery}=contextModule.exports;
const contextIds=(rows,last)=>routeContext(rows,r=>Boolean(r.departure_ready_at),last).map(r=>r.id);
const mounted={...ready,id:'ready'},outgoing={...route,id:'street',started_at:route.updated_at},finished={...route,id:'done',status:'fechada'};
eq(contextIds([finished,outgoing]),['street'],'one active street route');
eq(contextIds([mounted,outgoing,route,finished],'street'),[route.id,'ready','street'],'material priority overrides memory');
eq(contextIds([mounted,outgoing],'street'),['ready','street'],'ready before street');
eq(contextIds([finished]),[],'completed initially folded');
const peer={...route,id:'peer'};
eq(contextIds([route,peer],'peer'),['peer',route.id],'same priority respects operator');
eq(contextIds([peer,revised],'peer'),['peer',route.id],'technical update stable');
eq(recommendRouteForNewDelivery([outgoing,route],'street').routeId,route.id,'only eligible');
eq(recommendRouteForNewDelivery([outgoing,finished]).routeId,'','never assign silently');
eq(recommendRouteForNewDelivery([route,peer],'peer').routeId,'peer','manual assignment preference');
