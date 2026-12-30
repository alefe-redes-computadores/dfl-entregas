/** R16-E04: Início, Ligeiro e Relatórios leem a mesma autoridade em muitos universos, períodos e volumes,
 * não em um único recorte. Cenários pseudoaleatórios reproduzíveis. Sem rede. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),resolve=Module._resolveFilename;
Module._resolveFilename=function(r,...a){if(r.startsWith('@/')){const base=path.join(root,r.slice(2));for(const e of ['.ts','.tsx','/index.ts'])if(fs.existsSync(base+e))return base+e;}return resolve.call(this,r,...a)};
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
const lib=p=>require(path.join(root,p));
const {dayOrderIndicators,outstandingCents}=lib('lib/operation/day-indicators.ts'),{buildReportModel}=lib('lib/reports/buildReportModel.ts'),
  {ligeiroAnswer}=lib('lib/operation/ligeiro-answers.ts'),{ordersForContext,orderOperationalDate}=lib('lib/operation/contextual-orders.ts'),
  {routeMoneySummary}=lib('lib/operation/route-money-summary.ts'),{countsInReports}=lib('lib/reports/eligibility.ts'),
  {excludedFromReports}=lib('lib/operation/report-eligibility.ts'),{isCancelledSiteDelivery}=lib('lib/integration/site-order.ts');

let seed=1;const rand=()=>(seed=(seed*48271)%2147483647)/2147483647,pick=list=>list[Math.floor(rand()*list.length)],chance=p=>rand()<p;
const spDay=offset=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo'}).format(new Date(Date.now()-offset*86400000));
const at=offset=>spDay(offset)+'T15:00:00.000Z';
const customers=[{id:'c',name:'Cliente'},{id:'fora',name:'Amostra',exclude_from_analytics:true}];
let scenarios=0,orderCount=0;
for(let round=0;round<120;round++){
  const routes=Array.from({length:1+Math.floor(rand()*4)},(_,i)=>({id:'r'+i,name:'Rota '+i,motoboy_name:'M',status:pick(['aberta','finalizada']),created_at:at(Math.floor(rand()*16))}));
  const size=pick([0,1,3,12,40,150]);
  const deliveries=Array.from({length:size},(_,i)=>{
    const value=20+Math.floor(rand()*80),mode=pick(['delivery','delivery','delivery','pickup','external_delivery']),completed=chance(.45);
    const paid=chance(.4);
    return {id:'d'+round+'-'+i,order_id:String(i),customer_id:pick(['c','c','c','fora']),customer_name:'C'+i,origin:pick(['loja','ifood','food99','keeta']),
      created_at:at(Math.floor(rand()*16)),completed,fulfillment_mode:mode,route_id:mode==='delivery'&&chance(.6)?pick(routes).id:'',value,customer_charge:value,
      payment_method:'dinheiro',is_paid:paid,payment_state:paid?'paid':'pending',
      ...(chance(.08)?{developer_test:true}:{}),...(chance(.06)?{owner_order_context:'owner_test'}:{}),...(chance(.06)?{exclude_from_reports:true}:{}),
      ...(!completed&&chance(.1)?{operational_dismissed_at:at(0)}:{}),...(chance(.07)?{source_system:'dfl_site',site_order_status:'cancelado'}:{})};
  });
  const routeMap=new Map(routes.map(r=>[r.id,r])),byId=new Map(customers.map(c=>[c.id,c]));
  const model=(periodKey,customRange)=>buildReportModel({deliveries,routes,customers,motoboys:[],stockSupplies:[],ownerUid:'u',periodKey,customRange});
  // Cada um dos últimos 16 dias: o que o Início conta é exatamente o que o Relatório do dia conta ou declara fora.
  let summed=0;
  for(let offset=0;offset<16;offset++){
    const day=spDay(offset),context=ordersForContext(deliveries,routeMap,day),home=dayOrderIndicators(context,customers);
    const metrics=model('custom',{startKey:day,endKey:day}).metrics;
    const scope=metrics.scope;
    assert.equal(metrics.completedDeliveries+metrics.openDeliveries+metrics.closedWithoutCompletionDeliveries,scope.ownDelivery,'logística DFL fecha');
    assert.equal(metrics.orderPartition.completed+metrics.orderPartition.open+metrics.orderPartition.closedWithoutCompletion,scope.orders,'comercial fecha');
    assert.equal(metrics.openOrders,metrics.orderPartition.open);
    assert.equal(scope.orders+scope.outside,home.valid,`rodada ${round} dia ${day}: universo`);
    assert.equal(scope.outside,home.outsideReports,`rodada ${round} dia ${day}: fora dos relatórios`);
    assert.equal(home.pending+home.completed+home.dismissed,home.valid,`rodada ${round} dia ${day}: estados fecham`);
    summed+=scope.orders;
    // Ligeiro "falta receber" = conferência de rota sobre o mesmo recorte.
    const eligible=context.filter(d=>!isCancelledSiteDelivery(d)&&!excludedFromReports(d));
    const expected=routeMoneySummary(eligible).toReceiveCents,answer=ligeiroAnswer('quanto falta receber',{deliveries,routes,customers,dateKey:day});
    assert.equal(eligible.reduce((s,d)=>s+outstandingCents(d),0),expected,`rodada ${round} dia ${day}: a receber`);
    if(expected)assert.ok(answer.headline.replace(/\u00a0/g,' ').startsWith((expected/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}).replace(/\u00a0/g,' ')),answer.headline);
    else assert.match(answer.headline,/^Nada a receber/);
    scenarios++;
  }
  // Período é a soma dos dias: sem pedido contado duas vezes nem perdido.
  assert.equal(model('custom',{startKey:spDay(15),endKey:spDay(0)}).metrics.scope.orders,summed,`rodada ${round}: soma dos dias`);
  // Canal nos últimos 7 dias: Ligeiro diz o mesmo número que a regra dos Relatórios no período.
  for(const [word,origin] of [['ifood','ifood'],['99food','food99'],['keeta','keeta'],['loja','loja']]){
    const expected=deliveries.filter(d=>d.origin===origin&&!isCancelledSiteDelivery(d)&&countsInReports(d,byId.get(d.customer_id))&&orderOperationalDate(d,routeMap)>=spDay(6)&&orderOperationalDate(d,routeMap)<=spDay(0)).length;
    const answer=ligeiroAnswer(word+' caiu?',{deliveries,routes,customers,dateKey:spDay(0)});
    assert.equal(Number(answer.headline.match(/^(\d+) pedido/)[1]),expected,`rodada ${round} ${word}`);
  }
  orderCount+=size;
}
console.log(`r16 autoridade dos contadores — OK (${scenarios} recortes de dia, ${orderCount} pedidos)`);
