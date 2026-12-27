/** P0-04 (parecer do Muse sobre a B762): pago pela plataforma nunca vira cobrança. Total 110, receber 60. Sem rede. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),resolve=Module._resolveFilename;
Module._resolveFilename=function(r,...a){if(r.startsWith('@/')){const base=path.join(root,r.slice(2));for(const e of ['.ts','.tsx','/index.ts'])if(fs.existsSync(base+e))return base+e;}return resolve.call(this,r,...a);};
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
const lib=p=>require(path.join(root,p));
const finance=lib('lib/delivery-finance.ts'),{routeOutstandingPayment}=lib('lib/operation/routeCollection.ts'),{summarizeStopFinance}=lib('lib/delivery-stop-finance.ts'),
  {routeCashFlow}=lib('lib/route-cash-flow.ts'),{driverCollectionInstruction}=lib('lib/whatsapp.ts'),{deliveryCashCollected}=lib('lib/motoboy-analytics.ts');
const base={customer_name:'Cliente',origin:'ifood',created_at:'2026-12-26T18:00:00.000Z',completed:false,fulfillment_mode:'delivery',route_id:'r'};
const paidOnPlatform=extra=>({...base,id:'1042',order_id:'1042',value:50,customer_charge:50,...finance.platformEncoding('delivery',true),...extra});
const collect={...base,id:'1043',order_id:'1043',value:60,customer_charge:60,payment_method:'dinheiro',payment_state:'collect_on_delivery',is_paid:false};
// Formas como o mesmo fato pode ter sido gravado: canônica, com forma informada, sem estado e da loja com "pago".
for(const paid of [paidOnPlatform(),paidOnPlatform({payment_method:'dinheiro'}),paidOnPlatform({payment_state:undefined,payment_method:null}),paidOnPlatform({change_for:100})]){
  const route=[paid,collect];
  const toReceive=route.map(routeOutstandingPayment).filter(x=>x.pending).reduce((sum,x)=>sum+Math.round(x.amount*100),0);
  assert.equal(toReceive,6000,'rota: receber R$ 60,00');
  const stop=summarizeStopFinance(route);
  assert.deepEqual([stop.customerTotal,stop.collectTotal,stop.pixPendingTotal],[110,60,0],'parada: total 110, cobrar 60');
  assert.deepEqual(routeCashFlow(route).cashOrders.map(x=>x.delivery.id),['1043'],'dinheiro físico só do pedido a cobrar');
  assert.equal(deliveryCashCollected(paid),0,'acerto não atribui dinheiro ao pedido da plataforma');
  assert.doesNotMatch(driverCollectionInstruction(paid),/(?<!não )cobrar|troco|dinheiro|maquininha|pix/i,'mensagem ao motoboy sem instrução de cobrança');
}
// Taxa de nova entrega aceita é da loja e continua a receber, separada do pedido.
const fee=paidOnPlatform({redelivery_request:{attempt_id:'t',version:1,status:'confirmed',fee_state:'accepted',fee_cents:500,requested_at:base.created_at},return_to_store:null});
assert.ok([0,5].includes(routeOutstandingPayment(fee).amount),'nunca o valor do pedido');
// A tela da rota conta a mesma história: 110 em pedidos, 50 sem cobrança, 60 a receber.
const summary=lib('lib/operation/route-money-summary.ts').routeMoneySummary([paidOnPlatform(),collect]);
assert.deepEqual([summary.ordersCents,summary.prepaidCents,summary.toReceiveCents,summary.methods],[11000,5000,6000,{cash:6000}]);
assert.match(summary.rows[0].label,/plataforma · não cobrar$/);
assert.deepEqual([summary.platformCents,summary.receivedCents],[5000,0],'pago pela plataforma não se confunde com recebido pela loja');
for(const file of ['components/routes/RouteDepartureChecklist.tsx','components/home/RouteAccordion.tsx'])
  assert.ok(fs.readFileSync(path.join(root,file),'utf8').includes('routeMoneySummary('),file+': mesma autoridade financeira');
assert.ok(fs.readFileSync(path.join(root,'app/rotas/details/page.tsx'),'utf8').includes('<RouteMoneyPanel deliveries={deliveries}'));
// Cartão do pedido e Início não podem cair em "Dinheiro"/"pendente" para a plataforma.
const card=fs.readFileSync(path.join(root,'components/home/DeliveryCard.tsx'),'utf8');
assert.ok(card.includes("paymentState === 'platform_managed' ? (")&&card.includes("itemPayment === 'platform_managed' ? platformPaymentLabel(item)")&&card.includes('Não cobrar do cliente'));
assert.ok(fs.readFileSync(path.join(root,'app/page.tsx'),'utf8').includes('isPlatformManagedPayment(order)?platformPaymentLabel(order):order.completed'));
// Da importação à rota: "pago" vindo da plataforma é classificado como pago por ela, sem forma inventada.
const {parseUniversalOrders}=lib('lib/operation/marketplace-text-parser.ts');
for(const text of ['#1042 12345678\nAna Souza\nRua A, 10\nTotal R$ 50,00\nPago pelo app','Keeta\nPedido #1042\nCliente: Ana Souza\nTotal R$ 50,00\nPago pela plataforma','99Food\nPedido 654321\nAna Souza\nTotal R$ 50,00\nPago online']){
  const [d]=parseUniversalOrders(text);
  assert.ok(finance.platformPrepaidEvidence(d.source,d.parsed)&&!d.parsed.paymentMethod,text);
}
console.log('P0 Muse: pedido pago pela plataforma nunca gera cobrança; rota 110 recebe 60.');
