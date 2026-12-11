'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript');
function load(file,deps={}){
 const m={exports:{}};
 const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert(!js.diagnostics.some(x=>x.category===ts.DiagnosticCategory.Error),file);
 new Function('require','module','exports',js.outputText)(id=>{if(Object.hasOwn(deps,id))return deps[id];throw Error('unexpected '+id)},m,m.exports);
 return m.exports;
}
const phone=load('lib/phone.ts');
const manual=load('lib/integration/manualMessagingPolicy.ts',{'../phone':phone});
const pickup=load('lib/integration/manualPickupPolicy.ts',{'./manualMessagingPolicy':manual});
const contact=load('lib/integration/contactCorrectionPolicy.ts',{'../phone':phone});
const book=load('lib/customer-contact-book.ts',{'@/lib/phone':phone});
const valid=[
 ['(34) 3499-9275','3434999275'],['(34) 99999-9275','34999999275'],
 ['+55 34 99999-9275','34999999275'],['5534999999275','34999999275'],
 ['(55) 99999-9275','55999999275'],['+55 55 99999-9275','55999999275'],
 ['+55 (55) 3499-9275','5534999275']
];
for(const [value,local] of valid){
 assert.equal(phone.explicitBrazilPhone(value),local,value);
 assert.equal(phone.explicitBrazilPhone(phone.formatBrazilPhone(value)),local,'format round trip '+value);
 assert.equal(manual.normalizeManualMessagePhone(value),'55'+local,'sender same contact');
 assert.equal(contact.contactE164(value),'+55'+local,'correction same contact');
}
for(const value of ['+1 555 999 0000','34 99999-92756','(55) 34999-92756','(55) 99999-92756','+55 34 99999-92756','+55 34','34 99999-9275 ext','00 99999-9275','34 19999-9275','(34) 9999','+55']){
 assert.equal(phone.explicitBrazilPhone(value),'',value);
 assert.equal(manual.normalizeManualMessagePhone(value),null,'sender blocks '+value);
 assert.equal(contact.contactE164(value),null,'correction blocks '+value);
 assert.equal(phone.explicitBrazilPhone(phone.formatBrazilPhone(value)),'','mask cannot make invalid input valid '+value);
}
assert.equal(phone.normalizeBrazilPhone('3498765432'),'34998765432','historical R75 normalization remains available');
assert.equal(phone.explicitBrazilPhone('3498765432'),'3498765432','new contact never invents digit');
for(const n of ['34987654321','55987654321','3434999275']){
 let shown='';for(let i=0;i<n.length;i++){shown=phone.formatBrazilPhone(shown+n[i]);assert.equal(shown.replace(/\D/g,''),n.slice(0,i+1));}
}
const contacts=book.customerContactPayload([{id:'landline',number:'3434999275',primary:true},{id:'mobile',number:'34934999275'},{id:'alias',number:'+55 (34) 3499-9275'}],[]);
assert.equal(contacts.phone,'3434999275');
assert.equal(contacts.phones.length,2,'landline and mobile not fused');
const history={phone:'+1 555 999 0000',phones:[{id:'legacy',number:'+1 555 999 0000',primary:true}]};
assert.equal(book.customerPhones(history)[0].number,history.phone,'historic raw data preserved for human review');
const now=Date.now(),at=new Date(now-1000).toISOString();
const base={id:'dfl-12345678-1234-1234-1234-123456789abc',origin:'loja',fulfillment_mode:'delivery',notify_whatsapp:true,manual_messaging_opt_in_v1:true,phone:'34999999275',created_at:at};
assert(manual.planManualMessage({delivery:base,reason:'created',now}).eligible);
for(const patch of [{preparation_started_at:at},{preparation_ready_at:at},{operational_dismissed_at:at},{site_order_status:'Cancelado'},{phone:'(55) 34999-92756'}]){
 assert(!manual.planManualMessage({delivery:{...base,...patch},reason:'created',now}).eligible,JSON.stringify(patch));
}
assert(!manual.planManualMessage({delivery:base,reason:'created',now,route:{status:'aberta',started_at:at}}).eligible,'no stale receipt after departure');
assert(!manual.planManualMessage({delivery:base,reason:'created',now,route:{status:'fechada'}}).eligible,'closed route');
const p={...base,fulfillment_mode:'pickup'};
assert(pickup.planManualPickup({delivery:p,reason:'created',now}).eligible);
for(const patch of [{preparation_started_at:at},{pickup_ready_at:at},{operational_dismissed_at:at},{site_order_status:'Cancelado'}]){
 assert(!pickup.planManualPickup({delivery:{...p,...patch},reason:'created',now}).eligible,JSON.stringify(patch));
}
assert(pickup.planManualPickup({delivery:{...p,pickup_ready_at:at},reason:'ready',now}).eligible,'valid ready unchanged');
const prep=pickup.planManualPickup({delivery:{...p,preparation_started_at:at},reason:'preparing',now});assert(prep.eligible);assert.equal(prep.eventType,'order.production');
const final={...p,pickup_ready_at:at,completed:true,completed_at:at};
const completed=pickup.planManualPickup({delivery:final,reason:'completed',now});assert(completed.eligible);assert.equal(completed.eventType,'order.pickup_completed');assert.equal(completed.payload.completed,true);
for(const patch of [{completed:false},{pickup_ready_at:undefined},{pickup_ready_at:new Date(now+1000).toISOString()},{site_order_status:'Cancelado'},{origin:'keeta'},{completed_at:new Date(now-8*60000).toISOString()}])assert(!pickup.planManualPickup({delivery:{...final,...patch},reason:'completed',now}).eligible,JSON.stringify(patch));
assert(!pickup.planManualPickup({delivery:{...p,pickup_ready_at:at,preparation_started_at:at},reason:'preparing',now}).eligible);
const kitchen=load('lib/integration/r76KitchenPolicy.ts',{'./manualMessagingPolicy':manual});
const recovery=load('lib/integration/manualNoticeRecovery.ts',{'./manualMessagingPolicy':manual,'./manualPickupPolicy':pickup,'./r76KitchenPolicy':kitchen});
const pending={...base,notify_whatsapp:false,manual_messaging_opt_in_v1:false,route_id:'fixture-route',created_at:new Date(now-60000).toISOString()};
const route={id:'fixture-route',status:'aberta'};
const recover=(patch={},targetRoute=route,number='34999999275')=>recovery.recoverableManualNotice({...pending,...patch},number,targetRoute,now);
assert.equal(recover(),'created');
assert.equal(recover({preparation_started_at:at}),'preparing');
assert.equal(recover({preparation_started_at:pending.created_at,preparation_ready_at:at}),'ready');
assert.equal(recover({fulfillment_mode:'pickup',route_id:'',pickup_ready_at:at}),'pickup_ready');
assert.equal(recover({fulfillment_mode:'pickup',route_id:''}),'created');
assert.equal(recover({fulfillment_mode:'pickup',route_id:'',preparation_started_at:at}),'preparing','current pickup preparation, never obsolete initial notice');
assert.equal(recover({preparation_ready_at:at}),null,'no fabricated preparation');
assert.equal(recover({preparation_started_at:new Date(now-8*60000).toISOString(),created_at:new Date(now-9*60000).toISOString()}),null,'stale prep');
assert.equal(recover({}, {...route,started_at:at}),null,'departed route');
assert.equal(recover({}, {id:'wrong-route',status:'aberta'}),null,'unknown current link');
assert.equal(recover({},route,'(55) 34999-92756'),null,'invalid recipient');
for(const patch of [{source_system:'dfl_site'},{completed:true},{operational_dismissed_at:at},{site_order_status:'Cancelado'},{developer_test:true},{notify_whatsapp:true,manual_messaging_opt_in_v1:true}]){
 assert.equal(recover(patch),null,JSON.stringify(patch));
}
const scope=load('lib/operation/order-contact-scope.ts',{'@/lib/integration/contactCorrectionPolicy':contact,'@/lib/integration/manualContactRevision':load('lib/integration/manualContactRevision.ts',{'../phone':phone}),'@/lib/integration/manualMessagingPolicy':manual,'@/lib/delivery-mode':load('lib/delivery-mode.ts')});
const recipient={...base,customer_id:'customer-1',updated_at:at};
const registry={id:'customer-1',name:'Pessoa de teste',phone:recipient.phone,phones:[{id:'old',number:recipient.phone,primary:true},{id:'other',number:'3434999275',label:'Compartilhado'}],updated_at:at};
const correction={delivery:recipient,customer:registry,phone:'34999999276',scope:'order',consent:false,confirmedIdentity:false,nonce:'synthetic-unique-revision-001'};
assert.equal(scope.orderRecipient({phone:''}),null,'registry cannot substitute an absent recipient');
assert.equal(scope.maskContact(recipient.phone),'•••• 9275');
const planned=scope.planOrderContactCorrection(correction);
assert.equal(planned.linked,undefined);
assert.deepEqual(Object.keys(planned.patch).sort(),['manual_contact_revision','manual_messaging_opt_in_v1','notify_whatsapp','phone']);
assert.equal(planned.patch.phone,'34999999276');assert.equal(planned.patch.notify_whatsapp,false);
assert.throws(()=>scope.planOrderContactCorrection({...correction,scope:'customer'}),/identidade/);
const both=scope.planOrderContactCorrection({...correction,scope:'customer',confirmedIdentity:true,consent:true});
assert.equal(both.linked.id,registry.id);assert.equal(both.linked.next.phones.length,3);assert.equal(both.linked.next.phone,registry.phone);assert.equal(both.patch.notify_whatsapp,true);
assert.deepEqual(both.linked.next.phones.slice(0,2).map(x=>x.number),registry.phones.map(x=>x.number));
assert.throws(()=>scope.planOrderContactCorrection({...correction,scope:'customer',confirmedIdentity:true,customer:{...registry,id:'other'}}),/vínculo/);
assert.throws(()=>scope.planOrderContactCorrection({...correction,delivery:{...recipient,source_system:'dfl_site'}}),/autoridade/);
assert.throws(()=>scope.planOrderContactCorrection({...correction,phone:recipient.phone}),/diferente/);
console.log('R85 GOLD PHONE: canonical UI, sender, correction, preserved legacy data, late notices and route guards passed');
