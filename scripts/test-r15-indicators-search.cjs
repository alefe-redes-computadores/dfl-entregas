/** Muse sobre 2ab7438 (E01 e E05): contadores com universos diferentes sem explicação e a busca do Ligeiro
 * sem achar produto existente, com o termo passando de uma aba para outra. Sem rede. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),resolve=Module._resolveFilename;
Module._resolveFilename=function(r,...a){if(r.startsWith('@/')){const base=path.join(root,r.slice(2));for(const e of ['.ts','.tsx','/index.ts'])if(fs.existsSync(base+e))return base+e;}return resolve.call(this,r,...a);};
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
const lib=p=>require(path.join(root,p)),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const {dayOrderIndicators,dayIndicatorNote}=lib('lib/operation/day-indicators.ts'),{ligeiroAnswer}=lib('lib/operation/ligeiro-answers.ts'),
  {routeMoneySummary}=lib('lib/operation/route-money-summary.ts'),{searchAssistantSnapshotPremium}=lib('lib/operation/assistant-search-premium.ts');
const at='2026-12-27T18:00:00.000Z',day='2026-12-27';
const order=(id,extra)=>({id,order_id:id,customer_name:'Cliente '+id,origin:'loja',created_at:at,completed:false,fulfillment_mode:'delivery',route_id:'r',value:50,customer_charge:50,payment_method:'dinheiro',payment_state:'collect_on_delivery',is_paid:false,...extra});
const fee={redelivery_request:{attempt_id:'t',version:1,status:'confirmed',fee_state:'accepted',fee_cents:1000,requested_at:at},redispatch:{after_attempt_id:'t'}};
const orders=[order('1',fee),order('2',{completed:true,is_paid:true,payment_state:'paid'}),order('3',{operational_dismissed_at:at}),order('4',{developer_test:true}),
  order('5',{source_system:'dfl_site',site_order_status:'cancelado'}),order('6',{return_to_store:{attempt_id:'x',route_id:'r',at,reason:'customer_absent'}})];
const counts=dayOrderIndicators(orders);
assert.deepEqual(counts,{valid:5,completed:1,pending:3,dismissed:1,outsideReports:1});
assert.equal(dayIndicatorNote(counts),'1 retirado da operação · 1 fica fora dos Relatórios');
assert.equal(dayIndicatorNote({dismissed:0,outsideReports:0}),'');
// Início e Relatórios usam a mesma regra de quem conta; o Relatório diz o que ficou de fora.
const {countsInReports}=lib('lib/reports/eligibility.ts'),{reportScopeNote}=lib('lib/reports/scope-note.ts');
assert.equal(countsInReports(order('o',{owner_order_context:'owner_test'})),false);
assert.equal(dayOrderIndicators([order('o',{owner_order_context:'owner_test'})]).outsideReports,1);
const {buildReportModel}=lib('lib/reports/buildReportModel.ts');
const model=buildReportModel({deliveries:[...orders,order('7',{fulfillment_mode:'pickup',route_id:''})],routes:[],customers:[],motoboys:[],stockSupplies:[],ownerUid:'u',periodKey:'all'});
assert.deepEqual(model.metrics.scope,{orders:5,ownDelivery:4,otherDelivery:1,cancelled:1,outside:1});
assert.equal(model.metrics.scope.orders+model.metrics.scope.outside,dayOrderIndicators([...orders,order('7',{})]).valid,'fecha com o Início');
assert.equal(reportScopeNote(model.metrics.scope),'5 pedidos no período: 4 entregas da loja e 1 por plataforma, retirada ou rota interna. Fora da conta: 1 cancelado e 1 de teste ou interno.');
assert.equal(reportScopeNote({orders:3,ownDelivery:3,otherDelivery:0,cancelled:0,outside:0}),'');
assert.ok(read('app/relatorios/page.tsx').includes('data-report-scope'));
// R17-E04: Início diz que é o dia; Relatórios sempre diz quais dias soma.
const {reportRangeText}=lib('lib/reports/scope-note.ts');
assert.equal(reportRangeText('2026-12-22','2026-12-28'),'de 22/12 a 28/12');assert.equal(reportRangeText('2026-12-28','2026-12-28'),'em 28/12');assert.equal(reportRangeText(null,'2026-12-28'),'em todo o histórico');
assert.equal(reportScopeNote({orders:3,ownDelivery:3,otherDelivery:0,cancelled:0,outside:0},'em 28/12'),'3 pedidos em 28/12.');
assert.ok(read('app/relatorios/page.tsx').includes('reportRangeText(')&&read('app/page.tsx').includes("'Pedidos do dia'"));
// Ligeiro e conferência da rota dão o mesmo "a receber" para o mesmo universo.
const sameSet=[orders[0],orders[1],orders[5]];
const routes=[{id:'r',name:'Rota',motoboy_name:'M',status:'aberta',created_at:at}];
const answer=ligeiroAnswer('quanto falta receber',{deliveries:sameSet,routes,dateKey:day});
assert.match(answer.headline,/60,00 em 1 pedido/);
assert.equal(routeMoneySummary(sameSet).toReceiveCents,6000);
assert.match(ligeiroAnswer('quantas rotas abertas',{deliveries:sameSet,routes,dateKey:day}).headline,/contando todos os dias/);
for(const file of ['app/page.tsx'])assert.ok(read(file).includes('dayOrderIndicators(')&&read(file).includes('data-day-scope'),file);
// Produto existente é achado, e a página do Ligeiro usa essa busca sem levar o termo de uma aba à outra.
// A resposta por canal abre o Relatório: teste do proprietário e cadastro excluído não entram.
const channelOrders=[order('c1',{origin:'ifood',date:day}),order('c2',{origin:'ifood',date:day,owner_order_context:'owner_test'}),order('c3',{origin:'ifood',date:day,customer_id:'fora'})];
assert.match(ligeiroAnswer('ifood caiu?',{deliveries:channelOrders,routes:[],customers:[{id:'fora',name:'Amostra',exclude_from_analytics:true}],dateKey:day}).headline,/^1 pedido,/);
const found=searchAssistantSnapshotPremium('fanta',{deliveries:[],customers:[],routes:[],products:[{id:'p1',name:'Fanta Laranja 2L',category:'Bebidas',active:true}]},8);
assert.deepEqual(found.map(item=>item.title),['Fanta Laranja 2L']);
const page=read('app/mais/inteligencia/page.tsx');
assert.ok(page.includes('searchAssistantSnapshotPremium(term')&&page.includes('Encontrado no app'),'Ligeiro busca os registros');
assert.ok(page.includes("const selectView=(next:typeof view)=>{setView(next);setQuery('');}")&&page.includes("setActive(area);setQuery('');setSearch('');"),'termo não vaza entre abas');
console.log('r15 indicadores e busca — OK');
