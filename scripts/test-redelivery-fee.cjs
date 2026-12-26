// Taxa de nova tentativa: cobrada à parte, sem alterar o pedido; dinheiro entra no acerto de quem entregou.
const fs=require('fs'),path=require('path'),assert=require('assert'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),cache={};
function load(file){if(cache[file])return cache[file].exports;const m={exports:{}};cache[file]=m;
  const out=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:1,target:9,esModuleInterop:true}}).outputText;
  new Function('require','module','exports',out)(id=>{if(id==='server-only')return {};
    const base=id.startsWith('@/')?path.join(root,id.slice(2)):id.startsWith('.')?path.join(path.dirname(file),id):null;
    if(!base)return require(id);return load(fs.existsSync(base+'.ts')?base+'.ts':path.join(base,'index.ts'));},m,m.exports);return m.exports;}
const fee=load(path.join(root,'lib/delivery-finance.ts'));
const {routeOutstandingPayment}=load(path.join(root,'lib/operation/routeCollection.ts'));
const {summarizeStopFinance}=load(path.join(root,'lib/delivery-stop-finance.ts'));
const {getMotoboyDayData}=load(path.join(root,'lib/motoboy-analytics.ts'));
const day='2026-12-23',at=h=>`${day}T${h}:00:00.000Z`;
const request={attempt_id:'t1',version:1,requested_at:at('15'),status:'confirmed',fee_cents:700,fee_state:'accepted',decided_at:at('15')};
const paid={id:'p1',route_id:'r2',completed:false,value:50,payment_method:'pix',is_paid:true,payment_state:'paid',address_string:'Rua A, 1',redispatch:{after_attempt_id:'t1',at:at('16')},redelivery_request:request};
const cash={...paid,payment_method:'dinheiro',is_paid:false,payment_state:'collect_on_delivery'};

assert.strictEqual(fee.redeliveryFeeDueCents(paid),700);
assert.deepStrictEqual(routeOutstandingPayment(paid),{pending:true,amount:7},'pedido pago ainda tem a taxa a receber');
assert.deepStrictEqual(routeOutstandingPayment(cash),{pending:true,amount:57});
assert.strictEqual(summarizeStopFinance([paid,cash]).redeliveryFeeTotal,14);
for(const none of [{...paid,redelivery_request:{...request,fee_state:'proposed'}},{...paid,redelivery_request:{...request,status:'declined'}},
  {...paid,redispatch:null},{...paid,redelivery_closure:{}},{...paid,site_order_status:'cancelado'},{...paid,redispatch:{after_attempt_id:'t2'}}])
  assert.strictEqual(fee.redeliveryFeeDueCents(none),0);
assert.throws(()=>fee.receiveRedeliveryFee(paid,'dinheiro',at('17')),'só depois da entrega');

const done={...paid,completed:true,completed_at:at('17')};
const receipts=fee.receiveRedeliveryFee(done,'dinheiro',at('17'));
const received={...done,redelivery_fee_receipts:receipts};
assert.strictEqual(fee.redeliveryFeeDueCents(received),0);
assert.throws(()=>fee.receiveRedeliveryFee(received,'pix',at('18')),'não recebe duas vezes');
assert.strictEqual(received.value,50,'valor original preservado');
assert.deepStrictEqual(routeOutstandingPayment(received),{pending:false,amount:0});

const routes=[{id:'r2',motoboy_id:'m1',operational_date:day,status:'aberta'}];
const driver={id:'m1',name:'Entregador',payment_rule:{type:'per_delivery',delivery_fee:6}};
const data=d=>getMotoboyDayData(driver,day,routes,[d]);
assert.strictEqual(data(done).cashInHand,0,'sem confirmação não entra no acerto');
assert.strictEqual(data(received).cashInHand,7);assert.strictEqual(data(received).cashCollected,7);assert.strictEqual(data(received).cashChange,0);
assert.strictEqual(data({...received,redelivery_fee_receipts:[{...receipts[0],method:'pix'}]}).cashInHand,0,'Pix não passa pela mão');
const cashDone={...cash,completed:true,completed_at:at('17'),change_for:100};
assert.strictEqual(data({...cashDone,redelivery_fee_receipts:receipts}).cashInHand,107);assert.strictEqual(data({...cashDone,redelivery_fee_receipts:receipts}).cashChange,50);
assert.strictEqual(data(received).fee.amount,6,'remuneração independe da taxa');
console.log('taxa de nova tentativa: OK');

// Relatórios: a taxa recebida aparece à parte e nunca soma no valor dos pedidos.
{
  const source = fs.readFileSync(path.join(__dirname, '..', 'lib/reports/buildReportModel.ts'), 'utf8');
  assert.match(source, /totalRedeliveryFees: sales\.reduce/);
  assert.match(source, /totalRefunds: current\.reduce/);
  assert.match(source, /const currentRevenue = sales\.reduce\(\s*\(sum, delivery\) => sum \+ deliveryEconomicValue\(delivery\),\s*0,/);
}
