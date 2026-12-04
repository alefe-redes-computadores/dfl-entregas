#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const path = require('node:path');
function load(file, mocks={}) {
  const code = ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  assert.equal(code.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
  const m=new Module(path.resolve(file),module);m.filename=path.resolve(file);m.paths=module.paths;
  const req=m.require.bind(m);m.require=k=>Object.hasOwn(mocks,k)?mocks[k]:req(k);
  m._compile(code.outputText,m.filename);return m.exports;
}
const finance=load('lib/delivery-finance.ts');
const cash=load('lib/route-cash-flow.ts',{'@/lib/delivery-finance':finance,'@/lib/integration/site-order':{isCancelledSiteDelivery:d=>d.site_order_status==='cancelado'}});
const plan=load('lib/route-change-plan.ts',{'@/lib/route-cash-flow':cash,'@/lib/route-stops':{deliveryStopKey:d=>d.stop_group_id||d.id,stopNumberMap:ds=>new Map([...new Set(ds.map(d=>d.stop_group_id||d.id))].map((id,i)=>[id,i+1]))}});
const make=(id,charge,tender,extra={})=>({id,value:charge,customer_charge:charge,change_for:tender,payment_method:'dinheiro',is_paid:false,...extra});
const route=[make('manual',63,100),make('ifood',1.9,5,{value:31.9,origin:'ifood',ifood_id:'test-id'})];
const p=plan.buildRouteChangePlan(route,0,()=>undefined,'initial_fund_only');
assert.deepEqual([p.flow.customerCharges,p.flow.tenderedCash,p.flow.requiredChange,p.flow.plannedCashChange,p.flow.plannedPixChange,p.flow.expectedPhysicalReturn],[64.9,105,40.1,0,40.1,105]);
assert.deepEqual(p.lines.map(l=>[l.delivery.id,l.charge,l.tendered,l.pixChange]),[['manual',63,100,37],['ifood',1.9,5,3.1]]);
assert.equal(cash.routeCashFlow(route,0).expectedPhysicalReturn,101.9,'legacy chronological simulation preserved');
const partial=cash.routeCashFlow(route,20,'initial_fund_only');
assert.deepEqual([partial.plannedCashChange,partial.plannedPixChange,partial.expectedPhysicalReturn],[20,20.1,105]);
assert.equal(cash.routeCashFlow([...route,make('paid',50,100,{is_paid:true}),make('cancel',30,50,{site_order_status:'cancelado'}),make('card',30,50,{payment_method:'cartao'})],0,'initial_fund_only').expectedPhysicalReturn,105);
const split=make('split',15,100,{payment_splits:[{method:'dinheiro',amountCents:190,tenderedCents:500},{method:'pix',amountCents:1310}]});
assert.deepEqual([cash.routeCashFlow([split],0,'initial_fund_only').expectedPhysicalReturn,cash.routeCashFlow([split],0,'initial_fund_only').plannedPixChange],[5,3.1]);
const ui=fs.readFileSync('components/home/RouteCashPulse.tsx','utf8');
assert.equal(ts.createSourceFile('pulse.tsx',ui,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX).parseDiagnostics.length,0);
assert.ok(ui.includes("'initial_fund_only'")&&ui.includes('key={delivery.id}')&&ui.includes('delivery.ifood_id')&&ui.includes("privateMode ? 'R$ •••'"));
console.log('Route cash projection: fixture 105/40.10, identity, split, exclusion, initial fund and legacy simulation OK');
