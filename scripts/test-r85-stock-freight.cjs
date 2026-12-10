const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const vm=require('node:vm');
const day='2026-11-29',now=day+'T18:00:00.000Z';
const dateKey=value=>new Date(value).toISOString().slice(0,10);
function load(source,globals={}){
 const out={exports:{}};
 vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:out,exports:out.exports,require:name=>{if(name==='@/lib/operational-time')return {dateKey};throw Error(name);},...globals});
 return out.exports;
}
const freight=load(fs.readFileSync('lib/operation/stock-freight.ts','utf8'));
const purchaseAuthority=load(fs.readFileSync('lib/operation/purchase-draft-authority.ts','utf8'));
const {syncOwnerStillCurrent}=load(fs.readFileSync('lib/operation/snapshot-sync-safety.ts','utf8'));
let currentUid='owner-fixture';
const {planPurchaseFreight,stockPurchaseAccountingTotal,pickupRouteProjection,assertPostedFreightUnchanged,assertFreightIncluded}=freight;
const driver={id:'driver-1',name:'Teste',active:true,settlement_required:true};
const base={id:'purchase-1',supplier_id:'supplier-1',supplier:'Fornecedor teste',occurred_at:now,updated_at:now,products_amount:100,transport_amount:25,other_costs:0,total_amount:125,status:'solicitado',freight_kind:'motoboy',freight_motoboy_id:driver.id};
const pending=planPurchaseFreight(base,driver,now);
assert(!pending.adjustment&&!pending.expense);
assert.equal(pickupRouteProjection(pending.supply).received,false);
const collection=pickupRouteProjection(pending.supply);
assert.equal(collection.status,'solicitado');
const orderText=freight.pickupDispatchMessage(collection,{address:'Rua Teste, 123',mapsUrl:'https://www.google.com/maps/search/?api=1&query=Teste'});
assert.match(orderText,/ORDEM DE COLETA/);assert.match(orderText,/Fornecedor teste/);assert.match(orderText,/Rua Teste, 123/);assert.match(orderText,/25,00/);assert.match(orderText,/29\/11\/2026/);assert(!/cobrar|pedido #|pago/i.test(orderText));
assert.match(freight.pickupDispatchMessage(collection,{}),/Destino a confirmar/);
assert(!freight.pickupDispatchMessage(collection,{}).includes('https://'));
const collectionUI=fs.readFileSync('components/stock-supplies/StockPickupRoutes.tsx','utf8');
assert(collectionUI.includes('rows.filter(row=>!row.received)')&&collectionUI.includes('rows.filter(row=>row.received)'));
const shareUI=fs.readFileSync('components/stock-supplies/StockCollectionShareActions.tsx','utf8');
assert(shareUI.includes('!row.received&&!row.posted')&&shareUI.includes('Share.share')&&shareUI.includes('navigator.clipboard.writeText'));
assert(collectionUI.includes('Ver detalhes da coleta')&&collectionUI.includes('Conferir recebimento')&&shareUI.includes('Copiar rota')&&shareUI.includes('Corrigir coleta'));
assert(!collectionUI.includes('Consultar ou corrigir coleta')&&!shareUI.includes('updateStockSupply')&&!shareUI.includes('addDelivery'));
const optionalText=freight.pickupDispatchMessage(collection,{address:'Rua Teste, 123',items:[{name:'Pão sintético',quantity:2,unit:'un'}],observation:'Retirar no balcão'});
assert.match(optionalText,/Pão sintético/);assert.match(optionalText,/Retirar no balcão/);assert(!orderText.includes('Retirar no balcão'));
assert.throws(()=>freight.pickupHistoryMessage(collection,{}),/ainda não/);
assert(!collectionUI.includes('updateStockSupply')&&!collectionUI.includes('addDelivery'));
assert(fs.readFileSync('app/page.tsx','utf8').includes(') : pickupRows.length===0 ? ('));
const received=planPurchaseFreight({...pending.supply,status:'recebido'},driver,now);
assert.equal(received.adjustment.amount,25);
assert.equal(received.adjustment.direction,'addition');
assert.equal(received.adjustment.stock_supply_id,base.id);
assert.equal(received.adjustment.id,freight.freightPostingId(base.id));
assert(!received.expense);
const historical=freight.pickupHistoryMessage(pickupRouteProjection(received.supply),{address:'Rua Teste, 123'});
assert.match(historical,/não é uma nova ordem/);assert(!/25,00|Pagar ao fornecedor|Retirar a compra/.test(historical));
assert.equal(stockPurchaseAccountingTotal(received.supply),125);
assert(!planPurchaseFreight(received.supply,driver,now).adjustment);
assert.throws(()=>assertPostedFreightUnchanged(received.supply,{...received.supply,transport_amount:30,total_amount:130}),/Frete já lançado/);
assert.throws(()=>assertPostedFreightUnchanged(received.supply,{...received.supply,status:'solicitado'}),/Frete já lançado/);
assert.throws(()=>planPurchaseFreight({...base,total_amount:124},driver,now),/total/);
assert.throws(()=>planPurchaseFreight(base,{...driver,active:false},now),/ativo/);
assert.throws(()=>planPurchaseFreight({...base,supplier_id:''},driver,now),/fornecedor/);
assert.throws(()=>planPurchaseFreight({...base,transport_amount:0,total_amount:100},driver,now),/valor/);
assert.throws(()=>assertFreightIncluded([received.adjustment.id],new Set()),/coleta/);
assertFreightIncluded([received.adjustment.id],new Set([received.adjustment.id]));
const uber=planPurchaseFreight({...base,freight_kind:'uber',status:'recebido'},undefined,now);
assert.equal(uber.expense.amount,25);
assert.equal(uber.expense.source_id,'purchase-freight:'+base.id);
assert(!uber.adjustment);
assert.equal(stockPurchaseAccountingTotal(uber.supply)+uber.expense.amount,125);
assert.equal(pickupRouteProjection(uber.supply),null);
assert.equal(stockPurchaseAccountingTotal({...base,freight_kind:'legacy'}),125);
// Execute the actual transaction helper with read-before-write and atomic rollback semantics.
const store=fs.readFileSync('store/useAppStore.ts','utf8');
const fragment=store.slice(store.indexOf('type FreightPendingIndex='),store.indexOf('const stockWriteConnectionError'));
assert(fragment.includes('async function commitPurchaseFreight'));
let docs=new Map([['motoboys/'+driver.id,driver]]);
let failCommit=false;
const snap=(id,obj)=>({id:id.split('/').at(-1),exists:()=>obj!==undefined,data:()=>obj});
const json=value=>JSON.parse(JSON.stringify(value));
const helpers=load(fragment+'\nexport {commitPurchaseFreight,deleteUnpostedStockSupply,commitLinkedUberCorrection};',{
 ...freight,...purchaseAuthority,syncOwnerStillCurrent,useAppStore:{getState:()=>({user:{uid:currentUid}})},dateKey,db:{},doc:(_,collection,id)=>collection+'/'+id,collection:(_,name)=>name,
 where:(_,op,value)=>value,query:(name,value)=>({name,value}),
 getDocs:async q=>({empty:![...docs.entries()].some(([key,value])=>key.startsWith(q.name+'/')&&value.source_id===q.value)}),
 settlementDocumentId:id=>id,sanitizeForFirebase:json,
 runTransaction:async(_,fn)=>{
   const draft=new Map(docs);let wrote=false;
   const tx={get:async key=>{assert(!wrote,'Firestore read after write');return snap(key,draft.get(key));},
     set:(key,value)=>{wrote=true;draft.set(key,json(value));},
     update:(key,value)=>{wrote=true;assert(draft.has(key));draft.set(key,{...draft.get(key),...json(value)});},delete:key=>{wrote=true;draft.delete(key);}};
   const result=await fn(tx);if(failCommit)throw Error('simulated rollback');docs=draft;return result;
 }
});
const transactionHelper=(next,previous)=>helpers.commitPurchaseFreight(next,previous,{uid:'owner-fixture'});
(async()=>{
 const started=await transactionHelper(base,undefined);
 assert.equal(docs.size,2);
 const replay=await transactionHelper(base,undefined);
 assert.equal(replay.supply.id,base.id);assert.equal(docs.size,2);
 currentUid='other-fixture';await assert.rejects(()=>transactionHelper({...base,id:'switched-account'},undefined),/conta mudou/);assert.equal(docs.size,2);currentUid='owner-fixture';
 assert.equal(docs.get('motoboys/'+driver.id).freight_pending_by_date[day][0],freight.freightPostingId(base.id));
 assert.throws(()=>assertFreightIncluded(docs.get('motoboys/'+driver.id).freight_pending_by_date[day],new Set()),/coleta/);
 const cancellable=await transactionHelper({...base,id:'cancel-me'},undefined);
 await helpers.deleteUnpostedStockSupply(cancellable.supply.id);
 assert.equal(docs.size,2);
 assert.deepEqual(docs.get('motoboys/'+driver.id).freight_pending_by_date[day],[freight.freightPostingId(base.id)]);
 failCommit=true;
 await assert.rejects(()=>transactionHelper({...started.supply,status:'recebido'},started.supply),/rollback/);
 assert.equal(docs.size,2);
 failCommit=false;
 const final=await transactionHelper({...started.supply,status:'recebido'},started.supply);
 assert.equal(docs.size,3);
 assert.equal(docs.get('motoboy_adjustments/'+final.adjustment.id).amount,25);
 assert.equal(docs.get('motoboys/'+driver.id).freight_pending_by_date[day][0],final.adjustment.id);
 await assert.rejects(()=>transactionHelper(base,undefined),/dados diferentes/);
 await assert.rejects(()=>transactionHelper({...final.supply,transport_amount:30,total_amount:130},final.supply),/Frete já lançado/);
 docs.set('operational_expenses/closed',{source_id:'motoboy:'+driver.id+':'+day});
 const replayClosed=await transactionHelper({...started.supply,status:'recebido'},undefined);
 assert.equal(replayClosed.supply.id,final.supply.id);assert.equal(replayClosed.adjustment,undefined);
 await assert.rejects(()=>transactionHelper({...base,id:'another',status:'recebido'},undefined),/acerto/);
 await assert.rejects(()=>transactionHelper({...base,id:'future-closed'},undefined),/acerto/);
 const paid=await transactionHelper({...base,id:'uber-2',freight_kind:'uber',status:'recebido'},undefined);
 assert.equal(docs.get('operational_expenses/'+paid.expense.id).amount,25);
 assert.equal(stockPurchaseAccountingTotal(paid.supply)+paid.expense.amount,125);
 const correction={expectedUpdatedAt:paid.expense.updated_at,amount:30,reason:'Recibo final'};
 const actor={uid:'owner-fixture',name:'Operador teste'};
 failCommit=true;
 await assert.rejects(()=>helpers.commitLinkedUberCorrection(paid.expense.id,correction,actor),/rollback/);
 assert.equal(docs.get('operational_expenses/'+paid.expense.id).amount,25);
 assert.equal(docs.get('stock_supplies/'+paid.supply.id).transport_amount,25);
 failCommit=false;
 docs.set('stock_supplies/'+paid.supply.id,{...docs.get('stock_supplies/'+paid.supply.id),stock_integrated_at:now,items:[{id:'item',quantity:2,unit_price:50}]});
 const corrected=await helpers.commitLinkedUberCorrection(paid.expense.id,correction,actor);
 assert.equal(corrected.expense.amount,30);assert.equal(corrected.supply.total_amount,130);
 assert.equal(stockPurchaseAccountingTotal(corrected.supply),100);assert.equal(corrected.supply.stock_integrated_at,now);
 assert.equal(corrected.supply.items[0].unit_price,50);
 assert.equal(corrected.expense.freight_corrections[0].previous_amount,25);
 assert.equal(corrected.expense.freight_corrections[0].reason,'Recibo final');
 await assert.rejects(()=>helpers.commitLinkedUberCorrection(paid.expense.id,{...correction,amount:35},actor),/alterada/);
 await assert.rejects(()=>helpers.commitLinkedUberCorrection(paid.expense.id,{...correction,expectedUpdatedAt:corrected.expense.updated_at,amount:35.001},actor),/casas decimais/);
 assert(![...docs.keys()].some(key=>/^(routes|deliveries)\//.test(key)));
 console.log('R85 freight: collection authority, transaction rollback, adjustment, Uber accounting and duplicate protection passed');
})().catch(error=>{console.error(error);process.exitCode=1;});
