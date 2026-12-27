/** Muse sobre 2ab7438 (E02): pedidos R$ 152 e partes somando R$ 162. A diferença era a taxa de nova entrega,
 * somada no "a receber" e ausente do total. Aqui a conta precisa fechar em todos os estados. Sem rede. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),resolve=Module._resolveFilename;
Module._resolveFilename=function(r,...a){if(r.startsWith('@/')){const base=path.join(root,r.slice(2));for(const e of ['.ts','.tsx','/index.ts'])if(fs.existsSync(base+e))return base+e;}return resolve.call(this,r,...a);};
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
const {routeMoneySummary}=require(path.join(root,'lib/operation/route-money-summary.ts'));
const at='2026-12-27T18:00:00.000Z';
const base={customer_name:'Cliente',origin:'loja',created_at:at,completed:false,fulfillment_mode:'delivery',route_id:'r'};
const cash=(id,value,extra)=>({...base,id,value,customer_charge:value,payment_method:'dinheiro',payment_state:'collect_on_delivery',is_paid:false,...extra});
const retry=(state='accepted',cents=1000,attempt='t1')=>({redelivery_request:{attempt_id:attempt,version:1,status:'confirmed',fee_state:state,fee_cents:state==='none'?null:cents,requested_at:at},redispatch:{after_attempt_id:attempt}});
const closes=(s,label)=>{
  assert.equal(s.ordersCents+s.feeCents,s.totalCents,label+': pedidos + taxa = total');
  assert.equal(s.toReceiveCents+s.platformCents+s.receivedCents+s.laterCents,s.totalCents,label+': as partes fecham com o total');
  assert.equal(Object.values(s.methods).reduce((a,b)=>a+b,0),s.toReceiveCents,label+': formas somam o a receber');
};
const cases={
  'com taxa':[[cash('a',100,retry()),cash('b',52)],{orders:15200,fee:1000,total:16200,receive:16200}],
  'grátis':[[cash('a',100,retry('none')),cash('b',52)],{orders:15200,fee:0,total:15200,receive:15200}],
  'proposta sem aceite':[[cash('a',100,retry('proposed'))],{orders:10000,fee:0,total:10000,receive:10000}],
  'pedido pago, só a taxa':[[cash('a',100,{...retry(),is_paid:true,payment_state:'paid',payment_method:'pix'})],{orders:10000,fee:1000,total:11000,receive:1000,received:10000}],
  'taxa já recebida':[[cash('a',100,{...retry(),redelivery_fee_receipts:[{attempt_id:'t1',amount_cents:1000,method:'pix',received_at:at}]})],{orders:10000,fee:1000,total:11000,receive:10000,received:1000}],
  'segunda taxa após a primeira paga':[[cash('a',100,{...retry('accepted',1500,'t2'),redelivery_fee_receipts:[{attempt_id:'t1',amount_cents:1000,method:'pix',received_at:at}]})],{orders:10000,fee:2500,total:12500,receive:11500,received:1000}],
  'voltou à loja':[[cash('a',100,{return_to_store:{attempt_id:'t1',route_id:'r',at,reason:'customer_absent'},redelivery_request:retry().redelivery_request})],{orders:10000,receive:0,later:11000}],
  'receber depois':[[cash('a',100,{deferred_payment:{actor_uid:'u',at},payment_state:'pending'})],{orders:10000,receive:0,later:10000}],
};
for(const [label,[route,want]] of Object.entries(cases)){
  const s=routeMoneySummary(route);
  closes(s,label);
  assert.equal(s.ordersCents,want.orders,label);
  if(want.fee!==undefined)assert.equal(s.feeCents,want.fee,label);
  if(want.total!==undefined)assert.equal(s.totalCents,want.total,label);
  assert.equal(s.toReceiveCents,want.receive,label);
  if(want.received!==undefined)assert.equal(s.receivedCents,want.received,label);
  if(want.later!==undefined)assert.equal(s.laterCents,want.later,label);
}
assert.match(routeMoneySummary(cases['voltou à loja'][0]).rows[0].label,/Voltou à loja/);
assert.match(routeMoneySummary(cases['receber depois'][0]).rows[0].label,/Receber depois/);
// E03: a identidade da nova tentativa acompanha o pedido nas telas, sem aparecer em quem voltou outra vez.
const {retryAttemptLabel}=require(path.join(root,'lib/delivery-attempts.ts'));
assert.equal(retryAttemptLabel({redispatch:{after_attempt_id:'t1'},delivery_attempts:[{}]}),'2ª tentativa');
assert.equal(retryAttemptLabel({redispatch:{after_attempt_id:'t1'},delivery_attempts:[{},{}],return_to_store:{}}),'');
assert.equal(retryAttemptLabel({}),'');
assert.match(routeMoneySummary(cases['com taxa'][0]).rows[0].label,/^2ª tentativa · /);
for(const file of ['app/entregas/details/page.tsx','components/routes/RouteDepartureChecklist.tsx','lib/operation/redelivery-card.ts'])
  assert.ok(fs.readFileSync(path.join(root,file),'utf8').includes('retryAttemptLabel'),file+': mesma identidade');
// Voltou à loja não entra no "a receber" do cartão compartilhado; a taxa da ficha é casada pela tentativa, não pelo valor.
assert.match(fs.readFileSync(path.join(root,'lib/route-share-card.ts'),'utf8'),/!isAwaitingRedelivery\(item\) && hasDirectPaymentPending/);
assert.match(fs.readFileSync(path.join(root,'components/operation/OrderFinanceSummary.tsx'),'utf8'),/item\.attempt_id === delivery\.redelivery_request\?\.attempt_id/);
const panel=fs.readFileSync(path.join(root,'components/routes/RouteMoneyPanel.tsx'),'utf8');
assert.ok(panel.includes('summary.feeCents')&&panel.includes('summary.totalCents')&&panel.includes('summary.laterCents'),'a tela mostra taxa, total e o que fica para depois');
console.log('r15 retry money: a conta da rota fecha — OK');
