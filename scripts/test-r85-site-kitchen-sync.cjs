/** R85: canonical Site identity, kitchen/pickup routing, tracking and no cross-source leak. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const read=p=>fs.readFileSync(p,'utf8');
const source=read('lib/integration/site-order.ts');
const start=source.indexOf('const safeIdPart =');
const end=source.indexOf('\n}',source.indexOf('export function isSiteDeliveryId('))+2;
assert.ok(start>=0&&end>start);
const code=ts.transpileModule(source.slice(start,end),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const m={exports:{}};new Function('module','exports',code)(m,m.exports);
const {siteDeliveryId,isSiteDeliveryId}=m.exports;
for(const id of ['test-site-order-001','site_'+'a'.repeat(40),'order with space','id/with/path','id%20literal']){
 const key=siteDeliveryId(id);assert.ok(isSiteDeliveryId(key),key);
}
for(const id of ['',null,'dfl-12345678-1234-1234','site-order-v1__','site-order-v1__%','site-order-v1__%20','site-order-v1__a/b','site-order-v1__'+'a'.repeat(1400)])assert.equal(isSiteDeliveryId(id),false,String(id).slice(0,50));
const client=read('lib/integration/client/r76KitchenKick.ts');
assert.equal((client.match(/if\(!isSiteDeliveryId\(deliveryId\)\)/g)||[]).length,2,'both Site kicks use imported identity');
assert.match(client,/kickR76KitchenStage[\s\S]+?\^dfl-/,'manual path retains native ID guard');
for(const p of ['app/api/integration/site-kitchen-sync/route.ts','app/api/integration/site-pickup-sync/route.ts']){
 const r=read(p);assert.match(r,/isSiteDeliveryId\(/);assert.match(r,/siteDeliveryId\(/);assert.match(r,/verifyIdToken/);assert.match(r,/isSuperadminUid/);
}
const detail=read('app/entregas/details/page.tsx');
assert.ok(!detail.includes("(delivery.source_system !== 'dfl_site' || mode === 'delivery') &&"),'Site pickup preparation available');
assert.match(detail,/kickSiteKitchenStage\(delivery.id,step\)/);
for(const path of ['app/entregas/page.tsx','app/entregas/details/page.tsx'])assert.match(read(path),/: fulfillmentOperationalLabel\(delivery\)/,'canonical mode '+path);
const auto=read('lib/tracking/manualTrackingAuto.ts'),pickup=read('app/api/integration/manual-pickup/route.ts');
assert.match(auto,/planManualPickup\(/);assert.match(auto,/manualPickupRecipientAccess\(process.env,plan.phone\)/);
assert.match(pickup,/body.action==='created' && output.status==='queued'/);assert.match(pickup,/sendManualTrackingInitial\(body.deliveryId,ownerUid\)/);
const parserSource=read('lib/ifood-order-parser.ts');
const parserCode=ts.transpileModule(parserSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const parserModule={exports:{}};
new Function('require','module','exports',parserCode)(id=>{assert.equal(id,'@/lib/operational-address');return {canonicalizeOperationalAddress:()=>{throw Error('unexpected address in cash fixture')}}},parserModule,parserModule.exports);
const parse=parserModule.exports.parseIfoodOrderText;
for(const [input,charge,tender] of [['50 (troco para 100)','50,00','100,00'],['50 (troco pra 100)','50,00','100,00'],['50 troco 10','50,00','60,00'],['27 troco p/ 30','27,00','30,00']]){
 const result=parse(input);assert.equal(result.customerCharge,charge,input);assert.equal(result.changeFor,tender,input);assert.equal(result.paymentMethod,'dinheiro',input);
}
const invalid=parse('50 (troco pra 10)');assert.equal(invalid.customerCharge,'50,00');assert.equal(invalid.changeFor,'');assert.equal(invalid.cashChangeReview,true);
console.log('R85 Site kitchen/pickup identity, tracking and cash parser contracts OK; no external services.');

const navSource=ts.transpileModule(read('lib/native/navigation.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const navModule={exports:{}};
new Function('module','exports',navSource)(navModule,navModule.exports);
const {nativeBackTarget,operationalBackTarget,withOperationalReturnTo}=navModule.exports;
const order=withOperationalReturnTo('/entregas/details?id=pedido1','/');
assert.equal(nativeBackTarget('/entregas/details',order.split('?')[1]),'/');
const customer=withOperationalReturnTo('/clientes/details?id=cliente1',order);
assert.equal(operationalBackTarget('/clientes/details',customer.split('?')[1]),order);
const metric=withOperationalReturnTo('/entregas?customer=cliente1&allDates=1&customerMetrics=1',customer);
assert.equal(nativeBackTarget('/entregas',metric.split('?')[1]),customer);
const filteredOrder=withOperationalReturnTo('/entregas/details?id=pedido2','/entregas?date=2026-11-29&customer=cliente1&customerMetrics=1&q=private');
assert.equal(nativeBackTarget('/entregas/details',filteredOrder.split('?')[1]),'/entregas?date=2026-11-29&customer=cliente1&customerMetrics=1');
for(const bad of ['//outside.test','/\\outside.test','https://outside.test','/api/admin','/entregas/details?id=pedido1','/clientes#secret']){
 assert.equal(operationalBackTarget('/entregas/details',new URLSearchParams({id:'pedido1',returnTo:bad}).toString()),null,bad);
}
assert.equal(nativeBackTarget('/entregas/details','id=pedido1&date=2026-11-29'),'/entregas?date=2026-11-29');
assert.match(read('app/clientes/details/page.tsx'),/customerMetrics=1/);
assert.match(read('app/entregas/page.tsx'),/getCustomerStats\(selectedCustomer, deliveries,customers\)\.deliveries/);
console.log('R85 relational navigation and exact metric population OK.');

for(const origin of ['/','/entregas?date=2026-11-29&motoboy=driver-1&status=pendentes','/rotas/details?id=route-1&date=2026-11-29','/abastecimentos/detalhes?id=supply-1','/estoque?filter=baixo','/loja/caixa-de-entrada?aba=site']){
 const href=withOperationalReturnTo('/entregas/nova',origin);assert.equal(nativeBackTarget('/entregas/nova',href.split('?')[1]),origin);
}

{
 const mirror={exports:{}};
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','module','exports',js)(id=>id==='@/lib/operation/order-composition'?require('./helpers/region.cjs')[id]:({}),mirror,mirror.exports);
 const snapshot=mirror.exports.commercialSnapshotFromSite;
 for(const tipoEntrega of ['pickup','delivery']){
   const order={tipoEntrega,itens:[{name:'Lanche',quantity:1,unitPrice:12,observation:'Sem cebola'}],observacao:'  Separar em duas sacolas  '};
   const result=snapshot(order);
   assert.equal(result.order_note,'Separar em duas sacolas');
   assert.equal(result.items[0].observation,'Sem cebola');
   for(const observacao of [null,undefined,'  ',{}]) assert.equal(snapshot({...order,observacao}).order_note,undefined);
 }
 console.log('VI Site order notes: pickup, delivery, separate item notes, legacy and invalid inputs PASS');
}
