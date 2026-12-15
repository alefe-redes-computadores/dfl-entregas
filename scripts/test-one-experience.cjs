'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
const read=p=>fs.readFileSync(p,'utf8');
const files=[];
function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isDirectory()){if(e.name!=='api')walk(p);}else if(/\.tsx$/.test(p))files.push(p);}}
walk('app');walk('components');
const inventory=[];
for(const file of files){
 const source=ts.createSourceFile(file,read(file),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 assert.equal(source.parseDiagnostics.length,0,file+' JSX parse');
 const findings=[];
 function visit(node){
  if(ts.isJsxOpeningElement(node)||ts.isJsxSelfClosingElement(node)){
   const tag=node.tagName.getText(source);
   const attrs=Object.fromEntries(node.attributes.properties.filter(ts.isJsxAttribute).map(a=>[a.name.getText(source),a.initializer?.getText(source)||'']));
   const kind=tag==='input'?attrs.type:tag;
   if(['summary','details','select','dialog','"checkbox"','"radio"','"date"','"time"','"datetime-local"'].includes(kind)||attrs.role==='"dialog"')findings.push({kind,line:source.getLineAndCharacterOfPosition(node.getStart(source)).line+1});
  }
  if(ts.isCallExpression(node)&&/^(window\.)?(alert|confirm|prompt)$/.test(node.expression.getText(source)))findings.push({kind:'native-dialog-call',line:source.getLineAndCharacterOfPosition(node.getStart(source)).line+1});
  ts.forEachChild(node,visit);
 }
 visit(source);
 if(findings.length)inventory.push({file,findings});
}
const customer=read('app/clientes/page.tsx'),route=read('components/home/RouteAccordion.tsx'),home=read('app/page.tsx'),review=read('components/customers/CustomerReviewPanel.tsx'),order=read('app/entregas/details/page.tsx'),comm=read('components/messaging/OrderCommunicationPanel.tsx');
assert(customer.indexOf('Quem mais pede')<customer.indexOf('renderedCustomers.map'),'ranking before directory');
assert(customer.includes('ranked.slice(0,rankLimit)')&&customer.includes("reportOrderStatus(order)!=='Cancelado'")&&customer.includes('timestampInDateKeyWindow(deliveryOperationalTimestamp(order),start,rankEnd)'),'ranking full universe, no cancelled orders, trusted entry date only');
assert(read('app/relatorios/page.tsx').includes("model.statuses.find(item=>item.key==='Concluído')?.count??0"),'fourth metric uses the same real status bucket as drilldown');
assert(read('app/mais/diagnostico/page.tsx').includes('Informações técnicas do aparelho')&&read('app/mais/diagnostico/page.tsx').includes('localHealth.latestSuccessAt'),'technical disclosure without fake green');
assert(route.includes('visibleStopGroups.map')&&route.includes('pendingStopGroups.length')&&route.includes('group.pending.length===0'),'physical-stop filter uses canonical group; full totals retained');
assert(home.includes('visibleCompletedOrders.slice')&&home.includes('completedStoreOrders.length')&&home.includes('completedOrderProjection(completedStoreOrders,completedOrigin,completedReview')&&home.includes('completedProjection.showOrigins')&&home.includes('Filtrar recebimentos a conferir'),'commercial origin and payment review independent; full universe preserved');
assert(home.includes("'Forma não informada'")&&home.includes("isCard?'Cartão'"),'missing payment method not invented');
function loadPure(file,imports={}){
 const module={exports:{}};
 new Function('module','exports','require',ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(module,module.exports,key=>{assert(Object.hasOwn(imports,key),key);return imports[key]});
 return module.exports;
}
const finance=loadPure('lib/delivery-finance.ts');
const presentation=loadPure('lib/delivery-presentation.ts',{'@/lib/operational-address':{}});
const {completedOrderProjection:project}=loadPure('lib/operation/completed-order-projection.ts',{'@/lib/delivery-presentation':presentation,'@/lib/delivery-finance':finance});
const row=(id,origin,patch={})=>Object.freeze({id,origin,fulfillment_mode:'pickup',completed:true,payment_method:'pix',is_paid:true,...patch});
const orders=Object.freeze([row('wpp','loja',{manual_commercial_channel:'whatsapp',is_paid:false,payment_method:'cartao'}),row('99','food99'),row('keeta','keeta'),row('external','food99',{fulfillment_mode:'external_delivery',payment_method:null,is_paid:false,payment_state:'platform_managed'}),row('site','loja',{source_system:'dfl_site'}),row('unknown',undefined,{is_paid:false,payment_method:null}),row('store','loja')]);
const before=JSON.stringify(orders);
const all=project(orders,'all',false);
assert.equal(all.visible.length,7);assert.equal(all.options.reduce((n,o)=>o.value==='all'?n:n+o.count,0),7);assert.equal(all.reviewCount,2);
assert(!all.options.some(o=>o.value==='ifood'),'absent channels not rendered');
assert.deepEqual(project(orders,'food99',false).visible.map(o=>o.id),['99','external']);
assert.deepEqual(project(orders,'food99',true).visible,[],'platform managed is never pending');
assert.deepEqual(project(orders,'whatsapp',true).visible.map(o=>o.id),['wpp']);
assert.deepEqual(project(orders,'all',true).visible.map(o=>o.id),['wpp','unknown']);
assert.equal(project(orders,'ifood',false).origin,'all','stale unavailable origin falls back');
assert.equal(project([orders[0]],'whatsapp',false).showOrigins,false,'single channel has no redundant tabs');
assert.equal(project([], 'all',false).showOrigins,false);assert.equal(JSON.stringify(orders),before,'projection never mutates data');
assert(review.includes('recordCustomerReview({customerId:customer.id,state,category,reason,relatedDeliveryId:deliveryId||undefined})')&&review.includes('lock.current')&&review.includes('<FilterSheet')&&!review.includes('<details'),'review transaction and lock preserved; shared dialog');
assert(order.includes('!delivery.completed && !cancelled')&&order.includes('Desfazer conclusão')&&order.includes('disabled={isCompleting || routeIsClosed}'),'completed status not in route; reverse guard preserved');
assert(!comm.includes('Não aferido nesta ficha')&&comm.includes('orderConsent(delivery)')&&comm.includes('OrderContactCorrectionSheet'),'contextual communication without invented evidence');
const stats={files:files.length,inventoryFiles:inventory.length,findings:inventory.reduce((sum,r)=>sum+r.findings.length,0)};
console.log('ONE_EXPERIENCE_STATIC_INVENTORY',JSON.stringify(stats));
console.log(JSON.stringify(inventory));
console.log('ONE_EXPERIENCE_STATIC_PASS — JSX syntax and presentation contracts; not visual or physical certification');
