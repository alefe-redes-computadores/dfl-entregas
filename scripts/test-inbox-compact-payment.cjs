'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const root=path.resolve(__dirname,'..');
let ts;try{ts=require('typescript')}catch{}
if(ts){
 const resolve=Module._resolveFilename;
 Module._resolveFilename=function(r,...a){if(r.startsWith('@/')){const base=path.join(root,r.slice(2));for(const e of ['.ts','.tsx','/index.ts'])if(fs.existsSync(base+e))return base+e;}return resolve.call(this,r,...a);};
 require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
}else{
 const {pathToFileURL}=require('node:url');
 Module.registerHooks({resolve(spec,ctx,next){if(spec.startsWith('@/')){const p=path.resolve(root,spec.slice(2));spec=pathToFileURL(fs.existsSync(p+'.ts')?p+'.ts':p).href;}return next(spec,ctx);}});
}
const {parseUniversalOrders}=require('../lib/operation/marketplace-text-parser.ts');
const {planInboxLaunch,buildInboxDelivery}=require('../lib/operation/inboxBatch.ts');
const {directDueCents,platformPaid}=require('../lib/delivery-finance.ts');
const {incomingFromOrder}=require('../lib/operation/contextualImport.ts');
const base='2027-01-01T12:00:00Z';
const parse=(source,amount,id=0)=>parseUniversalOrders(`${1000+id}${source==='ifood'?' '+(12345678+id):''}\n\nMaria Souza\n\n${amount}\nKuat 2L\n\nRua das Flores, 100 - Centro`,source)[0].parsed;
const draft=(source,parsed)=>({source,parsed,status:'review',missingFields:['forma de pagamento'],id:'draft',dayKey:'2027-01-01',createdAt:base,updatedAt:base,rawText:'fixture',confidence:100});
const ctx={routeId:'r1',customerId:'c1',now:base,revision:'test',manualId:'manual'};
const modes={ifood:'dfl',food99:'platform',keeta:'platform'};
for(const source of ['ifood','food99','keeta']){
 for(const [amount,value,paid] of [['90 pago','90,00',true],['pago 90','90,00',true],['90,50','90,50',false],['R$ 90','90,00',false],['35\nCupom 16','35,00',false]]){
  const parsed=parse(source,amount);assert.equal(parsed.orderId,'1000');assert.equal(parsed.customerCharge,value,source+amount);assert.equal(parsed.isPaid,paid);assert.deepEqual(parsed.drinks,['Kuat 2L']);if(source==='ifood')assert.equal(parsed.ifoodId,'12345678');
  if(amount.includes('Cupom')){assert.equal(parsed.subsidy,'16,00');assert.equal(parsed.value,'51,00');}
 }
 const parsed=parse(source,'35\nCupom 16');
 const d=draft(source,parsed),platform={...modes,[source]:'platform'},store={...modes,[source]:'dfl'};
 const plan=planInboxLaunch(d,platform);assert.equal(plan.kind,'batch');
 const ext=buildInboxDelivery(d,{...ctx,mode:plan.mode});
 assert.equal(ext.value,51);assert.equal(ext.customer_charge,35);assert.equal(ext.ifood_subsidy,16);assert.equal(directDueCents(ext),0);assert.equal(platformPaid(ext),true);assert.equal(ext.payment_method,null);
 assert.equal(incomingFromOrder(source,parsed,undefined,'external_delivery').payment,'pago pela plataforma');
 assert.notEqual(planInboxLaunch(d,store).kind,'batch');assert.equal(incomingFromOrder(source,parsed,undefined,'delivery').payment,undefined);
 const direct=buildInboxDelivery({...d,parsed:{...parsed,paymentMethod:'dinheiro'}},{...ctx,mode:'delivery'});assert.equal(directDueCents(direct),3500);assert.equal(direct.value,51);
 assert.equal(platformPaid(ext),true,'changing settings never mutates the historical order');
}
const raw=Array.from({length:30},(_,i)=>`${1000+i} ${12345678+i}\nMaria Souza\n35\nCupom 16\nKuat 2L\nRua das Flores, 100 - Centro`).join('\n\n');
const list=parseUniversalOrders(raw,'ifood');assert.equal(list.length,30);assert.equal(new Set(list.map(d=>d.parsed.ifoodId)).size,30);assert(list.every(d=>d.parsed.customerCharge==='35,00'&&d.parsed.value==='51,00'));
console.log('INBOX-RES-09/10/11 pure parsing, configured authority and 30-order fixture PASS');
