// Synthetic-only reproduction of the R23 mixed denominators, percentage
// distribution, and directed local search through the palette's pure inputs.
const a=require('node:assert/strict'),load=require('./helpers/load-ts.cjs');
const {buildReportModel}=load('lib/reports/buildReportModel.ts');
const {allocateWholePercentages}=load('lib/reports/percentage-allocation.ts');
const {commercialOriginPercentages,groupCommercialOriginRows}=load('lib/reports/commercial-origin-chart.ts');
const {searchAssistantSnapshotPremium,relatedAssistantRecords,visibleAssistantResults,resolveAssistantEnter}=load('lib/operation/assistant-search-premium.ts');
const {ligeiroAnswer}=load('lib/operation/ligeiro-answers.ts');
const {ligeiroAttention}=load('lib/operation/ligeiro-attention.ts');
const {splitOpenRoutes}=load('lib/operation/open-routes.ts');
const at='2026-12-30T18:00:00Z';
const mk=(id,extra={})=>({id,customer_id:'client',customer_name:'Cliente sintético',created_at:at,value:100,payment_method:'pix',fulfillment_mode:'delivery',origin:'loja',completed:true,...extra});
const orders=[...Array.from({length:4},(_,i)=>mk('complete-'+i)),mk('own-open',{completed:false}),
  ...['pickup','counter','external_delivery'].map((mode,i)=>mk('other-'+i,{fulfillment_mode:mode,completed:false})),
  mk('cancel',{order_cancellation:{at}})];
const model=list=>buildReportModel({deliveries:list,routes:[],customers:[],stockSupplies:[],motoboys:[],periodKey:'all',now:new Date(at)});
const m=model(orders).metrics;
a.equal(m.totalDeliveries,5);a.equal(m.completedDeliveries,4);a.equal(m.openOrders,4);
a.equal(m.openDeliveries,1);a.equal(m.closedWithoutCompletionDeliveries,0);
a.deepEqual(m.orderPartition,{completed:4,open:4,closedWithoutCompletion:0});
const closed=model([...orders,mk('dismissed',{completed:false,operational_dismissed_at:at})]).metrics;
a.equal(closed.totalDeliveries,closed.completedDeliveries+closed.openDeliveries+closed.closedWithoutCompletionDeliveries);
const provisional=model([mk('provisional',{exclude_customer_metrics:true})]);
a.equal(provisional.metrics.scope.orders,1);
a.equal(provisional.metrics.totalRevenue,100);
a.equal(provisional.metrics.newCustomerCount,0,'customer exclusion does not remove a commercial sale');
const oldRows=Array.from({length:24},(_,i)=>mk('old-'+i));
const historical=model([...oldRows,mk('cancelled',{order_cancellation:{at}})]);
a.equal(historical.commercialDeliveries.length,24);
a.equal(historical.deliveries.length,25);
a.equal(historical.origins[0].count,historical.commercialDeliveries.filter(d=>d.originLabel===historical.origins[0].key).length);
a.equal(model(orders).logisticsDeliveries.length,5);
a.equal(provisional.customerDeliveries.length,0);
a.equal(historical.metrics.scope.orders,24);a.equal(historical.metrics.scope.cancelled,1);
a.equal(historical.statuses.reduce((n,b)=>n+b.count,0),25,'status includes cancellation separately');
const rows=[{origin:'site',count:1,total:1},{origin:'loja',count:1,total:1},{origin:'ifood',count:4,total:4}];
const pct=commercialOriginPercentages(rows);
a.equal([...pct.values()].reduce((n,v)=>n+v,0),100);
a.equal([...commercialOriginPercentages(rows.slice().reverse())].sort().toString(),[...pct].sort().toString());
const {direct,others}=groupCommercialOriginRows(rows);
a.equal([...direct,...others].reduce((n,row)=>n+pct.get(row.origin),0),100);
a.equal(commercialOriginPercentages([{origin:'site',count:0,total:0}]).get('site'),0);
const paymentPopulation=[{key:'pix',value:4},{key:'unknown',value:4},{key:'cash',value:1}];
const paymentPct=allocateWholePercentages(paymentPopulation);
a.equal([...paymentPct.values()].reduce((sum,p)=>sum+p,0),100);
a.deepEqual([...paymentPct.values()].sort((a,b)=>a-b),[11,44,45]);
a.equal(paymentPct.get('pix')+paymentPct.get('unknown'),89,'visible categories do not acquire the omitted share');
a.equal(allocateWholePercentages([{key:'a',value:0},{key:'b',value:NaN}]).get('a'),0);
a.deepEqual([...allocateWholePercentages([{key:'a',value:0.01},{key:'b',value:0.02},{key:'c',value:0.03}]).values()].sort((a,b)=>a-b),[17,33,50]);
for(let n=1;n<=30;n++){
 const population=Array.from({length:n},(_,i)=>({key:String(i),value:i+1}));
 a.equal([...allocateWholePercentages(population).values()].reduce((sum,v)=>sum+v,0),100);
}

const delivery=mk('site-synthetic-DDABFC5C',{order_id:'site_fixture-DDABFC5C',source_system:'dfl_site',external_order_id:'site_fixture-DDABFC5C',site_order_status:'Finalizado',completed_at:at,operational_completion_source:'dfl_site',route_id:'r-old'});
const snapshot={deliveries:[delivery],customers:[{id:'client',name:'Cliente sintético'}],routes:[{id:'r-old',name:'Rota anterior',motoboy_name:'Entregador sintético',status:'aberta',operational_date:'2026-12-29'}],products:[],motoboys:[]};
const attention=ligeiroAttention({...snapshot,dateKey:'2026-12-30',supplies:[],movements:[]});
a.equal(ligeiroAnswer('DDABFC5C',{...snapshot,dateKey:'2026-12-30',attention}),null);
const matches=searchAssistantSnapshotPremium('DDABFC5C',snapshot);
a.equal(visibleAssistantResults(matches,'all')[0].id,'delivery:'+delivery.id);
a.deepEqual(relatedAssistantRecords('DDABFC5C',matches,snapshot).map(row=>row.id),['customer:client','route:r-old']);
a.match(matches[0].detail,/^Pedido DDABFC5C ·/,'canonical displayed reference, not technical ID');
a.equal(matches[0].score,1800);
const collision={...snapshot,deliveries:[delivery,{...delivery,id:'another',order_id:'site_other-DDABFC5C',external_order_id:'site_other-DDABFC5C'}]};
const ambiguous=searchAssistantSnapshotPremium('DDABFC5C',collision);
a.equal(resolveAssistantEnter('DDABFC5C',ambiguous).state,'choose');
a.deepEqual(relatedAssistantRecords('DDABFC5C',ambiguous,collision),[]);
a.deepEqual(splitOpenRoutes(snapshot.routes,'2026-12-30').earlier.map(r=>r.id),['r-old']);
console.log('R24: 5/4/4 reproduced across universes; 24 + cancelled; 100%; directed DDABFC5C synthetic; previous open route PASS');

const {deliveryReferenceLabel}=load('lib/delivery-presentation.ts');
a.equal(deliveryReferenceLabel(mk('internal-12345678')),'Registro DFL #12345678');
a.equal(deliveryReferenceLabel(mk('internal',{source_system:'dfl_site',external_order_id:'site_abcDDABFC5C'})),'Pedido do Site #DDABFC5C');
