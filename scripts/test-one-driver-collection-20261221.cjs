#!/usr/bin/env node
'use strict';
// ONE: o checklist compacto mostra o VALOR a cobrar em dinheiro (com e sem troco), não só o troco.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
let cases = 0;
function loadTs(file, dependencies = {}) {dependencies=Object.defineProperties({},Object.assign(Object.getOwnPropertyDescriptors(require('./helpers/new-modules.cjs')),Object.getOwnPropertyDescriptors(dependencies||{})));
  const input = fs.readFileSync(file,'utf8');
  const result = ts.transpileModule(input, {
    fileName:file,
    compilerOptions:{module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022},
    reportDiagnostics:true,
  });
  assert.equal(result.diagnostics?.filter(x=>x.category===ts.DiagnosticCategory.Error).length||0,0,`transpile ${file}`);
  const m = new Module(process.cwd()+'/'+file,module);
  m.filename = process.cwd()+'/'+file;
  m.paths = module.paths;
  m.require = function(request) {
    if (Object.hasOwn(dependencies,request)) return dependencies[request];
    if (request === '@/lib/native/clipboard') return { writeClipboardText: async text => navigator.clipboard.writeText(text) };
    if (require('./helpers/region.cjs')[request]) return require('./helpers/region.cjs')[request];
    throw Error(`Unexpected dependency: ${request}`);
  };
  m._compile(result.outputText,m.filename);
  return m.exports;
}
const codeApi = loadTs('lib/operation/ifoodOrderCode.ts');
const code = codeApi.orderConfirmationCode;
let stopCalls=0;
const stopKey=d=>{stopCalls++;return d.address_string||d.id;};
const group=ds=>{
  const grouped=new Map();
  for(const d of ds){const key=stopKey(d);if(!grouped.has(key))grouped.set(key,[]);grouped.get(key).push(d);}
  return [...grouped].map(([key,items])=>({key,deliveries:items,representative:items[0]}));
};
const dependencies={
 '@/lib/document-language':loadTs('lib/document-language.ts'),
 '@/lib/maps':loadTs('lib/maps.ts'),
 '@/lib/operation/driver-message-policy':loadTs('lib/operation/driver-message-policy.ts'),
 '@/lib/operational-time':{routeStartedAt:r=>r.start_time},
 '@/lib/reports/time':{firstValidTimestamp:v=>{const d=new Date(v||'');return Number.isFinite(d.getTime())?d:null;}},
 '@/lib/operational-address':{canonicalizeOperationalAddress:s=>({address:s||'Rua 10, 1',neighborhood:'Centro'}),bestOperationalAddress:(a,b)=>a||b||'',customerNeighborhoodForDestination:(_d,_a,n)=>n,hasHouseNumber:()=>true,addressWithComplement:x=>x},
 '@/lib/route-stops':{deliveryStopKey:stopKey,stopNumberMap:ds=>new Map(ds.map((d,i)=>[stopKey(d),i+1])),groupDeliveriesByStop:group},
 '@/lib/route-cash-flow':{routeCashFlow:()=>({cashOrders:[],initialCash:0})},
 '@/lib/route-change-plan':{buildRouteChangePlan:()=>({lines:[],flow:{initialCash:0,tenderedCash:0,plannedCashChange:0,plannedPixChange:0,expectedPhysicalReturn:0}})},
 '@/lib/delivery-finance':loadTs('lib/delivery-finance.ts'),
 '@/lib/delivery-attempts':loadTs('lib/delivery-attempts.ts'),
 '@/lib/delivery-payment-split':{deliverySplitStatus:d=>{if(d.payment_splits?.length) throw Error('Legacy iFood fixture unexpectedly contains split payments');return null;}},
 '@/lib/operation/ifoodOrderCode':codeApi,
 '@/lib/operation/route-beverage-checklist':loadTs('lib/operation/route-beverage-checklist.ts',{'@/lib/operation/beverage-normalization':loadTs('lib/operation/beverage-normalization.ts')}),
};
const whatsapp=loadTs('lib/whatsapp.ts',dependencies);

dependencies['@/lib/delivery-payment-split']={deliverySplitStatus:()=>null};
const whatsappFresh=loadTs('lib/whatsapp.ts',dependencies);
const customer={id:'c1',name:'Cliente A',phone:'34999999999',address:'Rua 10, 1'};
const route={id:'r1',name:'Rota 1',motoboy_name:'João',start_time:'2026-10-21T18:00:00.000Z',change_money:0};
const order=(id,extra)=>({id,customer_id:'c1',customer_name:'Cliente A',address_string:'Rua 10, '+id,origin:'loja',order_id:id,value:58.5,customer_charge:58.5,payment_method:'dinheiro',...extra});
(async()=>{
  const run=async list=>(await whatsappFresh.generateRouteMessages(route,list,'Rua 20',()=>customer)).messages[1];
  const withChange=await run([order('1',{change_for:100})]);
  assert.match(withChange,/dinheiro R\$ 58,50 \(troco R\$ 41,50\)/,'valor e troco');cases++;
  const exact=await run([order('2',{change_for:0})]);
  assert.match(exact,/COBRANÇAS POR PARADA E CLIENTE/,'dinheiro sem troco continua listado');cases++;
  assert.match(exact,/dinheiro R\$ 58,50/);cases++;
  assert.ok(!/troco R\$/.test(exact),'sem troco fantasma');cases++;
  const paid=await run([order('3',{is_paid:true,payment_status:'paid',change_for:100})]);
  assert.ok(!/dinheiro R\$/.test(paid),'pedido pago não vira cobrança');cases++;
  assert.ok(!/pedido\(s\)|código\(s\)|endereço\(s\)/.test(withChange+exact),'plural humano');cases++;
  // Endereço de verdade (normalizador real): o complemento precisa chegar à mensagem do motoboy.
  const real=loadTs('lib/whatsapp.ts',{...dependencies,'@/lib/operational-address':loadTs('lib/operational-address.ts')});
  const flat=order('4',{change_for:100,address_string:'Avenida X, 2890, Apartamento 1204 Bloco B - Jardim Peluzzo',manual_order_items:'1x X-Tudo\n1x Coca 2L',order_id:'',origin:'loja'});
  const sent=await real.generateRouteMessages(route,[flat],'Rua 20',()=>({id:'c1',name:'Cliente A',phone:'34999999999'}));
  assert.match(sent.messages[0],/Avenida X, 2890, Apartamento 1204 Bloco B/,'complemento na rota unificada');cases++;
  assert.match(sent.messages[0],/1x X-Tudo; 1x Coca 2L/,'itens em uma linha');cases++;
  assert.ok(!/sem identificador/.test(sent.messages.join('')),'sem jargão de identificador');cases++;
  const named=await real.generateRouteMessages({...route,name:'Rota Noite'},[flat],'Rua 20',()=>({id:'c1',name:'Cliente A',phone:'34999999999'}));
  assert.match(named.messages[0],/\*Rota Noite · João\*/,'a mensagem usa o nome da rota');cases++;
  dependencies['@/lib/route-cash-flow']={routeCashFlow:()=>({cashOrders:[],initialCash:10,plannedPixChange:31.5})};
  const shortFund=loadTs('lib/whatsapp.ts',dependencies);
  const short=await shortFund.generateRouteMessages({...route,change_money:10},[flat],'Rua 20',()=>({id:'c1',name:'Cliente A',phone:'34999999999'}));
  assert.match(short.messages[1],/Faltam R\$ 31,50 de troco: reforce o fundo ou combine Pix/,'checklist em texto avisa a falta de troco, como a imagem');cases++;
  console.log('test-one-driver-collection: '+cases+' verificações ok.');
})().catch(e=>{console.error(e);process.exit(1);});
