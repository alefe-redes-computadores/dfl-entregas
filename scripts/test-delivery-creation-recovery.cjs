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
// P0: tentativas independentes não bloqueiam pedidos novos; a mesma identidade continua única.
const independent=api.reserveDeliveryAttempt(s,'owner-a',attempt([order(2)]));assert.equal(api.listDeliveryAttempts(s,'owner-a').length,2);
assert.throws(()=>api.reserveDeliveryAttempt(s,'owner-a',attempt([order(2)])),/já reservada/);
api.finishDeliveryAttempt(s,independent);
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
// Entrega pela plataforma com recebimento da loja precisa sobreviver à tentativa local.
for(const [patch,accepted] of [
  [{fulfillment_mode:'external_delivery',logistics_provider:'ifood',receipt_authority:'store',payment_method:'pix',payment_state:'paid',is_paid:true},true],
  [{fulfillment_mode:'external_delivery',receipt_authority:'store',payment_method:null,payment_state:'platform_managed',is_paid:false},false],
  [{fulfillment_mode:'counter',receipt_authority:'store'},false],
  [{fulfillment_mode:'external_delivery',receipt_authority:'platform'},false],
  // Pago pela plataforma com entrega DFL: registro comum, sem forma inventada.
  [{origin:'ifood',fulfillment_mode:'delivery',route_id:'route-fixture',receipt_authority:'platform',payment_method:null,payment_state:'paid',is_paid:true},true],
  [{origin:'ifood',fulfillment_mode:'delivery',route_id:'route-fixture',receipt_authority:'platform',payment_method:null,payment_state:'paid',is_paid:true,platform_informed_method:'cartao'},true],
  [{origin:'loja',fulfillment_mode:'delivery',route_id:'route-fixture',receipt_authority:'platform',payment_method:null,payment_state:'paid',is_paid:true},false],
  [{origin:'ifood',fulfillment_mode:'delivery',route_id:'route-fixture',payment_method:null,payment_state:'paid',is_paid:true},false]]){
  const memory=new Map(),storage={get length(){return memory.size},key:i=>[...memory.keys()][i]??null,getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,String(v)),removeItem:k=>memory.delete(k)};
  const reserve=()=>api.reserveDeliveryAttempt(storage,'owner-receipt',attempt([{...order(90),...patch}]));
  if(accepted)assert.doesNotThrow(reserve,'recebimento pela loja aceito no cadastro');else assert.throws(reserve,/inválida/,JSON.stringify(patch));
}
const placeChoice={placeId:'place-'+'a'.repeat(64),bindingId:'destination-'+'b'.repeat(64),unitId:'unit-'+'c'.repeat(64),customerId:'fixture-client',addressId:'addr-secondary',addressSnapshot:'Rua Teste, 2',unitLabel:'Torre B · Apartamento 202'};
const placeOrder={...order(44),fulfillment_mode:'delivery',route_id:'route-fixture',customer_id:placeChoice.customerId,address_string:placeChoice.addressSnapshot,selected_place:placeChoice};
const placeAttempt=api.reserveDeliveryAttempt(s,'owner-place',attempt([placeOrder]));assert.deepEqual(api.listDeliveryAttempts(s,'owner-place')[0].attempt.orders[0].selected_place,placeChoice);
const placeLink={id:'order-fixture',delivery_id:placeOrder.id,place_id:placeChoice.placeId,unit_id:placeChoice.unitId,customer_id:placeChoice.customerId,address_id:placeChoice.addressId,address_snapshot:placeChoice.addressSnapshot};
assert.equal(api.classifyDeliveryAttempt(placeAttempt.attempt,[evidence(placeOrder,{placeLink})]),'confirmed');
assert.equal(api.classifyDeliveryAttempt(placeAttempt.attempt,[evidence(placeOrder,{placeLink:{...placeLink,unit_id:'wrong'}})]),'conflict');
assert.equal(api.classifyDeliveryAttempt(placeAttempt.attempt,[evidence(placeOrder)]),'conflict');
assert.equal(api.classifyDeliveryAttempt(placeAttempt.attempt,[evidence(placeOrder,{exists:false,data:undefined,placeLink})]),'conflict');
assert.throws(()=>api.reserveDeliveryAttempt(s,'owner-invalid',attempt([{...placeOrder,customer_id:'other'}])));
const platform={...order(),origin:'food99',order_id:'123456'};assert.throws(()=>api.reserveDeliveryAttempt(s,'owner-a',attempt([platform])));
platform.id=identity.deliveryImportDocumentId(platform);const c=api.reserveDeliveryAttempt(s,'owner-a',attempt([platform]));api.finishDeliveryAttempt(s,c);
const failure=new Memory();failure.setItem=()=>{throw Error('quota')};assert.throws(()=>api.reserveDeliveryAttempt(failure,'owner-a',attempt()));
assert.equal(failure.length,0);
const page=fs.readFileSync('app/entregas/nova/page.tsx','utf8'),store=fs.readFileSync('store/useAppStore.ts','utf8'),hook=fs.readFileSync('hooks/useDeliveryCreationRecovery.ts','utf8');
assert(page.indexOf('recovery.assertAvailable()')<page.indexOf('await findOrCreateCustomer('));
assert(page.includes('pendingAttempt=recovery.reserve(deliveriesToCreate,submittedDraftLink,originalInboxLink.current);\n          await addDeliveries(deliveriesToCreate);\n          if(!recovery.accountCurrent())return;'));
assert(page.includes('pendingAttempt=recovery.reserve([deliveryToCreate],submittedDraftLink,originalInboxLink.current);await addDelivery(deliveryToCreate);if(!recovery.accountCurrent())return;'));
assert(page.indexOf('localDraft.stop();\n      if(pendingAttempt)recovery.confirm(pendingAttempt);')>page.indexOf('await addDeliveries(deliveriesToCreate)'));
assert(hook.indexOf('finishLinkedInboxDraft(localStorage,entry.attempt.inbox')<hook.indexOf('finishDeliveryAttempt(localStorage,entry)'));
const inboxApi=load('lib/delivery-inbox.ts',name=>{
 if(name==='@/lib/operation/delivery-import-identity')return identity;
 if(name==='@/lib/ifood-parser-quality'||name==='@/lib/operation/marketplace-text-parser')return new Proxy({},{get:()=>()=>{throw Error('unexpected parser invocation');}});
 throw Error('unexpected dependency '+name);
});
const link={dayKey:'2026-12-11',id:'inbox-synthetic-1',createdAt:stamp,source:'whatsapp'};
const row={...link,status:'ready',rawText:'synthetic',parsed:{},missingFields:[],confidence:100,updatedAt:stamp};
const inboxKey=inboxApi.DELIVERY_INBOX_PREFIX+link.dayKey;
const inboxState={version:1,dayKey:link.dayKey,drafts:[row,{...row,id:'inbox-synthetic-2'}]};
s.setItem(inboxKey,JSON.stringify(inboxState));
inboxApi.finishLinkedInboxDraft(s,link,[order().id]);
const launched=s.getItem(inboxKey),rows=JSON.parse(launched).drafts;
assert.equal(rows[0].status,'launched');assert.deepEqual(rows[0].launchedDeliveryIds,[order().id]);
assert.equal(rows[1].status,'ready');
inboxApi.finishLinkedInboxDraft(s,link,[order().id]);assert.equal(s.getItem(inboxKey),launched);
assert.throws(()=>inboxApi.finishLinkedInboxDraft(s,link,[order(2).id]));assert.equal(s.getItem(inboxKey),launched);
s.setItem(inboxKey,JSON.stringify({...inboxState,drafts:[{...row,source:'loja'}]}));
assert.throws(()=>inboxApi.finishLinkedInboxDraft(s,link,[order().id]));assert.equal(JSON.parse(s.getItem(inboxKey)).drafts[0].status,'ready');
s.setItem(inboxKey,'corrupt');assert.throws(()=>inboxApi.finishLinkedInboxDraft(s,link,[order().id]));assert.equal(s.getItem(inboxKey),'corrupt');
const inboxAttempt=api.reserveDeliveryAttempt(s,'owner-a',{...attempt(),inbox:link});assert.deepEqual(inboxAttempt.attempt.inbox,link);api.finishDeliveryAttempt(s,inboxAttempt);
// P0 (bloqueio por tentativa): a conclusão fica ligada ao raw da tentativa recuperada,
// some assim que ela sai do armazenamento local e nunca bloqueia novas tentativas.
assert(hook.includes('completedRawRef.current!==null||lock.current'));
assert(hook.includes('markCompleted(entry)')&&hook.includes('completedRawRef.current=null;setCompletedRaw(null)'));
assert(hook.includes('completed:completedRaw!==null'));
assert(!/completedRef\.current\s*\|\||setCompleted\(true\)/.test(hook));
assert(!/entries\.length\s*>\s*0/.test(hook.match(/suspended:[^,]*/)?.[0]||''));
assert(!/recovery\.entries\.length\s*>\s*0/.test(page));
assert(api.requiresConfirmedCreation(order()));
assert(!api.requiresConfirmedCreation({...order(),manual_contact_revision:undefined}));
assert(!api.requiresConfirmedCreation({...order(),source_system:'dfl_site'}));
assert.equal(api.deliveryAttemptWriter(attempt()),'single');
assert.equal(api.deliveryAttemptWriter(attempt([{...order(),origin:'ifood'}])),'batch');
assert.equal(api.deliveryAttemptWriter({...attempt(),writer:'batch'}),'batch');
assert.throws(()=>api.reserveDeliveryAttempt(s,'owner-a',{...attempt([order(),order(2)]),writer:'single'}));
const newer={...order(),value:99},existing=[newer];
assert.strictEqual(api.appendConfirmedCreations(existing,[order()]),existing);
assert.deepEqual(api.appendConfirmedCreations(existing,[order(2),order(2),order()]),[order(2),newer]);
const single=store.slice(store.indexOf('      addDelivery: async'),store.indexOf('      addDeliveries: async'));
const batch=store.slice(store.indexOf('      addDeliveries: async'),store.indexOf('      // R66:'));
assert(single.includes('const confirmOnly=requiresConfirmedCreation(delivery)')&&single.includes('if(!confirmOnly)set(')&&single.includes('|| confirmOnly)'));
assert(batch.includes('const confirmOnly=prepared.some(requiresConfirmedCreation)')&&batch.includes('if(!confirmOnly)set(')&&batch.includes('if (confirmOnly || realRouteIds.length'));
for(const source of [single,batch])assert(source.indexOf(",'confirmed');")===-1||source.includes('appendConfirmedCreations'));
assert(single.indexOf('appendConfirmedCreations(current,[deliveryWithTimestamp])')>single.indexOf("finishOperationalWrite(actorUid, r230DeliveryReceipt, 'confirmed')"));
assert(batch.indexOf('appendConfirmedCreations(current,prepared)')>batch.indexOf("finishOperationalWrite(batchActorUid, batchReceipt, 'confirmed')"));
assert(hook.includes("deliveryAttemptWriter(entry.attempt)==='single'"));
assert(hook.includes('getDocFromServer')&&!hook.includes('kickManual')&&!hook.includes('findOrCreateCustomer'));
assert(hook.indexOf('sameDeliveryAttemptContext(entry.attempt')<hook.indexOf('await store.addDelivery('));
console.log('DELIVERY CREATION RECOVERY: durable per-account receipt, exact ACK, conflicts, retry identity, quota, no messaging replay PASS');

const external={...order(91),origin:'ifood',fulfillment_mode:'external_delivery',payment_method:null,payment_state:'platform_managed',is_paid:false};
const externalStorage=new Memory();
assert.equal(api.reserveDeliveryAttempt(externalStorage,'platform-owner',attempt([external])).attempt.orders[0].payment_method,null);
assert.throws(()=>api.reserveDeliveryAttempt(new Memory(),'owner-null',attempt([{...external,origin:'loja',fulfillment_mode:'counter'}])),/inválida/);
assert.throws(()=>api.reserveDeliveryAttempt(new Memory(),'owner-paid',attempt([{...external,is_paid:true}])),/inválida/);
assert.throws(()=>api.reserveDeliveryAttempt(new Memory(),'owner-change',attempt([{...external,change_for:100}])),/inválida/);
console.log('External marketplace creation receipt: explicit responsibility without fake method or settlement PASS');

// Financial preflight must precede any customer side effect and both durable reservations.
const financialPreflight=page.indexOf('try{await assertNewFinancialEncodingAuthorized();}');
assert(financialPreflight>page.indexOf('submittedDraftLink=localDraft.persist(true)'));
for(const marker of ['await findOrCreateCustomer(','pendingAttempt=recovery.reserve(deliveriesToCreate','pendingAttempt=recovery.reserve([deliveryToCreate]'])assert(financialPreflight<page.indexOf(marker)&&page.indexOf(marker)>0,marker);
assert(page.includes('if(externalCourier&&platformManaged){\n        try{await assertNewFinancialEncodingAuthorized();}')&&page.includes('Cadastro pela plataforma temporariamente indisponível.'));
assert(single.includes('if(newFinancialEncoding(delivery))await assertNewFinancialEncodingAuthorized();'));
assert(batch.includes('if(items.some(newFinancialEncoding))await assertNewFinancialEncodingAuthorized();'));
console.log('Financial admission precedes customer/receipt creation; authoritative store guards retained PASS');

// P0 release: liberar somente com prova de não gravação; arquiva o original sem perda.
{const r=new Memory();const e=api.reserveDeliveryAttempt(r,'owner-r',attempt([order(9)]));
const foreign={id:order(9).id,exists:true,fromCache:false,hasPendingWrites:false,data:{id:order(9).id,created_at:'2026-01-01T00:00:00.000Z',manual_contact_revision:'bot-v1-ffffffff-ffff-4fff-8fff-ffffffffffff'}};
const own={id:order(9).id,exists:true,fromCache:false,hasPendingWrites:false,data:{id:order(9).id,created_at:stamp,manual_contact_revision:order(9).manual_contact_revision}};
const cached={id:order(9).id,exists:false,fromCache:true,hasPendingWrites:false};
assert.equal(api.deliveryAttemptNotWritten(e.attempt,[foreign]),true);
assert.equal(api.deliveryAttemptNotWritten(e.attempt,[own]),false);
assert.equal(api.deliveryAttemptNotWritten(e.attempt,[cached]),false);
assert.throws(()=>api.releaseUnwrittenDeliveryAttempt(r,e,[own]),/pode ter ocorrido/);
assert.equal(r.getItem(e.key),e.raw);
api.releaseUnwrittenDeliveryAttempt(r,e,[foreign]);
assert.equal(api.listDeliveryAttempts(r,'owner-r').length,0);
const archived=[...r.map.entries()].find(([k])=>k.includes('delivery-creation-released'));assert(archived&&archived[1]===e.raw);
const fresh=api.reserveDeliveryAttempt(r,'owner-r',attempt([order(10)]));assert.equal(api.listDeliveryAttempts(r,'owner-r').length,1);api.finishDeliveryAttempt(r,fresh);}
