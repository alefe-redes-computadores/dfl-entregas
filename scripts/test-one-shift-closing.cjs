#!/usr/bin/env node
/* L15 — passos antes dos acertos, em ordem de dependência e só quando existem. */
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const m={exports:{}};
new Function('require','module','exports',ts.transpileModule(fs.readFileSync('lib/operation/shift-closing.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(
  name=>name.endsWith('delivery-mode')?{isDeliveryFulfillment:d=>d.fulfillment!=='pickup'}:{isCancelledSiteDelivery:d=>d.site_order_status==='cancelled'},m,m.exports);
const steps=(dayOrders,dayRoutes=[],unconfirmedWrites=0)=>m.exports.shiftClosingSteps({dayOrders,dayRoutes,knownRouteIds:new Set(['r1']),unconfirmedWrites});
assert.deepEqual(steps([{route_id:'r1'},{completed:true},{fulfillment:'pickup'},{operational_dismissed_at:'x'},{site_order_status:'cancelled'},{return_to_store:true},{developer_test:true}],[{status:'fechada'}]),[]);
const all=steps([{route_id:''},{route_id:'sumiu'}],[{status:'aberta'}],1);
assert.deepEqual(all.map(s=>s.id),['orders','routes','writes']);
assert.deepEqual(all.map(s=>s.title),['2 pedidos sem rota','1 rota ainda aberta','1 registro sem confirmação']);
assert.deepEqual(m.exports.shiftClosingSteps({dayOrders:[],dayRoutes:[],knownRouteIds:new Set(),unconfirmedWrites:0,serverQueuePending:true}).map(s=>s.id),['writes']);
console.log('ONE shift closing PASS');
