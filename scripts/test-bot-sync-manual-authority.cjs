'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
function load(file,deps={}){
 const m={exports:{}};const o=ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert(!(o.diagnostics||[]).some(d=>d.category===ts.DiagnosticCategory.Error));
 new Function('require','module','exports',o.outputText)(id=>{if(!Object.hasOwn(deps,id))throw Error(id);return deps[id]},m,m.exports);return m.exports;
}
const phone=load('lib/phone.ts');
const {botManualRecipientAuthority:gate}=load('lib/integration/botManualRecipientAuthority.ts',{'@/lib/phone':phone});
const at='2026-11-30T15:00:00Z';
const base={origin:'loja',fulfillment_mode:'delivery',logistics_provider:'dfl',phone:'(55) 98765-4321',notify_whatsapp:true,manual_messaging_opt_in_v1:true,created_at:at};
const run=(eventType,patch={},route=null)=>gate({delivery:{...base,...patch},deliveryId:'dfl-synthetic-0001',eventType,phone:'5555987654321',route});
assert.equal(run('order.created'),null);
assert.equal(run('order.created',{phone:'(34) 98765-4321'}),'CONTACT_CHANGED');
assert.equal(run('order.created',{notify_whatsapp:false}),'CONSENT_REVOKED');
assert.equal(run('order.created',{manual_messaging_opt_in_v1:false}),'CONSENT_REVOKED');
assert.equal(run('order.created',{source_system:'dfl_site'}),'SOURCE_NOT_MANUAL');
assert.equal(run('order.created',{operational_dismissed_at:at}),'ORDER_BLOCKED');
assert.equal(run('order.created',{developer_test:true}),'ORDER_BLOCKED');
assert.equal(run('order.production',{preparation_started_at:at}),null);
assert.equal(run('order.production',{preparation_started_at:at,preparation_ready_at:at}),'STAGE_NOT_CURRENT');
assert.equal(run('order.ready',{preparation_ready_at:at}),null);
assert.equal(run('delivery.started',{}, {status:'aberta',started_at:at}),null);
assert.equal(run('delivery.started'), 'STAGE_NOT_CURRENT');
assert.equal(run('delivery.completed',{completed:true,completed_at:at}),null);
assert.equal(run('delivery.completed'), 'STAGE_NOT_CURRENT');
for(const origin of ['ifood','food99','keeta']){
 const pickup={origin,fulfillment_mode:'pickup',logistics_provider:'customer'};
 assert.equal(run('order.created',pickup),null);
 assert.equal(run('order.production',{...pickup,preparation_started_at:at}),null);
 assert.equal(run('order.ready',{...pickup,pickup_ready_at:at}),null);
 assert.equal(run('order.pickup_completed',{...pickup,pickup_ready_at:at,completed:true,completed_at:at}),null);
 assert.equal(run('delivery.started',pickup,{status:'aberta',started_at:at}),'STAGE_NOT_CURRENT');
}
assert.equal(run('order.ready',{fulfillment_mode:'external_delivery'}),'MODALITY_BLOCKED');
console.log('BOT-03/05 MANUAL AUTHORITY PASS: current recipient, explicit consent, site separation, pickup stages and no fictitious logistics.');

const {revisionForManualContact}=load('lib/integration/manualContactRevision.ts',{'../phone':phone});
const revisionA='bot-v1-aaaaaaaaaaaaaaaa';
const a={...base,manual_contact_revision:revisionA};
const b={...a,phone:'34987654321'};
b.manual_contact_revision=revisionForManualContact(a,b,'bbbbbbbbbbbbbbbb');
const back={...b,phone:a.phone};
back.manual_contact_revision=revisionForManualContact(b,back,'cccccccccccccccc');
assert.notEqual(back.manual_contact_revision,revisionA);
assert.equal(gate({delivery:back,deliveryId:'dfl-synthetic-0001',eventType:'order.created',phone:'5555987654321',contactRevision:revisionA}),'CONTACT_REVISION_CHANGED');
assert.equal(gate({delivery:back,deliveryId:'dfl-synthetic-0001',eventType:'order.created',phone:'5555987654321',contactRevision:back.manual_contact_revision}),null);
for(const origin of ['ifood','food99','keeta']){
 const external={...base,origin,fulfillment_mode:'external_delivery',logistics_provider:origin,preparation_started_at:at};
 const request={delivery:external,deliveryId:'dfl-synthetic-0001',phone:'5555987654321',allowExternalKitchen:true};
 assert.equal(gate({...request,eventType:'order.production'}),null);
 assert.equal(gate({...request,eventType:'order.ready',delivery:{...external,preparation_ready_at:at}}),null);
 assert.equal(gate({...request,eventType:'delivery.started'}),'MODALITY_BLOCKED');
 assert.equal(gate({...request,eventType:'order.created'}),'MODALITY_BLOCKED');
}
const {botRecoveryStages}=load('lib/integration/botRecoveryPolicy.ts',{'@/lib/phone':phone,'./manualNextStopPolicy':{planManualNextStopTransition:()=>null}});
const order={...base,id:'dfl-synthetic-0001',created_at:at};
const now=Date.parse(at)+60000;
assert.deepEqual(botRecoveryStages(order,undefined,[],now).map(x=>x.eventType),['order.created']);
assert.deepEqual(botRecoveryStages({...order,preparation_started_at:at},undefined,[],now).map(x=>x.eventType),['order.production']);
assert.deepEqual(botRecoveryStages({...order,preparation_started_at:at,preparation_ready_at:at},undefined,[],now).map(x=>x.eventType),['order.ready']);
assert.deepEqual(botRecoveryStages({...order,preparation_ready_at:at},undefined,[],now),[]);
assert.deepEqual(botRecoveryStages({...order,origin:'keeta',fulfillment_mode:'external_delivery',preparation_started_at:at},undefined,[],now,true).map(x=>x.eventType),['order.production']);
assert.deepEqual(botRecoveryStages(order,undefined,[],now+86400000),[]);
console.log('BOT-03 RECOVERY PASS: contact revision A-B-A, current-day facts, kitchen-only partner stages.');

require('./bot-customer-inventory-readonly.cjs').inventory({scope:'DFL_ENTREGAS_CUSTOMERS',customers:[]});
require('node:child_process').execFileSync(process.execPath,['scripts/bot-customer-inventory-readonly.cjs','--self-test'],{stdio:'inherit'});
