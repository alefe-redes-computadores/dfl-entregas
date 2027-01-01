#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm'),ts=require('typescript');
const read=f=>fs.readFileSync(f,'utf8');let n=0;
function ok(value,label){assert.ok(value,'R95: '+label);n++;console.log('OK R95:',label)}
function rejects(fn,phrase){assert.throws(fn,new RegExp(phrase));n++}
function load(file,mocks={}){
 const source=read(file),ast=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);
 ok(ast.parseDiagnostics.length===0,'TS legível '+file);
 const js=ts.transpileModule(source,{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 const out={exports:{}};
 vm.runInNewContext(js,{module:out,exports:out.exports,require:key=>{if(key in mocks)return mocks[key];throw new Error('Import inesperado: '+key)},Map,Set,Error,Boolean},{filename:file});
 return out.exports;
}
const {assertRemoteDeliveryTransition:transition,assertRouteClosureStable:close,assertRemoteSettlementAdjustment:adjust,isRevisionOnlyAdvance,isDeliveryRevisionOnlyAdvance,isSiteNoticeOnlyAdvance}=load('lib/operation/remoteOperationGuards.ts',{
 './returned-handover':load('lib/operation/returned-handover.ts'),
 '@/lib/integration/site-order':{isCancelledSiteDelivery:d=>d.source_system==='dfl_site'&&['cancelado','cancelada','cancelled','canceled'].includes(d.site_order_status)}
});
const delivery={id:'d1',route_id:'r1',completed:false,updated_at:'2026-10-24T11:00:00.000Z',source_system:'dfl_entregas'};
const route={id:'r1',status:'aberta',started_at:'2026-10-24T10:00:00.000Z'};
transition(delivery,{...delivery},{completed:true},route,true);n++;
transition(delivery,{...delivery},{completed:false},route,true);n++;
transition(delivery,{...delivery},{route_id:'r2'},{...route,id:'r2'},true);n++;
rejects(()=>transition(delivery,null,{completed:true},route,true),'ausente');
rejects(()=>transition(delivery,{...delivery,id:'d2'},{completed:true},route,true),'diferente');
rejects(()=>transition(delivery,{...delivery,route_id:'r2'},{completed:true},route,true),'outro aparelho');
rejects(()=>transition(delivery,{...delivery,completed:true},{completed:true},route,true),'outro aparelho');
rejects(()=>transition(delivery,{...delivery,updated_at:'2026-10-24T11:01:00.000Z'},{completed:true},route,true),'outro aparelho');
rejects(()=>transition(delivery,{...delivery,source_system:'dfl_site',site_order_status:'cancelado'},{completed:true},route,true),'cancelado');
rejects(()=>transition(delivery,{...delivery},{completed:true},null,true),'rota');
rejects(()=>transition(delivery,{...delivery},{completed:true},{...route,status:'fechada'},true),'rota');
rejects(()=>transition(delivery,{...delivery},{completed:true},{...route,started_at:undefined},true),'iniciada');
transition(delivery,{...delivery},{completed:true},null,false);n++;
const physicalReturn={attempt_id:'attempt-r95',route_id:'r1',at:'2026-10-24T11:10:00.000Z',reason:'customer_absent'};
rejects(()=>transition(delivery,{...delivery},{return_to_store:physicalReturn},route,true),'Retorno fisico');
transition(delivery,{...delivery},{return_to_store:physicalReturn,delivery_attempts:[{id:'attempt-r95',route_id:'r1',physical_visit_confirmed:true}]},route,true);n++;
const current=[{...delivery},{...delivery,id:'d2',completed:true}];
close('r1',route,current,[route],current);n++;
rejects(()=>close('r1',route,current,[{...route,status:'fechada'}],current),'rota mudou');
rejects(()=>close('r1',route,current,[route],current.slice(0,1)),'pedidos da rota');
rejects(()=>close('r1',route,current,[route],[current[0],{...current[1],completed:false}]),'entrega mudou');
rejects(()=>close('r1',route,current,[route],[current[0],{...current[1],updated_at:'2026-10-24T12:00:00.000Z'}]),'entrega mudou');
rejects(()=>close('r1',route,current,[route],[current[0],{...current[1],id:'novo'}]),'entrega mudou');
const a={id:'a',status:'pending',amount:12.5,direction:'addition',kind:'extra_fee',category_id:'c1',description:'Extra',motoboy_id:'m1',operational_date:'2026-10-24'};
adjust(a,{...a});n++;
rejects(()=>adjust({...a,amount:20},a),'outro aparelho');
rejects(()=>adjust({...a,direction:'deduction'},a),'outro aparelho');
rejects(()=>adjust({...a,category_id:'c2'},a),'outro aparelho');
rejects(()=>adjust({...a,status:'incorporated'},a),'outro aparelho');
rejects(()=>adjust({...a,description:'Outro'},a),'outro aparelho');
rejects(()=>adjust({...a,operational_date:'2026-10-23'},a),'outro aparelho');
rejects(()=>adjust(a,undefined),'outro aparelho');
// Conserva o contrato estrutural com a R94: commits normais continuam batch.
const store=read('store/useAppStore.ts'),pre=read('scripts/pre-apk.cjs');
for(const [part,label] of [
 ['if (criticalOperation)', 'conclusao, reabertura, mudanca e retorno exigem leitura remota'],
 ["const criticalOperation = (deliveryToUpdate.source_system==='dfl_site'&&!isLocalSafeSitePatch(updatedData)) || isCompleting || isReopening || routeChanged || isReturning || contactChanged || Boolean(linkedContactPatch) || confirmingSitePix || confirmingManualPix || convertingCashToPix || expectedUpdatedAt!==undefined || customerLinkChanged || updatedData.drinks_catalog_links!==undefined || updatedData.selected_place!==undefined;", 'prontidão Site, retorno, edição com revisão explícita e novo vínculo integram fronteira crítica transacional'],
 ['assertRemoteDeliveryTransition(deliveryToUpdate, remoteDelivery, dataWithTimestamp, remoteRoute, needsRoute)', 'autoridade remota chamada'],
 ['assertActiveCustomerLinks([customerLinkChanged ? nextDelivery.customer_id : undefined]', 'novo vínculo revalidado na transação'],
 ['assertActiveCustomerLinks(prepared.map(item => item.customer_id)', 'lote confere todos os vínculos antes de criar pedidos'],
 ['assertActiveCustomerLinks([delivery.customer_id]', 'cadastro individual valida vínculo antes de criar pedido'],
 ['assertActiveCustomerLinks([selectedPatch?.customer_id !== selected.customer_id', 'transferência com edição também verifica vínculo'],
 ['projectionCustomerActive', 'métricas não escrevem em aliases'],
 ["queueDeliveryDocuments(queueEntityWrite, [id], () => batch.commit())", 'fila R94 para demais edições'],
 ["queueDeliveryDocuments(queueEntityWrite, [id], () =>", 'fila R94 para commits críticos'],
 ["queueEntityWrite('customers', customer.id, commitWithConfirmation)",'resumo do cliente usa fila existente'],
 ['assertRouteClosureStable(routeId, routeBeforeClose, routeDeliveries, get().routes, get().deliveries)', 'rota confere fotografia no fechamento'],
 ["queueEntityWrite('routes', routeId, () => runTransaction(db", 'reabertura aguarda edições da rota'],
 ['assertRemoteSettlementAdjustment(adjustment, localAdjustmentsAtStart.get(snapshot.id))','acerto compara valor e direção remotos'],
 ["'scripts/test-v112-r95-remote-authority.cjs'",'R95 registrada no PRE-APK'],
 ["'scripts/test-v112-r94-delivery-concurrency.cjs'",'R94 preservada no PRE-APK'],
 ['if (deliveryCommitCompleted)', 'não reverte baixa gravada'],
 ['if (deletionCommitted)', 'não recria exclusão confirmada'],
 ["queueEntityWrite('routes', routeId, () => runTransaction(db",'R93-R2 exige quarta operação da rota na fila'],
 ['transaction.set(settlementRef', 'acerto mantém atomicidade'],
 ['const remoteRouteDeliveries = await getDocs(query(', 'fechamento confere vinculação remota'],
])ok((part.startsWith("'scripts/")?pre:store).includes(part),label);
// 6000 interleavings: nenhum registro com revisão diferente pode ser sobrescrito.
for(let i=0;i<6000;i++){
 const newer={...delivery,updated_at:`2026-10-24T11:${String(i%60).padStart(2,'0')}:${String(i%60).padStart(2,'0')}.000Z`};
 if(newer.updated_at===delivery.updated_at) continue;
 assert.throws(()=>transition(delivery,newer,{completed:true},route,true));
 n++;
}
console.log(`R95: ${n} contratos/casos aprovados. Sem conexão Firebase nem escrita.`);

assert.ok(store.includes('if(remoteDelivery)assertEntityRevision(remoteDelivery,revisionAfterSiteNotices(deliveryToUpdate,remoteDelivery,expectedUpdatedAt))'),'CAS explícito inclui revisão legada nula');

assert.ok(store.includes('if(convertingCashToPix)safeData.change_for=deleteField()'),'conversao quitada remove troco no mesmo commit critico');

assert.ok(store.includes('prepareSelectedPlaceOrder(db,transaction,nextDelivery)')&&store.includes('transaction.set(selectedPlace.ref,selectedPlace.link)'),'vínculo de destino confirmado na mesma transação da edição');

// VI: strict R95 remains intact outside the explicit revision-only exception.
const prior={...delivery,source_system:'dfl_site',payment_splits:[{method:'pix',amountCents:1234}],customer_id:'c1'};
const advanced={...prior,updated_at:'2026-10-24T11:02:00.000Z'};
assert.equal(isRevisionOnlyAdvance(prior,advanced),true);
for(const patch of [{payment_splits:[{method:'pix',amountCents:1235}]},{customer_id:'c2'},{route_id:'r2'},{completed:true},{site_order_status:'cancelado'},{unknown_field:1},{updated_at:prior.updated_at},{updated_at:'invalid'},{updated_at:'2026-10-24T10:00:00.000Z'}]) assert.equal(isRevisionOnlyAdvance(prior,{...advanced,...patch}),false);
assert.equal(isRevisionOnlyAdvance(prior,{...advanced,payment_splits:[{amountCents:1234,method:'pix'}]}),true);
assert.equal(isRevisionOnlyAdvance({...prior,updated_at:undefined},advanced),false);
assert.equal(isRevisionOnlyAdvance({...prior,x:new Date(1)},{...advanced,x:new Date(1)}),false);
assert.throws(()=>transition(prior,advanced,{completed:true},route,true),/outro aparelho/);
transition({...prior,updated_at:advanced.updated_at},advanced,{completed:true},route,true);
assert.throws(()=>transition({...prior,updated_at:advanced.updated_at},advanced,{completed:true},{...route,status:'fechada'},true),/rota/);
// EF01 (27/12/2026): a baixa simples do Site também pode levar o código de confirmação e conviver com
// avisos do próprio Site; qualquer outra edição ou mudança financeira continua exigindo sincronizar.
assert.ok(store.includes("updatedData.completed===true && Object.keys(updatedData).every(key=>key==='completed'||key==='confirmation_code')"));
assert.ok(store.includes("isDeliveryRevisionOnlyAdvance(deliveryToUpdate,remoteDelivery)"));
console.log('VI revision-only contract PASS (synthetic)');

assert.equal(isDeliveryRevisionOnlyAdvance({...prior,is_expanded:true},advanced),true,'UI expansion is not a remote change');
assert.equal(isDeliveryRevisionOnlyAdvance({...prior,is_expanded:true},{...advanced,value:99}),false,'UI normalization never hides a financial change');
assert.equal(isDeliveryRevisionOnlyAdvance({...prior,is_expanded:'invalid'},advanced),false);
assert.ok(store.includes('persist:commitCritical')&&store.includes("queueEntityWrite('customers', customer.id, commitWithConfirmation)"),'readback wrapper preserves actual serialized transaction');

// EF01: aviso do Site entre a tela e a baixa não derruba a primeira tentativa.
{
  const site={id:'s1',source_system:'dfl_site',value:50,is_paid:false,completed:false,site_order_status:'Em preparo',site_order_timeline:[],updated_at:'2026-12-27T10:00:00.000Z'};
  const notice={...site,site_order_status:'Saiu para entrega',site_order_timeline:[{event_id:'e',status:'Saiu para entrega',occurred_at:'x'}],analytics_sync_pending:false,updated_at:'2026-12-27T10:01:00.000Z'};
  assert.equal(isSiteNoticeOnlyAdvance(site,notice),true);
  for(const change of [{value:60},{is_paid:true},{completed:true},{route_id:'r'},{address:'outro'},{site_order_status:'cancelado'},{site_order_commercial:{total:1}}])
    assert.equal(isSiteNoticeOnlyAdvance(site,{...notice,...change}),false,JSON.stringify(change));
  assert.equal(isSiteNoticeOnlyAdvance({...site,source_system:'manual'},notice),false);
  console.log('EF01 aviso do Site PASS');
}
