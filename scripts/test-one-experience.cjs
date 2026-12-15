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
assert(home.includes('visibleCompletedOrders.slice')&&home.includes('completedStoreOrders.length')&&home.includes("getFulfillmentMode(o)!=='external_delivery'&&deriveDeliveryPaymentState(o)!=='paid'"),'presentation filter never converts platform payments');
assert(review.includes('recordCustomerReview({customerId:customer.id,state,category,reason,relatedDeliveryId:deliveryId||undefined})')&&review.includes('lock.current')&&review.includes('<FilterSheet')&&!review.includes('<details'),'review transaction and lock preserved; shared dialog');
assert(order.includes('!delivery.completed && !cancelled')&&order.includes('Desfazer conclusão')&&order.includes('disabled={isCompleting || routeIsClosed}'),'completed status not in route; reverse guard preserved');
assert(!comm.includes('Não aferido nesta ficha')&&comm.includes('orderConsent(delivery)')&&comm.includes('OrderContactCorrectionSheet'),'contextual communication without invented evidence');
const stats={files:files.length,inventoryFiles:inventory.length,findings:inventory.reduce((sum,r)=>sum+r.findings.length,0)};
console.log('ONE_EXPERIENCE_STATIC_INVENTORY',JSON.stringify(stats));
console.log(JSON.stringify(inventory));
console.log('ONE_EXPERIENCE_STATIC_PASS — JSX syntax and presentation contracts; not visual or physical certification');
