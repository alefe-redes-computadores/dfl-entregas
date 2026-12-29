// Integridade em retentativas: estoque só na conclusão e sem duplicar; remuneração por visita física; caixa só do que foi entregue.
const fs=require('fs'),path=require('path'),assert=require('assert'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),cache={};
function load(file){if(cache[file])return cache[file].exports;const m={exports:{}};cache[file]=m;
  const out=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:1,target:9,esModuleInterop:true}}).outputText;
  new Function('require','module','exports',out)(id=>{if(id==='server-only')return {};
    const base=id.startsWith('@/')?path.join(root,id.slice(2)):id.startsWith('.')?path.join(path.dirname(file),id):null;
    if(!base)return require(id);return load(fs.existsSync(base+'.ts')?base+'.ts':path.join(base,'index.ts'));},m,m.exports);return m.exports;}
const {planBeverageAutoDeductions}=load(path.join(root,'lib/stock-beverage-auto.ts'));
const {getMotoboyDayData}=load(path.join(root,'lib/motoboy-analytics.ts'));
const day='2026-12-23',at=h=>`${day}T${h}:00:00.000Z`;
const products=[{id:'coca',name:'Coca-Cola 2L',unit:'un',active:true,current_stock:10}];
const attempt={id:'t1',reason:'customer_absent',at:at('15'),route_id:'r1',operational_date:day,motoboy_id:'m1',physical_visit_confirmed:true,returned_to_store:true};
const order={id:'p1',order_id:'1',route_id:'r1',completed:false,drinks:'1x Coca-Cola 2L',value:50,payment_method:'dinheiro',is_paid:false,address_string:'Rua A, 1',
  delivery_attempts:[attempt],return_to_store:{attempt_id:'t1',route_id:'r1',at:at('15'),reason:'customer_absent'}};
const routes=[{id:'r1',motoboy_id:'m1',operational_date:day,status:'aberta'},{id:'r2',motoboy_id:'m2',operational_date:day,status:'aberta'}];
const drivers=[1,2].map(n=>({id:'m'+n,name:'Entregador '+n,payment_rule:{type:'per_delivery',delivery_fee:6}}));
const data=(d,n)=>getMotoboyDayData(drivers[n],day,routes,[d]);
let movements=[];
const stock=d=>{const drafts=planBeverageAutoDeductions([d],products,movements);movements=movements.concat(drafts);return drafts;};

assert.strictEqual(stock(order).length,0,'devolvido não baixa estoque');
assert.strictEqual(data(order,0).physicalDeliveryCount,1,'visita feita é remunerada');
assert.strictEqual(data(order,0).cashInHand,0,'sem entrega não há dinheiro');

const moved={...order,route_id:'r2',return_to_store:null,redispatch:{after_attempt_id:'t1',at:at('16')}};
assert.strictEqual(stock(moved).length,0,'reenvio não baixa estoque');
assert.strictEqual(data(moved,0).physicalDeliveryCount,1,'a visita continua de quem foi');
assert.strictEqual(data(moved,1).physicalDeliveryCount,0,'reenvio ainda não remunera o segundo');

const done={...moved,completed:true,completed_at:at('17')};
assert.deepStrictEqual(stock(done).map(m=>[m.type,m.quantity]),[['saida',1]]);
assert.strictEqual(stock(done).length,0,'repetir não duplica a baixa');
assert.strictEqual(data(done,1).physicalDeliveryCount,1);assert.strictEqual(data(done,1).cashInHand,50);
assert.strictEqual(data(done,0).physicalDeliveryCount,1);assert.strictEqual(data(done,0).cashInHand,0,'o primeiro não recebeu');
assert.strictEqual(data({...done,delivery_attempts:[attempt,attempt]},0).fee.amount,6,'tentativa repetida não paga duas vezes');

const undone={...moved,completed:false,completed_at:null};
assert.deepStrictEqual(stock(undone).map(m=>[m.type,m.quantity]),[['entrada',1]],'desfazer devolve uma vez');
assert.strictEqual(stock(undone).length,0);
assert.strictEqual(data(undone,1).physicalDeliveryCount,0);assert.strictEqual(data(undone,0).physicalDeliveryCount,1);
assert.deepStrictEqual(stock(done).map(m=>m.type),['saida']);
assert.strictEqual(movements.reduce((n,m)=>n+(m.type==='saida'?m.quantity:-m.quantity),0),1,'saldo líquido de uma unidade');
assert.strictEqual(new Set(movements.map(m=>m.id)).size,movements.length,'identidades de movimento únicas');
console.log('integridade de estoque e remuneração em retentativas: OK');

// Devolvido à loja não entra em dinheiro a receber nem em totais da rota.
{
  const read=f=>require('fs').readFileSync(require('path').resolve(__dirname,'..',f),'utf8');
  for(const f of ['lib/operation/routeCollection.ts','app/rotas/page.tsx','app/rotas/details/page.tsx','components/home/ClosedRoutesSection.tsx'])
    require('assert')(read(f).includes('isAwaitingRedelivery'),f+': devolvido fora dos totais da rota');
}

// Dois aparelhos: toda decisão ou dinheiro do retorno grava só sobre a revisão lida (transação, nunca "último vence").
// R19 E06: a decisão de nova tentativa vive no hook, usado pela fila e pelo card expandido.
const returnsPage=['app/entregas/retornos/page.tsx','hooks/useRedeliveryDecision.ts'].map(f=>fs.readFileSync(path.join(root,f),'utf8')).join('\n');
for(const call of ['redelivery_request:decided','acceptManualFee(delivery)','registerCustomerReturn(delivery','closeRedelivery(delivery','settlePendingRefund(delivery']){
  const line=returnsPage.split('\n').find(l=>l.includes('await updateDelivery(')&&l.includes(call));
  assert.ok(line&&line.includes(',undefined,delivery.updated_at??null);'),'sem revisão: '+call);
}
assert.match(fs.readFileSync(path.join(root,'store/useAppStore.ts'),'utf8'),/const criticalOperation = .*expectedUpdatedAt!==undefined/);
console.log('Retorno: revisão exigida nas cinco gravações PASS');

// Ficha do pedido que voltou: leva ao retorno e não oferece a baixa como próximo passo.
{
  const detail = require('node:fs').readFileSync('app/entregas/details/page.tsx', 'utf8');
  require('node:assert/strict').match(detail, /returnedToStore = !cancelled && isAwaitingRedelivery\(delivery\)/);
  require('node:assert/strict').match(detail, /\{!returnedToStore && <section[^>]*aria-label="Ação operacional do pedido"/);
  require('node:assert/strict').match(detail, /Resolver retorno/);
}
