'use strict';
const fs=require('node:fs'),ts=require('typescript'),assert=require('node:assert/strict');
const load=(file,req=()=>{throw Error('unexpected dependency')})=>{
 const m={exports:{}};const t=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true,fileName:file});
 assert(!t.diagnostics.some(d=>d.category===ts.DiagnosticCategory.Error));
 new Function('module','exports','require',t.outputText)(m,m.exports,req);return m.exports;
};
const identity=load('lib/operation/delivery-import-identity.ts');
const draftApi=load('lib/operation/delivery-form-draft.ts');
const api=load('lib/operation/delivery-creation-recovery.ts',name=>{if(name==='./delivery-import-identity')return identity;if(name==='./delivery-form-draft')return draftApi;throw Error('unexpected dependency '+name);});
class Memory{
 constructor(){this.map=new Map();}
 get length(){return this.map.size;}
 key(i){return [...this.map.keys()][i]??null;}
 getItem(k){return this.map.get(k)??null;}
 setItem(k,v){this.map.set(k,v);}
 removeItem(k){this.map.delete(k);}
}
const stamp='2026-12-11T22:00:00.000Z';
const order=(n=1)=>({id:'dfl-00000000-0000-4000-8000-'+String(n).padStart(12,'0'),manual_contact_revision:'bot-v1-00000000-0000-4000-8000-'+String(n).padStart(12,'0'),origin:'loja',fulfillment_mode:'counter',route_id:'',customer_id:'',address_string:'',maps_link:'',value:30,is_paid:true,payment_method:'pix',notify_whatsapp:false,manual_messaging_opt_in_v1:false,created_at:stamp,createdAt:stamp,updated_at:stamp});
const attempt=(orders=[order()])=>({version:1,day:'2026-12-11',shiftOpenedAt:null,orders});
const s=new Memory();
const a=api.reserveDeliveryAttempt(s,'owner-a',attempt());
assert.equal(api.listDeliveryAttempts(s,'owner-a').length,1);
assert.equal(api.listDeliveryAttempts(s,'owner-b').length,0);
assert.throws(()=>api.reserveDeliveryAttempt(s,'owner-a',attempt([order(2)])),/anterior/);
const b=api.reserveDeliveryAttempt(s,'owner-b',attempt([order(2)]));
assert.equal(api.listDeliveryAttempts(s,'owner-a')[0].raw,a.raw);
const evidence=(d,extra={})=>({id:d.id,exists:true,fromCache:false,hasPendingWrites:false,data:d,...extra});
assert.equal(api.classifyDeliveryAttempt(a.attempt,[evidence(order())]),'confirmed');
assert.equal(api.classifyDeliveryAttempt(a.attempt,[evidence(order(),{exists:false,data:undefined})]),'absent');
assert.equal(api.classifyDeliveryAttempt(a.attempt,[evidence(order(),{fromCache:true})]),'uncertain');
assert.equal(api.classifyDeliveryAttempt(a.attempt,[evidence(order(),{hasPendingWrites:true})]),'uncertain');
assert.equal(api.classifyDeliveryAttempt(a.attempt,[evidence(order(),{data:{...order(),manual_contact_revision:order(2).manual_contact_revision}})]),'conflict');
assert.equal(api.classifyDeliveryAttempt(attempt([order(),order(2)]),[evidence(order()),evidence(order(2),{exists:false,data:undefined})]),'conflict');
assert.equal(api.classifyDeliveryAttempt(a.attempt,[]),'uncertain');
assert(api.sameDeliveryAttemptContext(a.attempt,'2026-12-11',null));
assert(!api.sameDeliveryAttemptContext(a.attempt,'2026-12-12',null));
assert(!api.sameDeliveryAttemptContext(a.attempt,'2026-12-11',stamp));
s.setItem(a.key,'corrupt');assert.throws(()=>api.finishDeliveryAttempt(s,a));assert.equal(s.getItem(a.key),'corrupt');
assert.throws(()=>api.listDeliveryAttempts(s,'owner-a'));
s.setItem(a.key,a.raw);api.finishDeliveryAttempt(s,a);assert.equal(s.getItem(a.key),null);assert.equal(s.getItem(b.key),b.raw);
assert.throws(()=>api.reserveDeliveryAttempt(s,'owner-a',attempt([order(),order()])));
assert.throws(()=>api.reserveDeliveryAttempt(s,'owner-a',attempt([{...order(),completed:true}])));
const platform={...order(),origin:'food99',order_id:'123456'};assert.throws(()=>api.reserveDeliveryAttempt(s,'owner-a',attempt([platform])));
platform.id=identity.deliveryImportDocumentId(platform);const c=api.reserveDeliveryAttempt(s,'owner-a',attempt([platform]));api.finishDeliveryAttempt(s,c);
const failure=new Memory();failure.setItem=()=>{throw Error('quota')};assert.throws(()=>api.reserveDeliveryAttempt(failure,'owner-a',attempt()));
assert.equal(failure.length,0);
const page=fs.readFileSync('app/entregas/nova/page.tsx','utf8'),store=fs.readFileSync('store/useAppStore.ts','utf8'),hook=fs.readFileSync('hooks/useDeliveryCreationRecovery.ts','utf8');
assert(page.indexOf('recovery.assertAvailable()')<page.indexOf('await findOrCreateCustomer('));
assert(page.includes('pendingAttempt=recovery.reserve(deliveriesToCreate,submittedDraftLink);\n          await addDeliveries(deliveriesToCreate);\n          if(!recovery.accountCurrent())return;'));
assert(page.includes('pendingAttempt=recovery.reserve([deliveryToCreate],submittedDraftLink);await addDelivery(deliveryToCreate);if(!recovery.accountCurrent())return;'));
assert(page.indexOf('localDraft.stop();\n      if(pendingAttempt)recovery.confirm(pendingAttempt);')>page.indexOf("markInboxDraft(inboxDay, inboxDraftId, 'launched')"));
assert(hook.includes('completedRef.current||lock.current')&&hook.includes('onRecovered();completedRef.current=true;setCompleted(true)'));
assert.equal((store.match(/delivery.source_system!=='dfl_site'&&delivery.manual_contact_revision/g)||[]).length,2);
assert(hook.includes('getDocFromServer')&&!hook.includes('kickManual')&&!hook.includes('findOrCreateCustomer'));
assert(hook.indexOf('sameDeliveryAttemptContext(entry.attempt')<hook.indexOf('await store.addDelivery('));
console.log('DELIVERY CREATION RECOVERY: durable per-account receipt, exact ACK, conflicts, retry identity, quota, no messaging replay PASS');
