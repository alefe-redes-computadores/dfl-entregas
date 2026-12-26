'use strict';
// L05/L18: custo de encaixe e custo da rota. Sem coordenada, sem parâmetro ou sem comparação: silêncio.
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
const C=load(path.join(root,'lib/operation/route-cost.ts'));
const origin={lat:-18.58,lng:-46.51},points={};
const order=(id,route_id,lat,extra={})=>{points[id]={lat,lng:-46.51};return {id,route_id,address_string:'Rua '+id+', 1',completed:false,order_index:Number(lat)*-1,...extra};};
const pointOf=d=>points[d.id]??null;
const routes=[{id:'n',status:'aberta'},{id:'s',status:'aberta'}];
const deliveries=[order('a','n',-18.56,{order_id:'1042'}),order('b','s',-18.62)];
const at=(extra={})=>C.routeInsertions({origin,destination:{point:{lat:-18.55,lng:-46.51},address:'Rua Nova, 9'},routes,deliveries,pointOf,...extra});
let out=at();
assert.equal(out.get('n').best,true);assert.equal(out.get('s').best,false);
assert.match(out.get('n').line,/^\+2,2 km em linha reta · \+1 parada · entra (no começo|após #1042)$/);
assert.equal(at({origin:null}).size,0,'sem ponto da loja');
assert.equal(at({destination:{point:null,address:'x'}}).size,0,'sem coordenada do pedido');
assert.equal(at({routes:[routes[0]]}).size,0,'uma só rota');
assert.equal(at({destination:{point:{lat:-18.59,lng:-46.51},address:'x'},deliveries:[order('c','n',-18.60),order('d','s',-18.60)]}).size,0,'diferença irrelevante');
assert.equal(at({pointOf:d=>d.id==='a'?null:pointOf(d)}).size,0,'parada sem coordenada tira a rota da comparação');
out=at({destination:{point:points.a,address:'Rua a, 1'}});
assert.match(out.get('n').line,/^\+0,0 km em linha reta · mesmo endereço/);
assert.ok(!at({ignoreDeliveryId:'a'}).get('n')?.line.includes('#1042'),'o pedido em edição não conta como parada da rota');

const stops=[order('e','n',-18.56),order('f','n',-18.55)];
const driver={type:'freelancer',payment_rule:{type:'per_delivery',delivery_fee:6}};
let cost=C.routeCost({origin,deliveries:stops,driver,costPerKm:1,pointOf});
assert.equal(cost.pay,12);assert.ok(cost.meters>6600&&cost.meters<6700);assert.equal(cost.displacement,6.67);assert.equal(cost.total,18.67);assert.equal(cost.perStop,9.34);
cost=C.routeCost({origin,deliveries:stops,driver,pointOf});
assert.equal(cost.displacement,null,'sem valor por km declarado não há deslocamento');assert.equal(cost.total,null);
cost=C.routeCost({origin,deliveries:stops,driver:{type:'fixo',payment_rule:{type:'fixed',fixed_amount:60}},costPerKm:1,pointOf});
assert.equal(cost.pay,null);assert.match(cost.payNote,/não rateado/);assert.equal(cost.total,null,'diária não é rateada');
cost=C.routeCost({origin:null,deliveries:stops,driver,costPerKm:1,pointOf});
assert.equal(cost.meters,null);assert.equal(cost.total,null);
assert.doesNotMatch(fs.readFileSync(path.join(root,'lib/operation/route-cost.ts'),'utf8'),/firebase|fetch\(|setDoc|updateDoc/);
console.log('PASS test-one-route-cost');

// L17: resultado só com taxa de todos os pedidos e custo completo.
const fee=(extra={})=>({fulfillment_mode:'delivery',logistics_provider:'dfl',...extra});
assert.deepEqual(C.routeLogisticBalance([fee({charged_delivery_fee:6}),fee({charged_delivery_fee:0})],{total:11.34}).result,-5.34);
assert.equal(C.routeLogisticBalance([fee({charged_delivery_fee:6}),fee()],{total:11.34}).result,null,'taxa faltando não vira zero');
assert.equal(C.routeLogisticBalance([fee({charged_delivery_fee:6})],{total:null}).result,null,'custo incompleto');
// Rota na rua não é recomendada: o pedido ainda está na loja.
{const street=C.routeInsertions({origin,destination:{point:{lat:-18.55,lng:-46.51},address:'Rua Nova, 9'},routes:[{id:'n',status:'aberta',started_at:'2026-12-25T19:00:00Z'},{id:'s',status:'aberta'}],deliveries,pointOf});
assert.ok([...street.values()].every(row=>!(row.routeId==='n'&&row.best)));
assert.match(street.get('n')?.line||'já saiu',/já saiu/);}
