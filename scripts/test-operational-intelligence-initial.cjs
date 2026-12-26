'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const cache=new Map();
function load(file){
  file=path.resolve(file);
  if(cache.has(file))return cache.get(file).exports;
  const mod={exports:{}};cache.set(file,mod);
  const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  assert.equal(code.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,file);
  new Function('require','module','exports',code.outputText)(id=>{
    assert(id.startsWith('@/')||id.startsWith('.'),id);
    const dep=id.startsWith('@/')?path.resolve(id.slice(2)):path.resolve(path.dirname(file),id);
    return load(dep+'.ts');
  },mod,mod.exports);
  return mod.exports;
}
const {suggestFood99CommercialCode:suggest,food99CommercialSuggestion}=load('lib/operation/food99-commercial-suggestion.ts');
const day='2026-12-10';
const order=(id,code,minute,extra={})=>({id,origin:'food99',order_id:code,created_at:new Date(Date.UTC(2026,11,10,21,minute)).toISOString(),...extra});
const a=order('a','200001',0),b=order('b','200002',1),c=order('c','500001',2);
assert.equal(suggest([a,b],day),'200003');
assert.equal(suggest([c,a,b],day),'500002');
assert.deepEqual(food99CommercialSuggestion([c,a,b],day),{code:'500002',anchor:'500001',anchorId:'c',recent:[{id:'a',code:'200001'},{id:'b',code:'200002'},{id:'c',code:'500001'}]});
assert.equal(suggest([a,b,{...c,order_id:'200010'}],day),null,'same-range divergence remains guarded');
assert.equal(suggest([a,b,{...c,created_at:b.created_at}],day),null,'ambiguous chronology');
assert.equal(suggest([order('last','599999',0)],day),null,'no unobserved prefix');
assert.equal(suggest([order('last','000001',0)],day),'000002');
assert.equal(suggest([{...c,operational_dismissed_at:c.created_at}],day),null);
assert.equal(suggest([c,order('d','500002',3,{operational_dismissed_at:c.created_at})],day),null,'withdrawn number stays reserved');
assert.equal(suggest([c,order('d','500001',3)],day),null);
assert.equal(suggest([{...c,developer_test:true}],day),null);
assert.equal(suggest([{...c,origin:'ifood'}],day),null);
assert.equal(suggest([c],'2026-12-11'),null);
const {aggregateRouteBeverages:aggregate}=load('lib/operation/route-beverage-checklist.ts');
const r=aggregate([{id:'a',name:'Cliente A',drinks:'2 Coca 350 ml; Bebida artesanal 500ml; 1 Guaraná 1,5 L'},{id:'b',name:'Cliente B',drinks:'Fanta 1L, Bebida especial'}]);
assert.equal(r.totalUnits,4);
assert.equal(r.orderCount,2);
assert.equal(r.unknown.length,2);
assert.equal(r.unknown[0].drinks,'Bebida artesanal 500ml');
assert.equal(r.unknown[1].drinks,'Bebida especial');
assert(r.items.some(x=>x.name==='GUARANÁ 1,5L'&&x.qty===1));
const {parseBeverageTokens,reviewBeverageField}=load('lib/operation/beverage-normalization.ts');
assert.deepEqual(reviewBeverageField('Guaraná 1,5 L; Água 500ml').tokens,[{name:'GUARANÁ 1,5L',qty:1},{name:'ÁGUA 500ML',qty:1}]);
assert.deepEqual(reviewBeverageField('Guaranáx; Cocaína').tokens,[],'prefixos não são produtos');
const {assertActiveCustomerRecord,assertActiveCustomerLinks}=load('lib/customer-identity-360.ts');
const active={id:'test-active',name:'Sintético'};
assert.equal(assertActiveCustomerRecord(active,active.id),active);
assert.throws(()=>assertActiveCustomerRecord(undefined,active.id));
assert.throws(()=>assertActiveCustomerRecord({...active,merged_into:'canonical'},active.id));
assert.throws(()=>assertActiveCustomerRecord(active,'other'));
assert.deepEqual(parseBeverageTokens('3 Trem + 1 Fanta 1L'),[{name:'FANTA 1L',qty:1}],'combo parser unchanged');
const maps=load('lib/maps.ts');
assert.equal(maps.cleanAddressForMaps('Rua Sintética, CEP 38701-884, Apto 202'),'Rua Sintética, CEP 38701-884, Apto 202, Patos de Minas - MG');
assert.equal(maps.cleanAddressForMaps('Rua Sintética, 12, Bairro Centro, Outra Cidade - SP'),'Rua Sintética, 12, Bairro Centro, Outra Cidade - SP');
assert.equal(maps.cleanAddressForMaps('-18.6,-46.5'),'-18.6, -46.5');
assert.equal(maps.resolveStopLocation({address_string:'Rua Sintética, 12'},'https://maps.google.com/?q=99.0,99.0'),'Rua Sintética, 12, Patos de Minas - MG');
const {customerDuplicateCandidates:duplicates}=load('lib/customer-duplicates.ts');
const first={id:'a',name:'Cliente Sintético',phone:'34987654321',address:'Rua Sintética, 12'};
const second={...first,id:'b'};
const pair=duplicates([first,second],[]);
assert.equal(pair.length,1);
assert(pair[0].reasons.some(x=>x.includes('titularidade não verificada')));
assert.equal(duplicates([first,{...second,merged_into:'a'}],[]).length,0);
assert.equal(duplicates([first,{...second,internal_owner_verified:true}],[]).length,0);
assert.equal(duplicates([first,{...second,phones:[{id:'p',number:first.phone,label:'Proxy mascarado'}]}],[]).length,0);
assert.equal(duplicates([{...first,phone:'34987xxxx4321'},{...second,phone:'34987xxxx4321'}],[]).length,0);
assert.equal(duplicates([first,{...second,id:'a'}],[]).length,0);
const identity360=load('lib/customer-identity-360.ts');
assert.equal(identity360.identityDecision(first,{...second,exclude_from_rankings:true}),'distinct');
assert.equal(identity360.findStrongCustomer([{...first,exclude_from_rankings:true}],first.name,{address:first.address,phone:first.phone}),undefined);
assert.deepEqual(identity360.strongCustomerPairs([first,{...second,exclude_from_rankings:true}]),[]);
(async()=>{
 const calls=[];
 const read=async id=>{calls.push(id);return id==='active'?{id,name:'Sintético'}:id==='alias'?{id,name:'Sintético',merged_into:'active'}:undefined;};
 await assertActiveCustomerLinks(['','active','active',undefined],read);
 assert.deepEqual(calls,['active'],'only distinct nonempty IDs are read');
 await assert.rejects(()=>assertActiveCustomerLinks(['active','alias'],read),/não está mais disponível/);
 await assert.rejects(()=>assertActiveCustomerLinks(['missing'],read),/não está mais disponível/);
 await assert.rejects(()=>assertActiveCustomerLinks(['bad/path'],read),/inválido/);
 console.log('Operational intelligence: ranges, beverage fragments, address search, identity and active relational links PASS (synthetic fixtures).');
})().catch(error=>{console.error(error);process.exitCode=1;});

assert.deepEqual(load('lib/operation/beverage-normalization.ts').normalizeBeverageList(['2 Coca 350ml; Bebida artesanal']),['Bebida artesanal','2x COCA 350ML'],'mixed dedicated field retains unresolved text');

const {changeBeverageDraftQuantity:adjustDrink,beverageDraftChoices:drinkChoices}=load('lib/operation/beverage-normalization.ts');
const rawBeverages='2 Coca 350 ml; Guaraná 1,5 L; Bebida artesanal; Bebida artesanal';
assert.equal(adjustDrink(rawBeverages,'COCA 350ML',1),'3x COCA 350ML; Guaraná 1,5 L; Bebida artesanal; Bebida artesanal');
assert.equal(adjustDrink(rawBeverages,'GUARANÁ 1,5L',-1),'2 Coca 350 ml; Bebida artesanal; Bebida artesanal');
assert.equal(adjustDrink('Coca 2L','Fanta 1L',-1),'Coca 2L');
assert.equal(adjustDrink('Bebida artesanal','Coca 2L',1),'Bebida artesanal; COCA 2L');
assert.equal(adjustDrink('Bebida artesanal','Texto desconhecido',1),'Bebida artesanal');
assert.equal(adjustDrink('x'.repeat(5001),'COCA 2L',1),'x'.repeat(5001));
assert.equal(reviewBeverageField(adjustDrink('99x COCA 2L','COCA 2L',1)).tokens[0].qty,100);
assert.deepEqual(drinkChoices([{id:'a',name:'Coca 2L',active:true,unit:'un'},{id:'b',name:'Fanta 1L',active:false,unit:'un'},{id:'c',name:'Guaraná 2L',active:true,unit:'cx'}],'Água 500 ml'),['ÁGUA 500ML','COCA 2L']);
for(const file of ['app/entregas/nova/page.tsx','app/entregas/editar/page.tsx'])assert(fs.readFileSync(file,'utf8').includes('<OrderBeverageField value='),'shared draft editor '+file);
const field=fs.readFileSync('components/deliveries/OrderBeverageField.tsx','utf8');
assert(field.includes('editor.base!==value')&&field.includes('onChange(draft);onLinksChange?.(reconcileBeverageCatalogLinks(draft,editor.links));dismiss()')&&!field.includes('addStockMovement'),'draft confirm only; stale input and inventory guard');

const {transitionShift,selectedShiftContext}=load('lib/operation/shift-context.ts');
const opening=transitionShift({isOpen:false},{isOpen:false},true,'2026-12-10T21:00:00Z','2026-12-10');
assert.equal(selectedShiftContext(opening,'2026-12-10','2026-12-11').state,'open','overnight remains the opening date');
assert.equal(selectedShiftContext(opening,'2026-12-09','2026-12-11').canManage,false,'historical controls cannot close current shift');
const closed=transitionShift(opening,opening,false,'2026-12-11T04:00:00Z','2026-12-11');
assert.equal(selectedShiftContext(closed,'2026-12-10','2026-12-11').state,'closed');
assert.equal(closed.settlementShiftHistory[opening.settlementShift.openedAt].closedAt,'2026-12-11T04:00:00Z');
assert.deepEqual(transitionShift(closed,opening,false,'2026-12-11T05:00:00Z','2026-12-11'),closed,'idempotent close');
const reopened=transitionShift(closed,closed,true,'2026-12-11T21:00:00Z','2026-12-11');
assert.throws(()=>transitionShift(reopened,opening,false,'2026-12-11T22:00:00Z','2026-12-11'),/mudou/);
assert.equal(selectedShiftContext(reopened,'2026-12-10','2026-12-11').state,'closed','previous shift preserved');
assert.equal(selectedShiftContext(transitionShift({isOpen:true},{isOpen:true},false,'2026-12-11T04:00:00Z','2026-12-11'),'2026-12-10','2026-12-11').state,'unknown','legacy no invented opening');
assert(!fs.readFileSync('hooks/useStoreAutomation.ts','utf8').includes('updateStoreSettings'),'clock never writes actual shift state');

const contextual=load('lib/operation/contextual-orders.ts');
const idx=contextual.operationalRouteIndex([{id:'real',operational_date:'2026-12-10',motoboy_id:'m1',motoboy_name:'Mesmo nome'},{id:'legacy',operational_date:'2026-12-10',motoboy_name:'Mesmo nome'},{id:'rota-aguardando-vinculo',operational_date:'2026-12-10',motoboy_id:'m1'}]);
const overnight={id:'order1',route_id:'real',fulfillment_mode:'delivery',created_at:'2026-12-11T04:00:00Z'};
const pickup={id:'order2',route_id:'real',fulfillment_mode:'pickup',created_at:'2026-12-11T04:00:00Z'};
const legacy={id:'order3',route_id:'legacy',created_at:'2026-12-11T04:00:00Z'};
assert.equal(contextual.orderOperationalDate(overnight,idx),'2026-12-10');
assert.equal(contextual.orderOperationalDate(pickup,idx),'2026-12-11');
assert.deepEqual(contextual.ordersForContext([overnight,overnight,pickup,legacy],idx,'2026-12-10','m1').map(d=>d.id),['order1']);
assert.deepEqual(contextual.ordersForContext([overnight,pickup,legacy],idx,'2026-12-11').map(d=>d.id),['order2']);
assert.equal(contextual.orderMatchesDriver({...overnight,route_id:'rota-aguardando-vinculo'},idx,'m1'),false);
assert.equal(selectedShiftContext(opening,'2026-12-11','2026-12-11').canManage,false,'current overnight shift may be closed only in its own context');

const {shiftRevision,normalizeShiftRoster}=load('lib/operation/shift-context.ts');
const emptyShift={isOpen:false};
const selection={motoboyIds:['m2','m1','m1'],teamMemberIds:['t1'],expectedRevision:shiftRevision(emptyShift)};
const withTeam=transitionShift(emptyShift,emptyShift,true,'2026-12-10T21:00:00Z','2026-12-10',selection);
assert.deepEqual(withTeam.settlementShift.roster.motoboyIds,['m1','m2']);
const editedTeam=transitionShift(withTeam,withTeam,undefined,'2026-12-10T22:00:00Z','2026-12-10',{motoboyIds:['m2'],teamMemberIds:[],expectedRevision:shiftRevision(withTeam)});
assert.equal(editedTeam.settlementShift.openedAt,withTeam.settlementShift.openedAt);
assert.deepEqual(editedTeam.settlementShift.rosterHistory[0],withTeam.settlementShift.roster);
assert.throws(()=>transitionShift(editedTeam,withTeam,undefined,'2026-12-10T22:01:00Z','2026-12-10',{...selection,expectedRevision:shiftRevision(withTeam)}),/mudou/);
const closedTeam=transitionShift(editedTeam,editedTeam,false,'2026-12-11T03:00:00Z','2026-12-11');
assert.deepEqual(closedTeam.settlementShiftHistory[withTeam.settlementShift.openedAt].roster,editedTeam.settlementShift.roster);
assert.throws(()=>transitionShift({isOpen:true},{isOpen:true},undefined,'2026-12-10T22:00:00Z','2026-12-10',{...selection,expectedRevision:shiftRevision({isOpen:true})}),/identificação/);
assert.throws(()=>normalizeShiftRoster({motoboyIds:['a/b'],teamMemberIds:[]}),/inválida/);
assert.equal(selectedShiftContext(opening,'2026-12-10','2026-12-10').receipt.roster,undefined,'legacy presence unknown');

const {contextualCommercialOrigin,countContextOrigins}=load('lib/operation/contextual-orders.ts');
assert.equal(contextualCommercialOrigin({origin:'ifood',source_system:'dfl_site'}),'site');
assert.equal(contextualCommercialOrigin({origin:'ifood'}),'ifood');
assert.equal(contextualCommercialOrigin({origin:'loja'}),'loja');
assert.equal(contextualCommercialOrigin({}),'unknown');
assert.deepEqual(countContextOrigins([{origin:'ifood'},{origin:'ifood',source_system:'dfl_site'},{origin:'loja'},{}]),{ifood:1,food99:0,keeta:0,site:1,loja:1,whatsapp:0,unknown:1});

const {recordedSettlementRows,recordedSettlementText}=load('lib/operation/recorded-settlement.ts');
const legacyReceipt={amount:70,motoboy_name:'Entregador sintético'};
const legacyRows=recordedSettlementRows(legacyReceipt,true);
assert.equal(legacyRows[0].label,'Valor original registrado');
assert(!legacyRows.some(r=>r.label==='Líquido registrado'),'missing historic amounts never reconstructed');
const modernReceipt={...legacyReceipt,settlement_gross_amount:100,settlement_net_payable:70,settlement_cash_balance:0,settlement_carry_forward:true,settlement_store_credit:12,settlement_adjustments:[{description:'Adiantamento',direction:'deduction',amount:30}]};
assert(recordedSettlementRows(modernReceipt,true).some(r=>r.label==='Diferença calculada no registro'&&r.value.includes('0,00')));
assert(recordedSettlementRows(modernReceipt,true).some(r=>r.label==='Saldo da loja transportado'&&r.value.includes('12,00')));
assert(recordedSettlementText(modernReceipt,'Outro nome','2026-12-10').includes('Entregador sintético'));
assert(!recordedSettlementText(legacyReceipt,'Outro nome','2026-12-10').includes('Líquido registrado'));

const {purchaseDraftAccountKey,purchaseRevisionMatches}=load('lib/operation/purchase-draft-authority.ts');
assert.notEqual(purchaseDraftAccountKey('purchase','account-A'),purchaseDraftAccountKey('purchase','account-B'));
assert.notEqual(purchaseDraftAccountKey('purchase','account-A'),'purchase');
assert.throws(()=>purchaseDraftAccountKey('purchase',''),/conta/);
assert.equal(purchaseRevisionMatches('rev1','rev2'),false);
assert.equal(purchaseRevisionMatches(null,undefined),true);
const shopState=load('lib/stock-shopping-session-state.ts');
const shoppingItem={id:'item-a',name:'Produto',unit:'un',quantity:2,purchase_quantity:2,purchase_unit_price:5,total_price:10};
const oldDraft={checked:{'item-a':true},prices:{'item-a':'R$ 5,00'},signatures:{'item-a':shopState.shoppingItemSignature(shoppingItem)}};
assert.equal(shopState.reconcileShoppingDraft([shoppingItem],oldDraft,{}).checked['item-a'],true);
const changedPrice=shopState.reconcileShoppingDraft([{...shoppingItem,purchase_unit_price:6,total_price:12}],oldDraft,{'item-a':'R$ 6,00'});
assert.equal(changedPrice.checked['item-a'],false);
assert.equal(changedPrice.prices['item-a'],'R$ 5,00','manual price preserved for review');
assert.equal(changedPrice.reviewRequired['item-a'],true);
assert.equal(shopState.reconcileShoppingDraft([shoppingItem],{...oldDraft,signatures:{}},{}).checked['item-a'],false);

const {reservePurchaseAttempt,clearPurchaseAttempt,finishPurchaseAttempt,archiveConfirmedPurchaseAttempt,readPurchaseAttempt,samePurchaseCreationIntent}=load('lib/operation/purchase-draft-authority.ts');
const localAttempts=new Map();
const syntheticStorage={getItem:key=>localAttempts.get(key)??null,setItem:(key,value)=>localAttempts.set(key,value),removeItem:key=>localAttempts.delete(key)};
const attemptKey=purchaseDraftAccountKey('attempt','synthetic-A');
const attempt=reservePurchaseAttempt(syntheticStorage,attemptKey,()=>({id:'supply-synthetic-A',createdAt:'2026-12-10T20:00:00Z'}));
assert.deepEqual(reservePurchaseAttempt(syntheticStorage,attemptKey,()=>{throw Error('must reuse ID');}),attempt);
clearPurchaseAttempt(syntheticStorage,attemptKey,'other-id');
assert(localAttempts.has(attemptKey));
clearPurchaseAttempt(syntheticStorage,attemptKey,attempt.id);
assert(!localAttempts.has(attemptKey));
const request={id:attempt.id,created_at:attempt.createdAt,occurred_at:attempt.createdAt,status:'solicitado',items:[shoppingItem],products_amount:10,total_amount:10};
assert(samePurchaseCreationIntent({...request,updated_at:'2026-12-10T21:00:00Z'},request));
assert(!samePurchaseCreationIntent({...request,status:'recebido'},request));
assert(!samePurchaseCreationIntent({...request,items:[{...shoppingItem,quantity:3}]},request));
assert(!samePurchaseCreationIntent({...request,stock_integrated_at:'2026-12-10T21:00:00Z'},request));

const cleanupAttempt=reservePurchaseAttempt(syntheticStorage,attemptKey,()=>attempt);
syntheticStorage.setItem('draft-pending','value');
const failingStorage={...syntheticStorage,removeItem:key=>{if(key==='draft-pending')throw Error('storage failure');syntheticStorage.removeItem(key);}};
assert.throws(()=>finishPurchaseAttempt(failingStorage,attemptKey,cleanupAttempt.id,['draft-pending']),/storage failure/);
assert(localAttempts.has(attemptKey),'keep original ID if clearing draft fails');
finishPurchaseAttempt(syntheticStorage,attemptKey,cleanupAttempt.id,['draft-pending']);
assert(!localAttempts.has(attemptKey)&&!localAttempts.has('draft-pending'));

const savedRecovery=reservePurchaseAttempt(syntheticStorage,attemptKey,()=>attempt);
syntheticStorage.setItem('draft-pending','preserve this draft');
assert.throws(()=>archiveConfirmedPurchaseAttempt(syntheticStorage,attemptKey,'wrong-id',['draft-pending'],'2026-12-10T22:00:00Z'),/mudou/);
assert.equal(readPurchaseAttempt(syntheticStorage,attemptKey).id,savedRecovery.id);
const archived=archiveConfirmedPurchaseAttempt(syntheticStorage,attemptKey,savedRecovery.id,['draft-pending'],'2026-12-10T22:00:00Z');
assert.equal(JSON.parse(syntheticStorage.getItem(archived)).drafts[0].value,'preserve this draft');
assert.equal(readPurchaseAttempt(syntheticStorage,attemptKey),null);
assert.equal(syntheticStorage.getItem('draft-pending'),null);

const {assertCompleteSettlementAdjustments,assertExplicitSettlementDisposition,samePendingAdjustmentIntent}=load('lib/motoboy-settlement-authority.ts');
assert.throws(()=>assertCompleteSettlementAdjustments(['advance-new'],new Set()),/ajustes novos/);
assert.throws(()=>assertCompleteSettlementAdjustments([],new Set(['cancelled']),true),/ajustes novos/);
assert.doesNotThrow(()=>assertCompleteSettlementAdjustments(['advance-new'],new Set(['advance-new']),true));
assert.throws(()=>assertExplicitSettlementDisposition({schema_version:3,settlement_cash_balance:10,settlement_carry_forward:false}),/Confirme/);
assert.doesNotThrow(()=>assertExplicitSettlementDisposition({schema_version:3,settlement_cash_balance:10,settlement_balance_disposition:'carry_forward',settlement_carry_forward:true,settlement_cash_conference_confirmed:true}));
assert.throws(()=>assertExplicitSettlementDisposition({schema_version:3,settlement_cash_balance:10,settlement_balance_disposition:'settled',settlement_carry_forward:true,settlement_cash_conference_confirmed:true}),/Confirme/);
const {getMotoboyDayData}=load('lib/motoboy-analytics.ts');
const paidDriver={id:'driver-synthetic',name:'Teste',payment_rule:{type:'fixed',fixed_amount:100}};
const overpaid=getMotoboyDayData(paidDriver,'2026-12-10',[],[],[{id:'advance',kind:'advance',direction:'deduction',amount:150,description:'Adiantamento'}],true);
assert.equal(overpaid.liquidFee,0);assert.equal(overpaid.excessDeductions,50);assert.equal(overpaid.storeCredit,50);

const {reviewPurchaseIntegration}=load('lib/operation/purchase-integration-review.ts');
const stockReviewProduct={id:'p',name:'Teste',unit:'un',current_quantity:10,active:true};
const purchaseReady={id:'purch',status:'recebido',items:[{id:'a',name:'Teste',stock_product_id:'p',quantity:2,unit:'un',total_price:10}],products_amount:10,transport_amount:2,other_costs:0,total_amount:12};
const stockReviewMap=new Map([['p',stockReviewProduct]]);
assert.equal(reviewPurchaseIntegration(purchaseReady,stockReviewMap).ready,true);
assert.equal(reviewPurchaseIntegration(purchaseReady,new Map()).ready,false);
assert.equal(reviewPurchaseIntegration({...purchaseReady,items:[{...purchaseReady.items[0],unit:'kg'}]},stockReviewMap).ready,false);
assert.equal(reviewPurchaseIntegration({...purchaseReady,items:[purchaseReady.items[0],purchaseReady.items[0]]},stockReviewMap).ready,false);
assert.equal(reviewPurchaseIntegration({...purchaseReady,freight_kind:'uber'},stockReviewMap).ready,false);
assert.equal(reviewPurchaseIntegration({...purchaseReady,total_amount:99},stockReviewMap).financialMismatch,true);
assert.equal(reviewPurchaseIntegration({...purchaseReady,stock_integrated_at:'now'},stockReviewMap).ready,false);
const {planStockCount:planReviewedStockCount}=load('lib/stock-mutation-plan.ts');
assert.equal(planReviewedStockCount([{product_id:'p',quantity:9,expected_quantity:10,reason:'Divergência observada'}],stockReviewMap,'synthetic-count','2026-12-10T22:00:00Z').records[0].reason,'Divergência observada');

const {currentOpenShift,shiftForNewRecord,assertSameOpenShift}=load('lib/operation/shift-context.ts');
const overnightNow=new Date('2026-12-11T04:00:00Z');
assert.equal(currentOpenShift(opening,overnightNow).date,'2026-12-10');
assert.equal(currentOpenShift(closed,overnightNow),undefined);
assert.equal(currentOpenShift({isOpen:true},overnightNow),undefined);
assert.equal(shiftForNewRecord(opening,'2026-12-11T03:30:00Z',overnightNow).date,'2026-12-10');
assert.equal(shiftForNewRecord(opening,'2026-12-10T20:59:59Z',overnightNow),undefined);
assert.equal(shiftForNewRecord(opening,'2026-12-11T04:01:00Z',overnightNow),undefined);
assert.throws(()=>assertSameOpenShift(opening.settlementShift,closed,overnightNow),/mudou/);
assertSameOpenShift(opening.settlementShift,opening,overnightNow);
const routeStore=fs.readFileSync('store/useAppStore.ts','utf8');
assert(routeStore.includes('route.operational_date || routeShift?.date')&&routeStore.includes('assertSameOpenShift(routeShift,settings.data()||{},new Date(now))'));

const stamped={...pickup,operational_shift_date:'2026-12-10',operational_shift_opened_at:opening.settlementShift.openedAt};
assert.equal(contextual.orderOperationalDate(stamped,idx),'2026-12-10');
assert.equal(contextual.orderOperationalDate({...stamped,source_system:'dfl_site'},idx),'2026-12-11');
assert.equal(contextual.orderOperationalDate({...stamped,operational_shift_date:'2026-12-09'},idx),'2026-12-11');
const afterMidnight=order('overnight-99','500002',3,{created_at:'2026-12-11T03:30:00Z',operational_shift_date:'2026-12-10',operational_shift_opened_at:opening.settlementShift.openedAt});
assert.equal(suggest([c,afterMidnight],'2026-12-10'),'500003');
assert.equal(suggest([afterMidnight],'2026-12-11'),null);
const importIdentity=load('lib/operation/delivery-import-identity.ts');
assert(importIdentity.deliveryImportDocumentId(afterMidnight).endsWith('-2026-12-11'),'commercial identity retains creation date');
const sitePolicy=load('lib/operation/siteInboxPolicy.ts');
const syntheticReady={id:'site-night',source_system:'dfl_site',site_order_status:'pronto',fulfillment_mode:'delivery',route_id:'',address_string:'Rua sintética, 1'};
const nightRoute={id:'r-night',status:'aberta',operational_date:'2026-12-10'};
sitePolicy.assertSiteRouteAllocation(syntheticReady,nightRoute,overnightNow.getTime(),'2026-12-10');
assert.throws(()=>sitePolicy.assertSiteRouteAllocation(syntheticReady,nightRoute,overnightNow.getTime()),/operação/);

// Explicit navigation destination is not the Google Maps camera center.
const targetLink='https://www.google.com/maps/place/Teste/@-18.7,-46.7,17z/data=!3d-18.5!4d-46.5';
assert.deepEqual(maps.navigationDestinationPoint(targetLink),{lat:-18.5,lng:-46.5});
assert.equal(maps.navigationDestinationPoint('https://www.google.com/maps/@-18.7,-46.7,17z'),null);
assert.deepEqual(maps.navigationDestinationPoint('https://maps.google.com/?q=-18.5%2C-46.5'),{lat:-18.5,lng:-46.5});
assert.deepEqual(maps.navigationDestinationPoint('https://www.google.com/maps/search/?api=1&query=-18.5%2C-46.5'),{lat:-18.5,lng:-46.5});
assert.deepEqual(maps.navigationDestinationPoint('https://waze.com/ul?ll=-18.5%2C-46.5&navigate=yes'),{lat:-18.5,lng:-46.5});
assert.equal(maps.navigationDestinationPoint('https://www.google.com.evil.invalid/maps?q=-18.5,-46.5'),null);
assert.equal(maps.navigationDestinationPoint('https://bad@www.google.com/maps?q=-18.5,-46.5'),null);
assert.equal(maps.navigationDestinationPoint('https://www.google.com/maps?q=-18.5,-46.5&destination=-19,-47'),null);
assert.equal(maps.resolveStopLocation({address_string:'Rua sintética, 1'},'https://www.google.com/maps/@-18.7,-46.7,17z'),'Rua sintética, 1, Patos de Minas - MG');
const evidence=load('lib/location-evidence.ts').locationEvidence;
assert.equal(evidence('Rua A, CEP 38701-884, Apto 202','').kind,'approximate');
assert.equal(evidence('Rua A, 12','').kind,'numbered');
assert.equal(evidence('Rua A, 12','https://www.google.com/maps/@-18.7,-46.7,17z').kind,'link');
assert.equal(evidence('Rua A, 12',targetLink).kind,'coordinate');
const routeIntel=load('lib/route-intelligence.ts');
const stopFixture=(id,lat,lng,flags={})=>({delivery:{id,...flags},point:{lat,lng}});
const fixedStops=[stopFixture('urgent',10,10,{is_urgent:true}),stopFixture('first',0,0),stopFixture('locked',5,5,{order_locked:true}),stopFixture('near-urgent',10,10.001),stopFixture('near-lock',5,5.001)];
assert.deepEqual(routeIntel.buildSmartRouteOrder({lat:0,lng:0},fixedStops).map(s=>s.delivery.id),['urgent','near-urgent','locked','near-lock','first']);
assert.equal(routeIntel.geometricCircuitMeters({lat:91,lng:0},fixedStops),null);
assert.equal(routeIntel.geometricCircuitMeters({lat:0,lng:0},[fixedStops[0],fixedStops[0]]),null);
const neighbors=routeIntel.neighborMetadata([stopFixture('a',0,0),stopFixture('b',0,.001),stopFixture('c',0,.002),stopFixture('d',0,.003)],150);
assert.deepEqual([...neighbors.entries()].map(([id,v])=>[id,v.position,v.total]),[['a',1,2],['b',2,2],['c',1,2],['d',2,2]]);

// New locally assigned orders read the target route in the same transaction.
const orderStore=fs.readFileSync('store/useAppStore.ts','utf8');
const singleWriter=orderStore.slice(orderStore.indexOf('      addDelivery: async'),orderStore.indexOf('      addDeliveries: async'));
const batchWriter=orderStore.slice(orderStore.indexOf('      addDeliveries: async'),orderStore.indexOf('      allocateSiteDelivery: async'));
assert(singleWriter.includes("const routeRef=realRouteId?doc(db,'routes',realRouteId):null;")&&singleWriter.includes('transaction.get(routeRef)'));
assert(singleWriter.includes("remoteRoute.data()?.status!=='aberta'"));
assert(singleWriter.indexOf("transaction.get(routeRef)")<singleWriter.indexOf('transaction.set(ref, safeData)'));
assert(batchWriter.includes("realRouteIds.map(id=>transaction.get(doc(db,'routes',id)))"));
assert(singleWriter.includes('assertAssociationStartState(observedRoute,route)')&&singleWriter.includes('transaction.update(routeRef,sanitizeForFirebase(membership.stage('));
assert(batchWriter.includes('membership.stage(route,nextEntityRevision('));
assert(batchWriter.includes("remoteRoutes.some(route=>!route.exists()||route.data()?.status!=='aberta')"));
assert(batchWriter.indexOf("realRouteIds.map(id=>transaction.get(doc(db,'routes',id)))")<batchWriter.indexOf('prepared.forEach((item, index) => transaction.set'));
assert(singleWriter.includes("syncOwnerStillCurrent(actorUid,get().user?.uid)")&&batchWriter.includes("syncOwnerStillCurrent(batchActorUid,get().user?.uid)"));

const duplicateGroups=load('lib/customer-duplicate-groups.ts');
const unverifiedA={id:'review-a',name:'Pessoa sintética',address:'Rua sintética, 12'};
assert.equal(duplicateGroups.customerUnverifiedNameGroups([unverifiedA,{...unverifiedA,id:'review-b'}],[]).length,1);
assert.equal(duplicateGroups.customerUnverifiedNameGroups([unverifiedA,{...unverifiedA,id:'review-b',merged_into:'review-a'}],[]).length,0);
assert.equal(duplicateGroups.customerUnverifiedNameGroups([unverifiedA,{...unverifiedA,id:'review-b',exclude_from_rankings:true}],[]).length,0);
const customerWorkspace=fs.readFileSync('app/clientes/page.tsx','utf8');
assert(customerWorkspace.includes('customers.filter(activeCustomer)')&&customerWorkspace.includes('row.addresses.map(address=>({customer:row.customer,address}))'));
assert(customerWorkspace.includes('addressId='+String.fromCharCode(39)+'+encodeURIComponent(address.id)'));
assert(customerWorkspace.includes("viewRestored!==viewKey")&&customerWorkspace.includes("'dfl:r78:clientes:filters:'+uid"));
assert(customerWorkspace.indexOf('if(!viewKey||viewRestored!==viewKey)return')<customerWorkspace.indexOf('data-dfl-customer-context-ready="true"'),'customer context guard precedes interactive workspace');

const catalogLinks=load('lib/operation/beverage-normalization.ts');
const soda={id:'catalog-a',name:'Coca 2L',active:true,unit:'un'};
assert.equal(catalogLinks.beverageCatalogOptions([soda,{...soda,id:'catalog-b'}],'COCA 2L').length,2,'same label is ambiguous');
assert.deepEqual(catalogLinks.reconcileBeverageCatalogLinks('2 Coca 2L',[]),[],'text alone does not invent an ID');
const explicit=catalogLinks.selectBeverageCatalogLink('2 Coca 2L; Água 500ml',[],'COCA 2L',soda);
assert.equal(explicit[0].product_id,'catalog-a');
assert.equal(explicit[0].qty,2);
assert.equal(catalogLinks.reconcileBeverageCatalogLinks('3 Coca 2L; Água 500ml',explicit)[0].qty,3);
assert.deepEqual(catalogLinks.reconcileBeverageCatalogLinks('3 Coca 350ml',explicit),[]);
assert.deepEqual(catalogLinks.reconcileBeverageCatalogLinks('2 Coca 2L',[...explicit,{...explicit[0],product_id:'catalog-b'}]),[]);
assert.deepEqual(catalogLinks.selectBeverageCatalogLink('2 Coca 2L',[],'COCA 2L',{...soda,unit:'cx'}),[]);
assert.deepEqual(catalogLinks.selectBeverageCatalogLink('2 Coca 2L',[],'COCA 2L',{...soda,active:false}),[]);

;(async()=>{
 const row={raw:'2 Coca 2L; Água 500ml',links:explicit};
 let reads=0;
 const read=async id=>{reads++;return id===soda.id?soda:undefined;};
 await catalogLinks.assertBeverageCatalogLinks([row,row],read);
 assert.equal(reads,1,'one catalog read per selected product in a batch');
 await assert.rejects(()=>catalogLinks.assertBeverageCatalogLinks([row],async()=>undefined),/não está mais disponível/);
 await assert.rejects(()=>catalogLinks.assertBeverageCatalogLinks([row],async()=>({...soda,active:false})),/não está mais disponível/);
 await assert.rejects(()=>catalogLinks.assertBeverageCatalogLinks([row],async()=>({...soda,name:'Coca 350ml'})),/não está mais disponível/);
 await assert.rejects(()=>catalogLinks.assertBeverageCatalogLinks([{...row,raw:'3 Coca 2L'}],read),/quantidade/);
 await catalogLinks.assertBeverageCatalogLinks([{...row,previous:explicit}],async()=>{throw Error('Historical identity must not be reassigned');});
 console.log('GOLD catalog relation guard passed');
})().catch(error=>{console.error(error);process.exitCode=1;});

const {driverSettlementContext}=load('lib/operation/recorded-settlement.ts');
const receiptFixture={id:'rec',source_kind:'motoboy_settlement',source_id:'motoboy:driver:2026-12-10',motoboy_id:'driver',operational_date:day,amount:108,settlement_net_payable:88,settlement_adjustments:[{id:'advance',kind:'advance',direction:'deduction',amount:20}],settlement_cash_conference_confirmed:true,settlement_balance_disposition:'carry_forward',settlement_carry_forward:true,settlement_direction:'motoboy_credit',settlement_motoboy_credit:88};
const pendingFixture={id:'next',motoboy_id:'driver',operational_date:day,status:'pending',kind:'advance',direction:'deduction',amount:5};
const ctx=driverSettlementContext([receiptFixture],[pendingFixture],'driver',day);
assert.equal(ctx.state,'carried');assert.equal(ctx.net,88);assert.equal(ctx.advances,20);assert.equal(ctx.carryAmount,88);
assert.equal(driverSettlementContext([receiptFixture],[pendingFixture],'other',day).state,'unconfirmed');
assert.equal(driverSettlementContext([receiptFixture],[pendingFixture],'driver','2026-12-09').net,null);
assert.equal(driverSettlementContext([receiptFixture,{...receiptFixture,id:'dup'}],[],'driver',day).state,'conflict');
assert.equal(driverSettlementContext([{...receiptFixture,motoboy_id:'other'}],[],'driver',day).state,'conflict');
assert.equal(driverSettlementContext([], [pendingFixture], 'driver',day).advances,5);
assert.equal(driverSettlementContext([], [{...pendingFixture,status:'cancelled'}], 'driver',day).advances,0);
assert.equal(driverSettlementContext([{...receiptFixture,settlement_adjustments:undefined,settlement_net_payable:undefined}],[],'driver',day).net,null);
assert.equal(driverSettlementContext([{...receiptFixture,settlement_adjustments:undefined}],[],'driver',day).advances,null);
assert.equal(driverSettlementContext([{...receiptFixture,settlement_carry_forward:false,settlement_balance_disposition:'settled',settlement_cash_conference_confirmed:false}],[],'driver',day).state,'recorded');
assert.equal(driverSettlementContext([{...receiptFixture,settlement_carry_forward:false,settlement_balance_disposition:'settled'}],[],'driver',day).state,'declared_settled');
console.log('CTX02 recorded settlement authority: exact identity, conflict, advances, legacy gaps and disposition PASS');

const fixedQuota=load('lib/motoboy-analytics.ts');
const fixedCollector={id:'fixed-collector',name:'Fixo sintético',type:'fixo',active:true,payment_rule:{type:'fixed_plus_variable',fixed_amount:100,threshold:15,extra_fee:7}};
const fixedCollection={id:'purchase-freight-collection-a',stock_supply_id:'collection-a',kind:'extra_service',direction:'addition',description:'Coleta Rota 0 · fornecedor sintético',amount:7};
for(const [visits,expected] of [[0,100],[13,100],[14,100],[15,107],[16,114]]){
 const ids=Array.from({length:visits},(_,i)=>({id:'route-'+i,name:'Rota '+i,motoboy_id:fixedCollector.id,motoboy_name:fixedCollector.name,status:'fechada',operational_date:day}));
 const orders=ids.map((route,i)=>({id:'order-'+i,route_id:route.id,name:'Cliente '+i,address_string:'Rua '+i,completed:true,origin:'loja',fulfillment_mode:'delivery',value:30,is_paid:true}));
 const result=fixedQuota.getMotoboyDayData(fixedCollector,day,ids,orders,[fixedCollection]);
 assert.equal(result.physicalDeliveryCount,visits);assert.equal(result.orderCount,visits);assert.equal(result.remunerableCount,visits+1);assert.equal(result.fee.amount,expected);assert.equal(result.totalAdditions,0);assert.equal(result.liquidFee,expected);
}
assert.deepEqual(fixedQuota.fixedQuotaCollectionIds(fixedCollector,[fixedCollection,fixedCollection]),[fixedCollection.id]);
assert.deepEqual(fixedQuota.fixedQuotaCollectionIds(fixedCollector,[{...fixedCollection,id:'noncanonical'}]),[]);
assert.deepEqual(fixedQuota.fixedQuotaCollectionIds({...fixedCollector,type:'avulso'},[fixedCollection]),[]);
assert.equal(fixedQuota.getMotoboyDayData({...fixedCollector,type:'avulso'},day,[],[],[fixedCollection]).liquidFee,7);
assert.equal(fixedQuota.getMotoboyDayData(fixedCollector,day,[],[],[fixedCollection,{id:'tip',kind:'tip',direction:'addition',description:'Gorjeta',amount:5}]).liquidFee,105);
console.log('Rota 0 quota: confirmed collections count once, no duplicate addition; avulso preserved');

const currentQuota=driverSettlementContext([], [{...fixedCollection,motoboy_id:fixedCollector.id,operational_date:day,status:'pending'}],fixedCollector.id,day,fixedCollector);
assert.equal(currentQuota.additions,0,'Home does not show quota collection as addition');
const frozenQuotaReceipt={...receiptFixture,settlement_included_collection_ids:[fixedCollection.id],settlement_remunerable_count:15,settlement_delivery_count:14,settlement_adjustments:[fixedCollection],settlement_gross_amount:100,settlement_net_payable:100};
const recordedRows=load('lib/operation/recorded-settlement.ts').recordedSettlementRows(frozenQuotaReceipt,true);
assert(recordedRows.some(row=>row.label==='Serviços na regra registrada'&&row.value==='15'));
assert(recordedRows.some(row=>row.label===fixedCollection.description&&row.value.includes('sem acréscimo separado')));
assert.equal(driverSettlementContext([frozenQuotaReceipt],[],'driver',day).additions,0);

// Independent regression boundary: no collection must preserve historical daily fee;
// two distinct posted services cross the configured threshold exactly once.
const quotaRoutes=Array.from({length:15},(_,i)=>({id:'q-route-'+i,name:'Rota '+i,motoboy_id:fixedCollector.id,motoboy_name:fixedCollector.name,status:'fechada',operational_date:day}));
const quotaOrders=quotaRoutes.map((route,i)=>({id:'q-order-'+i,route_id:route.id,name:'Cliente '+i,address_string:'Rua '+i,completed:true,origin:'loja',fulfillment_mode:'delivery',value:30,is_paid:true}));
const qBase=fixedQuota.getMotoboyDayData(fixedCollector,day,quotaRoutes,quotaOrders,[]);
assert.equal(qBase.remunerableCount,15);assert.equal(qBase.fee.amount,100);assert.equal(qBase.totalAdditions,0);
const qTwo=fixedQuota.getMotoboyDayData(fixedCollector,day,quotaRoutes,quotaOrders,[fixedCollection,{...fixedCollection,id:'purchase-freight-collection-b',stock_supply_id:'collection-b'}]);
assert.equal(qTwo.orderCount,15);assert.equal(qTwo.physicalDeliveryCount,15);assert.equal(qTwo.remunerableCount,17);assert.equal(qTwo.liquidFee,114);assert.equal(qTwo.totalAdditions,0);
assert.equal(qTwo.cashInHand,qBase.cashInHand,'collection does not synthesize customer cash');

const {collectionCompensationContext}=load('lib/operation/recorded-settlement.ts');
const supplyFixture={id:'collection-a',freight_kind:'motoboy',freight_motoboy_id:fixedCollector.id,freight_posting_id:fixedCollection.id,freight_posted_at:day+'T20:00:00Z',freight_operational_date:day,occurred_at:day+'T19:00:00Z',transport_amount:7,supplier:'Fornecedor sintético'};
const originalReceipt={...frozenQuotaReceipt,source_id:'motoboy:'+fixedCollector.id+':'+day,motoboy_id:fixedCollector.id};
assert.equal(collectionCompensationContext(supplyFixture,fixedCollector,[]).mode,'quota');
assert.equal(collectionCompensationContext(supplyFixture,{...fixedCollector,type:'avulso'},[originalReceipt]).value,'1 serviço na diária','historical receipt wins over new tariff');
assert.equal(collectionCompensationContext(supplyFixture,fixedCollector,[{...originalReceipt,settlement_included_collection_ids:undefined}]).mode,'separate','legacy receipt keeps original addition');
assert.equal(collectionCompensationContext(supplyFixture,fixedCollector,[originalReceipt,{...originalReceipt,id:'duplicate'}]).mode,'unknown');
assert.equal(collectionCompensationContext(supplyFixture,fixedCollector,[{...originalReceipt,settlement_adjustments:[]}]).mode,'unknown');
const ledgerQuota=load('lib/motoboy-ledger.ts').buildMotoboyLedger({motoboy:fixedCollector,routes:[],deliveries:[],expenses:[],stockSupplies:[supplyFixture,supplyFixture,{...supplyFixture,id:'other-driver',freight_motoboy_id:'other'}]});
assert.equal(ledgerQuota.days.length,1);assert.equal(ledgerQuota.days[0].collections.length,1);assert.equal(ledgerQuota.days[0].deliveries.length,0);assert.equal(ledgerQuota.days[0].routes.length,0);
const quotaDispatch=load('lib/operation/stock-freight.ts').pickupDispatchMessage({date:day,supplier:'Fornecedor',motoboyName:'Fixo',amount:7},{driverType:'fixo',fixedQuota:true,includeFee:false});
assert(quotaDispatch.includes('1 serviço na diária contratada'));assert(!quotaDispatch.includes('7,00'));
console.log('Rota 0 cross-surface: historical authority, profile collection-only day, dispatch contract PASS');

assert.equal(collectionCompensationContext({...supplyFixture,occurred_at:'invalid',freight_operational_date:undefined},fixedCollector,[]).mode,'unknown');

const historicalLedger=load('lib/motoboy-ledger.ts').buildMotoboyLedger({motoboy:fixedCollector,routes:[],deliveries:[],expenses:[{...originalReceipt,occurred_at:'2026-12-11T12:00:00Z',operational_date:day}],stockSupplies:[{...supplyFixture,status:'recebido'},{...supplyFixture,id:'pending-collection',status:'solicitado'}]});
assert.equal(historicalLedger.days.length,1,'receipt remains on its operational competence');assert.equal(historicalLedger.days[0].key,day);assert.equal(historicalLedger.receivedCollections.length,1);assert.equal(historicalLedger.days[0].collections.length,2);

const oneParser=load('lib/operation/marketplace-text-parser.ts');
const compactKeeta='Naila\n#2281\n60.00 pago';
const compactResult=oneParser.parseMarketplaceOrders('keeta',compactKeeta)[0];
assert.equal(compactResult.customerName,'Naila');assert.equal(compactResult.orderId,'2281');assert.equal(compactResult.customerCharge,'60,00');assert.equal(compactResult.isPaid,true);assert.equal(compactResult.paymentMethod,null);
const unknownCompact=oneParser.parseUniversalOrders(compactKeeta)[0];assert.equal(unknownCompact.source,'texto');assert.equal(unknownCompact.parsed.customerCharge,'60,00');assert.equal(unknownCompact.parsed.isPaid,true);
assert.equal(oneParser.orderTextOrigin('Pedido: 1234\nTelefone: (34) 99999-9999'),'texto');
assert.equal(oneParser.orderTextOrigin('WhatsApp: (34) 99999-9999'),'texto');
assert.equal(oneParser.orderTextOrigin('2255 75400962'),'ifood');
assert.equal(oneParser.parseMarketplaceOrders('keeta','iFood\n2255 75400962').length,0);
const mixedImport=oneParser.parseUniversalOrders('Keeta\n'+compactKeeta+'\n99Food\nPedido: 123456\nCliente: Maria\nTotal: R$ 55,00');assert.equal(mixedImport.length,2);assert.deepEqual(mixedImport.map(x=>x.source),['keeta','food99']);
const contextualQuality=load('lib/ifood-parser-quality.ts');assert.deepEqual(contextualQuality.orderReviewFields(compactResult,'keeta','external_delivery'),[]);assert(!contextualQuality.orderReviewFields(compactResult,'keeta','delivery').includes('forma de pagamento'),'pago na plataforma dispensa a forma');assert(contextualQuality.orderReviewFields({...compactResult,isPaid:false},'keeta','delivery').includes('forma de pagamento'),'a cobrar ainda pede a forma');assert.deepEqual(contextualQuality.orderReviewFields({...compactResult,paymentReview:true},'keeta','external_delivery'),['forma de pagamento']);assert(contextualQuality.orderReviewFields(compactResult,'keeta','delivery').includes('endereço'));
console.log('ONE PARSER compact Keeta, neutral evidence, mixed segments and contextual review PASS');

const siteDraftAuthority=load('lib/operation/site-inbox-triage.ts');
const siteBaseline=siteDraftAuthority.siteOperationalBaseline({address_string:'Rua A',phone:'',observation:'Portaria'});
assert.deepEqual(siteDraftAuthority.siteOperationalChanges(siteBaseline,{...siteBaseline,address_string:'Rua B'}),{address_string:'Rua B'});assert.deepEqual(siteDraftAuthority.siteOperationalChanges(siteBaseline,siteBaseline),{});assert.equal(siteBaseline.payment_method,undefined);
assert.deepEqual(siteDraftAuthority.siteOperationalChanges(siteBaseline,{...siteBaseline,payment_method:'pix'}),{payment_method:'pix'});

assert.deepEqual(fixedQuota.fixedQuotaCollectionIds(fixedCollector,[{...fixedCollection,amount:0}]),[fixedCollection.id]);
assert.equal(fixedQuota.getMotoboyDayData(fixedCollector,day,quotaRoutes,quotaOrders,[{...fixedCollection,amount:0}]).fee.amount,fixedQuota.getMotoboyDayData(fixedCollector,day,quotaRoutes,quotaOrders,[fixedCollection]).fee.amount);

// A08: commercial participation includes explicit WhatsApp and unknown origin; no denominator loss.
const {commercialOriginChartRows}=load('lib/reports/commercial-origin-chart.ts');
const originRows= commercialOriginChartRows([{label:'Loja',count:2,revenue:30},{label:'WhatsApp',count:3,revenue:45},{label:'Origem não registrada',count:1,revenue:10}]);
assert.deepEqual(originRows,[{origin:'loja',count:2,total:30},{origin:'whatsapp',count:3,total:45},{origin:'unknown',count:1,total:10}]);
assert.equal(originRows.reduce((sum,row)=>sum+row.count,0),6);
assert(fs.readFileSync('app/relatorios/page.tsx','utf8').includes('commercialOriginChartRows(model.origins)'));
assert(fs.readFileSync('components/reports/Charts/OriginChart.tsx','utf8').includes("whatsapp: { name:'WhatsApp'"));

for(const source of [singleWriter,batchWriter])assert(source.includes('membership.apply(state.routes)')&&source.includes('membership.reset()'),'membership receipt only after transaction');
