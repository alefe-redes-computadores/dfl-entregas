'use strict';
// CI-R15-05/07: o lote monta o mesmo registro aceito pelo recibo durável do cadastro individual.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),cache=new Map();
function lib(file){const full=path.join(root,file);if(cache.has(full))return cache.get(full).exports;const m=new Module(full,module);cache.set(full,m);m.paths=Module._nodeModulePaths(path.dirname(full));m.filename=full;
  const resolve=base=>fs.existsSync(path.join(root,base+'.ts'))?base+'.ts':base+'/index.ts';
  const original=m.require.bind(m);m.require=id=>id.startsWith('@/')?(id.endsWith('.json')?original(path.join(root,id.slice(2))):lib(resolve(id.slice(2)))):id.startsWith('.')&&!id.endsWith('.json')?lib(resolve(path.relative(root,path.join(path.dirname(full),id)))):original(id);
  m._compile(ts.transpileModule(fs.readFileSync(full,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true,resolveJsonModule:true}}).outputText,full);return m.exports;}
const batch=lib('lib/operation/inboxBatch.ts');
const {reserveDeliveryAttempt}=lib('lib/operation/delivery-creation-recovery.ts');
const memory=()=>{const map=new Map();return{get length(){return map.size},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};};
const now='2026-12-28T12:00:00.000Z';
const draft=(source,parsed={},extra={})=>({id:'inbox-1',dayKey:'2026-12-28',createdAt:now,updatedAt:now,source,sourceEvidence:source!=='texto',status:'ready',rawText:'x',confidence:100,missingFields:[],
  parsed:{customerName:'Maria',address:'Rua das Flores, 10 - Centro',orderId:'1234',ifoodId:'',phone:'',mapsLink:'',value:'40,00',customerCharge:'40,00',subsidy:'',deliveryFee:'',paymentMethod:'pix',isPaid:false,changeFor:'',confirmationCode:'',drinks:[],observations:[],...parsed},...extra});
const dfl={ifood:'dfl',food99:'dfl',keeta:'dfl'},platform={ifood:'platform',food99:'platform',keeta:'platform'};
let sequence=0;
const build=(d,modes,routeId='rota-1')=>{const plan=batch.planInboxLaunch(d,modes);assert.equal(plan.kind,'batch',plan.reason);sequence+=1;
  const order=batch.buildInboxDelivery(d,{mode:plan.mode,routeId,customerId:'c1',now,revision:`bot-v1-00000000-0000-4000-8000-${String(sequence).padStart(12,'0')}`,manualId:'dfl-manual-0000000000'+sequence});
  reserveDeliveryAttempt(memory(),'owner',{version:1,day:'2026-12-28',shiftOpenedAt:null,orders:[order],inbox:{dayKey:d.dayKey,id:d.id,createdAt:d.createdAt,source:d.source},formDraft:null});
  assert.equal(order.notify_whatsapp,false,'lote nunca autoriza mensagem');assert.equal(order.manual_messaging_opt_in_v1,false);return order;};

for(const source of ['keeta','food99','ifood','loja','whatsapp']){
  const parsed=source==='food99'?{orderId:'123456'}:source==='ifood'?{ifoodId:'12345678'}:{};
  const order=build(draft(source,parsed),dfl);
  assert.equal(order.route_id,'rota-1');assert.equal(order.payment_method,'pix');assert.equal(order.is_paid,false);assert.equal(order.customer_charge,40);
}
// Plataforma entrega: sem rota e pagamento da plataforma, sem inventar forma.
for(const source of ['keeta','food99']){
  const order=build(draft(source,{orderId:'123456',paymentMethod:undefined}),platform);
  assert.equal(order.route_id,'');assert.equal(order.fulfillment_mode,'external_delivery');assert.equal(order.payment_method,null);assert.equal(order.is_paid,false);assert.equal(order.receipt_authority,'platform');
}
// Pago pela plataforma não vira Pix.
const prepaid=build(draft('keeta',{isPaid:true,paymentMethod:'pix'}),dfl);
assert.equal(prepaid.payment_method,null);assert.equal(prepaid.receipt_authority,'platform');assert.equal(prepaid.platform_informed_method,'pix');
const cash=build(draft('loja',{paymentMethod:'dinheiro',changeFor:'50,00',deliveryFee:'5,00'}),dfl);
assert.equal(cash.change_for,50);assert.equal(cash.charged_delivery_fee,5);assert.equal(cash.value,40,'taxa não soma');
assert.equal(build(draft('whatsapp'),dfl).manual_commercial_channel,'whatsapp');

// O que depende de escolha fica no individual, com motivo.
const reason=(d,modes=dfl)=>{const plan=batch.planInboxLaunch(d,modes);assert.notEqual(plan.kind,'batch');return plan.reason;};
assert.match(reason(draft('keeta',{paymentMethod:undefined})),/pagamento/);
assert.match(reason(draft('keeta',{address:''})),/endereço/);
assert.match(reason(draft('ifood'),platform),/ID iFood/);
assert.equal(build(draft('ifood',{ifoodId:'12345678',paymentMethod:undefined}),platform).receipt_authority,'platform');
assert.match(reason(draft('food99',{orderId:'12'})),/número/);
assert.match(reason(draft('loja',{financialReview:true})),/valor/);
assert.match(reason(draft('loja',{phone:'123'})),/telefone/);
assert.equal(reason(draft('texto')),'Origem a confirmar');
assert.equal(reason(draft('keeta',{},{duplicateDeliveryId:'x'})),'Possível duplicado');
assert.equal(reason(draft('keeta',{},{status:'review'})),'Falta revisar');

// Sem sucesso coletivo com falha individual.
assert.deepEqual(batch.inboxBatchSummary([{id:'a',label:'a',ok:true},{id:'b',label:'b',ok:true}]),{tone:'success',title:'2 entregas lançadas'});
assert.equal(batch.inboxBatchSummary([{id:'a',label:'a',ok:true},{id:'b',label:'b',ok:false}]).tone,'warning');
assert.equal(batch.inboxBatchSummary([{id:'a',label:'a',ok:false}]).tone,'error');

const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const hook=read('hooks/useInboxBatchLaunch.ts');
assert(hook.indexOf('recovery.reserve(')<hook.indexOf('.addDelivery(order)')&&hook.indexOf('.addDelivery(order)')<hook.indexOf('recovery.confirm(attempt)'),'recibo antes, saída da Caixa só depois da confirmação');
assert(read('app/loja/caixa-de-entrada/page.tsx').includes('keepContext();'),'CI-R15-06: contexto preservado antes de sair');
console.log('r15 lote da Caixa — OK');
