const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
function load(file,mocks={}) {
 const s=fs.readFileSync(file,'utf8');
 const compiled=ts.transpileModule(s,{fileName:file,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 assert.equal(compiled.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,file);
 const m={exports:{}};new Function('require','module','exports',compiled.outputText)(id=>{if(require('./helpers/region.cjs')[id])return require('./helpers/region.cjs')[id];if(!Object.hasOwn(mocks,id))throw Error(id);return mocks[id]},m,m.exports);return m.exports;
}
const events=[];const haptics=[];const sonner={dismiss:()=>{}};
for(const kind of ['success','error','warning','info','message','loading'])sonner[kind]=(message,opts)=>events.push({kind,message,opts});
const feedback=load('lib/operational-toast.ts',{'@capacitor/core':{Capacitor:{isNativePlatform:()=>true}},'@capacitor/haptics':{Haptics:{notification:async x=>haptics.push(x)},NotificationType:{Success:'success',Error:'error',Warning:'warning'}},sonner:{toast:sonner}});
feedback.toast.loading('saving',{id:'a',duration:Infinity});feedback.toast.success('saved',{id:'a'});assert.equal(events.at(-1).opts.duration,2200);
feedback.toast.error('failure',{duration:Infinity});assert.equal(events.at(-1).opts.duration,5000);
feedback.confirmRouteStopFeedback('r','p1','pin');feedback.confirmRouteStopFeedback('r','p2','pin');assert.equal(events.at(-1).message,'2 paradas fixadas.');assert.equal(events.at(-1).opts.id,'dfl-stop-feedback:r');assert.equal(events.at(-1).opts.duration,1800);
feedback.confirmRouteStopFeedback('r','p2','pin');assert.equal(events.at(-1).message,'2 paradas fixadas.');
feedback.confirmRouteStopFeedback('r','p1','unpin');assert.equal(events.at(-1).message,'Parada desfixada.');
const sorter=load('lib/motoboy-route-order.ts');
const stop=(id,index,time)=>({deliveries:[{id,route_id:'r1',order_index:index,completed_at:time}]});
const late=stop('p1',0,'2026-12-04T23:20:00Z'),early=stop('p2',2,'2026-12-04T23:10:00Z');
const routes=[{routeId:'r1',label:'Rota 1'}];
assert.deepEqual(sorter.settlementOperationalStopsByRoute(routes,[early,late])[0].stops,[late,early]);
assert.deepEqual(sorter.settlementStopsByRoute(routes,[early,late])[0].stops,[early,late]);
const collect={stock_supply_id:'c1',direction:'addition',amount:12};assert.deepEqual(sorter.settlementCollectionRows([collect,{direction:'addition',amount:15}]),[collect]);
const path=load('lib/share-card-brand.ts');const moves=[];path.roundedCanvasPath({moveTo:()=>moves.push('move'),arcTo:()=>moves.push('arc'),closePath:()=>moves.push('close')},0,0,100,100,8);assert.deepEqual(moves,['move','arc','arc','arc','arc','close']);
for(const file of ['app/rotas/nova/page.tsx','app/rotas/editar/page.tsx','app/motoboys/acerto/page.tsx','components/home/DeliveryCard.tsx','app/layout.tsx','lib/whatsapp.ts']){
 const tree=ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true,file.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
 assert.equal(tree.parseDiagnostics.length,0,file);
}
console.log('Experience GOLD checkpoint: toast terminal durations, route aggregation, operational stop order, collection authority, canvas fallback and TSX syntax OK');

const content=load('lib/stock-presentation-content.ts');
assert.equal(content.contentToBase(500,'pct','un',100),5);
assert.equal(content.baseToContent(5,'pct','un',100),500);
assert.equal(content.contentToBase(100,'pct','un',100),1);
assert.equal(content.contentToBase(500,'un','un'),500);
assert.ok(Number.isNaN(content.contentToBase(500,'pct','un')));
assert.equal(content.contentToBase(500,'kg','g'),.5);
const maps=load('lib/maps.ts');const stops=Array.from({length:9},(_,i)=>'-18.'+(100+i)+',-46.123');const legs=maps.buildGoogleMapsRouteLegs('Loja, 10',stops);assert.equal(legs.length,3);const parsed=legs.map(x=>new URL(x).searchParams);assert.deepEqual(parsed.flatMap(x=>[...(x.get('waypoints')||'').split('|').filter(Boolean),x.get('destination')]),stops);assert.equal(parsed[1].get('origin'),parsed[0].get('destination'));

const photos=load('lib/operation/owner-profile.ts');const acct={uid:'a',photoURL:'https://example.test/auth.jpg',providerData:[{providerId:'google.com',photoURL:'https://example.test/google.jpg'}]};const profile={uid:'a',linkedMemberId:'m',photoData:'data:image/jpeg;base64,YWJj',revision:1};assert.deepEqual(photos.ownerPhotoCandidates(acct,profile),[profile.photoData,'https://example.test/google.jpg','https://example.test/auth.jpg']);assert.deepEqual(photos.memberPhotoCandidates({id:'other'},acct,profile),[]);assert.deepEqual(photos.memberPhotoCandidates({id:'m'},acct,profile),photos.ownerPhotoCandidates(acct,profile));

for(const file of ['components/customers/CustomerForm.tsx','components/motoboys/MotoboyForm.tsx','components/stock/StockProductForm.tsx']){const src=fs.readFileSync(file,'utf8');assert.ok(src.includes('useEntityFormSession')&&src.includes('data-dfl-unsaved-form')&&src.includes('session.tryBegin()'),file+' draft and submit contract');}

const rev=load('lib/store/guardedEntityUpdate.ts',{'firebase/firestore':{}});assert.doesNotThrow(()=>rev.assertEntityRevision({},null));assert.throws(()=>rev.assertEntityRevision({updated_at:'v2'},'v1'),/alterado/);assert.throws(()=>rev.assertEntityRevision({updated_at:'v2'},null),/alterado/);assert.equal(rev.nextEntityRevision('2026-01-01T00:00:00.000Z',Date.parse('2026-01-01T00:00:00.000Z')),'2026-01-01T00:00:00.001Z');

const equivalence=content.looseEquivalencePreview('pct',100,{current:3,minimum:1,ideal:5,cost:25});assert.deepEqual(equivalence,{factor:100,currentUnits:300,minimumUnits:100,idealUnits:500,unitCost:.25,valuation:75});assert.equal(content.looseEquivalencePreview('kg',100,{current:3,minimum:1,ideal:5,cost:25}),null);assert.equal(content.looseEquivalencePreview('pct',100,{current:-3,minimum:1,ideal:5,cost:25}),null);
const shopping=fs.readFileSync('app/estoque/compras/page.tsx','utf8');assert.ok(shopping.indexOf('id="dfl-purchase-review"')<shopping.indexOf('id="dfl-purchase-market"'));assert.ok(shopping.indexOf('id="dfl-purchase-market"')<shopping.indexOf('id="dfl-purchase-final"'));assert.ok(shopping.includes('claimSubmission')&&shopping.includes('releaseSubmission'));

const batch=feedback.batchCompletionFeedback(3,2);
assert.equal(batch.kind,'error');assert.equal(batch.confirmed,2);assert.equal(batch.unconfirmed,1);
assert.equal(feedback.batchCompletionFeedback(3,3).kind,'success');
assert.throws(()=>feedback.batchCompletionFeedback(2,3));
assert(!feedback.operationalErrorExplanation({code:'unavailable',message:'SECRET'}).includes('SECRET'));
assert(!feedback.operationalErrorExplanation(new Error('SECRET')).includes('SECRET'));
feedback.feedbackWithDetails('error','Sem confirmação',{owner:'fixture',title:'Sem confirmação',summary:'Confira o registro.',rows:[{label:'Pedido 1',detail:'Não confirmado.'}]},{id:'batch'});
assert.equal(events.at(-1).opts.id,'batch');assert.equal(events.at(-1).opts.action.label,'Detalhes');assert.equal(events.at(-1).opts.description,undefined);assert.equal(events.at(-1).opts.duration,6500);
feedback.toast.warning('Attention',{duration:Infinity});assert.equal(events.at(-1).opts.duration,4200);
feedback.toast.info('Information',{duration:Infinity});assert.equal(events.at(-1).opts.duration,2800);

feedback.setFeedbackOwner('fixture');
const longTitle='Confirmação operacional extensa sem perda de informação no envelope fixo';
const longDescription='Descrição integral para revisar depois que o toast desaparecer. '.repeat(5);
feedback.toast.warning(longTitle,{description:longDescription});
assert.equal(events.at(-1).opts.action.label,'Detalhes');
assert.equal(events.at(-1).opts.duration,6500);
assert.equal(feedback.readFeedbackDetails('fixture')[0].summary,longDescription);
assert.equal(feedback.readFeedbackDetails('other').length,0);
feedback.setFeedbackOwner('other');assert.equal(feedback.readFeedbackDetails('fixture').length,0);
feedback.setFeedbackOwner(null);
const editRev=load('lib/operation/edit-draft-revision.ts');
const draft=editRev.captureEditDraft('a',{id:'delivery-a',updated_at:'r1'});
assert(editRev.editDraftStillCurrent(draft,'a',{id:'delivery-a',updated_at:'r1'}));
assert(!editRev.editDraftStillCurrent(draft,'b',{id:'delivery-a',updated_at:'r1'}));
assert(!editRev.editDraftStillCurrent(draft,'a',{id:'delivery-a',updated_at:'r2'}));
assert(!editRev.editDraftStillCurrent(draft,'a',{id:'delivery-b',updated_at:'r1'}));
const legacyDraft=editRev.captureEditDraft('a',{id:'legacy'});
assert(editRev.editDraftStillCurrent(legacyDraft,'a',{id:'legacy'}));
assert(!editRev.editDraftStillCurrent(legacyDraft,'a',{id:'legacy',updated_at:'r1'}));
const editSrc=fs.readFileSync('app/entregas/editar/page.tsx','utf8'),editStore=fs.readFileSync('store/useAppStore.ts','utf8');
assert(editSrc.includes('mutationFlight.current=true')&&editSrc.includes('assertDraftCurrent()')&&editSrc.includes('selectedData,linkedContactPatch,baseline!.revision'));
assert(editStore.includes('assertEntityRevision(deliveryToUpdate,expectedUpdatedAt)')&&editStore.includes('if(local.id===deliveryId)assertEntityRevision(remote,revisionAfterSiteNotices(local,remote,expectedUpdatedAt))'));

const oldSite={id:'site-a',source_system:'dfl_site',updated_at:'r1',site_contact_revision:'',phone:'34900000000',value:35,observation:'preserve'};
const newSite={...oldSite,updated_at:'r2',phone:'+5534999990000',site_contact_revision:'contact-r85-'+'a'.repeat(64),site_contact_consent:true,site_contact_corrected_at:'2026-12-09T15:00:00Z'};
assert(editRev.canRebaseSiteContact(oldSite,newSite,true,true));
assert(!editRev.canRebaseSiteContact(oldSite,{...newSite,value:36},true,true));
assert(!editRev.canRebaseSiteContact(oldSite,{...newSite,observation:'new'},true,true));
assert(!editRev.canRebaseSiteContact(oldSite,newSite,false,true));
assert(!editRev.canRebaseSiteContact(oldSite,newSite,true,false));
assert(!editRev.canRebaseSiteContact(oldSite,{...newSite,site_contact_revision:''},true,true));

const syncView=load('lib/operation/sync-presentation.ts');
const syncNow=Date.parse('2026-12-09T17:00:00Z'),baseView={online:true,syncing:false,failed:false,now:syncNow};
assert.equal(syncView.syncPresentation(baseView).state,'unknown');
assert.equal(syncView.syncPresentation({...baseView,lastSuccess:new Date(syncNow+1000).toISOString()}).state,'unknown');
assert.equal(syncView.syncPresentation({...baseView,lastSuccess:new Date(syncNow-59000).toISOString()}).label,'Atualizado agora');
assert.equal(syncView.syncPresentation({...baseView,lastSuccess:new Date(syncNow-120000).toISOString()}).state,'recent');
assert.equal(syncView.syncPresentation({...baseView,lastSuccess:new Date(syncNow-86400000).toISOString()}).state,'previous');
assert(syncView.syncPresentation({...baseView,lastSuccess:new Date(syncNow-86400000).toISOString()}).label.includes('08/12/2026'));
assert.equal(syncView.syncPresentation({...baseView,online:false,syncing:true}).state,'offline');
assert.equal(syncView.syncPresentation({...baseView,failed:true}).state,'failed');
const terminalClient=fs.readFileSync('lib/integration/client/terminalSync.ts','utf8'),terminalQueue=fs.readFileSync('components/operation/TerminalSyncQueue.tsx','utf8');
assert(terminalClient.includes("if(!applied)throw")&&terminalClient.includes('auth.currentUser!==user'));
assert(terminalQueue.indexOf('await refreshTerminalProjection')<terminalQueue.indexOf('toast.success(result.message'));
assert(!terminalQueue.includes('error instanceof Error?error.message'));
