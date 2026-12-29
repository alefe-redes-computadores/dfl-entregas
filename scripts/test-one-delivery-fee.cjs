'use strict';
// Taxa de entrega: não informada ≠ grátis ≠ cobrada; nunca soma ao valor nem vira receita em entrega de plataforma.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
const root=path.join(__dirname,'..'),cache={};
function load(file){
  if(cache[file])return cache[file].exports;
  const m=cache[file]={exports:{}};
  const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
  new Function('require','module','exports',js)(id=>{
    if(!id.startsWith('@/')&&!id.startsWith('.'))return require(id);
    const base=id.startsWith('@/')?path.join(root,id.slice(2)):path.join(path.dirname(file),id);
    return load([base+'.ts',base+'.tsx',path.join(base,'index.ts')].find(fs.existsSync));
  },m,m.exports);
  return m.exports;
}
const F=load(path.join(root,'lib/operation/delivery-fee.ts'));
const P=load(path.join(root,'lib/ifood-order-parser.ts'));
const own=(extra={})=>({fulfillment_mode:'delivery',logistics_provider:'dfl',...extra});
assert.equal(F.knownDeliveryFee(own()),null,'não informada');
assert.equal(F.knownDeliveryFee(own({charged_delivery_fee:0})),0,'grátis');
assert.equal(F.knownDeliveryFee(own({charged_delivery_fee:5.99})),5.99);
assert.equal(F.knownDeliveryFee(own({site_order_delivery_fee:4})),4,'Site');
assert.equal(F.knownDeliveryFee(own({site_order_delivery_fee:4,charged_delivery_fee:0})),0,'correção do operador vence');
assert.equal(F.knownDeliveryFee({fulfillment_mode:'external_delivery',logistics_provider:'ifood',charged_delivery_fee:7}),null,'plataforma entrega: não é receita da loja');
assert.equal(F.knownDeliveryFee({fulfillment_mode:'pickup',logistics_provider:'customer',site_order_delivery_fee:0}),null);
assert.equal(F.feeFromInput(''),undefined);assert.equal(F.feeFromInput(F.FREE_FEE),0);assert.equal(F.feeFromInput('R:'),undefined,'cobrada sem valor não vira zero');
assert.equal(F.feeFromInput('R:0,00'),undefined);assert.equal(F.feeFromInput('R:1.234,50'),1234.5);
for(const fee of [0,5.99,1234.5])assert.equal(F.feeFromInput(F.feeInputFrom(fee)),fee);
assert.equal(F.feeInputFrom(undefined),'');
assert.deepEqual(F.deliveryFeeSummary([own({charged_delivery_fee:5.1}),own({charged_delivery_fee:5.2}),own({charged_delivery_fee:0}),own(),{fulfillment_mode:'counter'}]),{orders:4,known:3,free:1,total:10.3});

const text=fee=>['Pedido 1234','Cliente: Ana','Rua das Flores, 10','Total: R$ 45,00',fee,'Pagamento: Pix'].filter(Boolean).join('\n');
const feeOf=line=>P.parseIfoodOrderText(text(line)).deliveryFee;
assert.equal(feeOf('Taxa de entrega: R$ 5,99'),'5,99');
assert.equal(feeOf('Frete R$ 7'),'7,00');
assert.equal(feeOf('Taxa de entrega: Grátis'),'0,00');
assert.equal(feeOf('Entrega grátis'),'0,00');
assert.equal(feeOf(''),undefined);
assert.equal(feeOf('Entrega: R$ 5,99'),undefined,'rótulo ambíguo');
assert.equal(feeOf('Obs: taxa de entrega R$ 9,00'),undefined);
assert.equal(feeOf('Taxa de entrega: R$ 5,00\nTaxa de entrega: R$ 8,00'),undefined,'conflito');
const base=P.parseIfoodOrderText(text('')),withFee=P.parseIfoodOrderText(text('Taxa de entrega: R$ 5,99'));
assert.equal(withFee.value,base.value,'a taxa nunca altera o valor');assert.equal(withFee.customerCharge,base.customerCharge);
console.log('ONE delivery fee PASS');

// L17: parada paga uma vez, sem taxa presumida.
const C=load(path.join(root,'lib/operation/route-cost.ts'));
const motoboys=[{id:'m',payment_rule:{type:'per_delivery',delivery_fee:6}}],routes=[{id:'r',motoboy_id:'m'}];
const done=(id,fee,address='Rua '+id+', 1')=>({id,route_id:'r',completed:true,address_string:address,fulfillment_mode:'delivery',logistics_provider:'dfl',...(fee===undefined?{}:{charged_delivery_fee:fee})});
const coverage=list=>C.feeCoverageFact({deliveries:list,routes,motoboys});
assert.match(coverage([done('a',0),done('b',4),done('c',8),done('d')]),/não pagou o motoboy em 2 de 3 paradas.*R\$\s8,00 \(1 com entrega grátis\)\. Sem taxa anotada, 1 parada ficou fora/);
assert.equal(coverage([done('a',8),done('b',8),done('c',8)]),null,'taxa cobre');
assert.equal(coverage([done('a',0),done('b',0)]),null,'amostra pequena');
assert.match(coverage([done('a',3,'Rua X, 1'),done('a2',3,'Rua X, 1'),done('b',0),done('c',0)]),/em 2 de 3 paradas/,'dois pedidos na mesma parada pagam o motoboy uma vez');
console.log('ONE fee coverage PASS');
