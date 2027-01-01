'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),{createHash,webcrypto}=require('node:crypto');
function load(file,mocks={}){
 const out=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert(!(out.diagnostics||[]).some(d=>d.category===ts.DiagnosticCategory.Error),file);
 const m={exports:{}};
 new Function('require','module','exports','crypto',out.outputText)(id=>{if(id in mocks)return mocks[id];throw Error(id)},m,m.exports,webcrypto);
 return m.exports;
}
const finance=load('lib/delivery-finance.ts'),at=new Date().toISOString(),orderId='site_fixture',id='site-order-v1__'+orderId;
const cash={id,external_order_id:orderId,source_system:'dfl_site',fulfillment_mode:'delivery',payment_method:'dinheiro',is_paid:false,payment_state:'collect_on_delivery',value:63,customer_charge:63,change_for:100,site_order_status:'Pronto',site_order_commercial:{payment_method_raw:'Dinheiro',total:63,change_for:100}};
assert(finance.siteCashPixConversionEligible(cash));
for(const patch of [{is_paid:true},{is_paid:undefined},{payment_state:'paid'},{payment_method:'pix'},{fulfillment_mode:'external_delivery'},{site_payment_confirmed_at:at},{payment_splits:[{}]},{value:62},{customer_charge:64},{external_order_id:'wrong'},{site_order_status:'Cancelado'}])assert(!finance.siteCashPixConversionEligible({...cash,...patch}));
const proof=finance.buildSiteCashPixProof(cash,at),paid={...cash,payment_method:'pix',is_paid:true,payment_state:'paid',site_payment_confirmed_at:at,site_cash_pix_conversion_v1:proof};
assert.equal(proof.previous_change_for,100);
assert.deepEqual(finance.sitePixHashParts(paid,orderId,at,6300),[orderId,at,6300,'cash_to_pix_v1']);
assert.throws(()=>finance.sitePixHashParts(paid,orderId,at,6301));
assert.throws(()=>finance.sitePixHashParts({...paid,is_paid:false},orderId,at,6300));
const contracts=load('lib/integration/contracts.ts'),identity=load('lib/integration/identity.ts'),siteDeliveryId=v=>'site-order-v1__'+encodeURIComponent(v);
const builder=load('lib/integration/atomicPixRecord.ts',{'./contracts':contracts,'@/lib/phone':{explicitBrazilPhone:()=>null},'./site-order':{siteDeliveryId},'@/lib/delivery-finance':finance});
const rows=new Map(),ref='deliveries/'+id;
const db={collection:c=>({doc:i=>c+'/'+i}),runTransaction:async fn=>{
 const staged=new Map();
 const result=await fn({get:async key=>({exists:rows.has(key),data:()=>rows.get(key)}),create:(key,v)=>{assert(!rows.has(key));staged.set(key,v)},update:(key,v)=>staged.set(key,{...rows.get(key),...v})});
 for(const [k,v] of staged)rows.set(k,v);return result;
}};
const receiptIntegrity=load('lib/integration/server/receiptIntegrity.ts',{'node:crypto':{createHash}});
const receiver=load('lib/integration/server/sitePixConfirmation.ts',{'server-only':{},'node:crypto':{createHash},'./admin':{adminDb:db},'./receiptIntegrity':receiptIntegrity,'../identity':identity,'../site-order':{siteDeliveryId},'@/lib/delivery-finance':finance});
(async()=>{
 const out=await builder.buildAtomicSitePixRecord(paid,at);
 const hash='pix-entregas-v1-'+createHash('sha256').update(JSON.stringify([orderId,at,6300,'cash_to_pix_v1'])).digest('hex');
 assert.equal(out.event_id,hash);assert.equal(out.payload.cashToPixV1,true);
 const linkId=identity.externalIdentityLinkId({source_system:'dfl_site',external_entity_type:'order',external_entity_id:orderId});
 rows.set('integration_external_identities/'+linkId,{local_entity_id:id,external_entity_id:orderId,source_system:'dfl_site'});
 rows.set(ref,paid);
 const mirrorId='pix-site-v1-'+createHash('sha256').update(hash).digest('hex');
 const e={event_id:mirrorId,event_type:'order.payment_confirmed',source_system:'dfl_site',entity_type:'order',entity_id:orderId,causation_id:hash,occurred_at:at,schema_version:1,payload:{orderId,deliveryId:id,confirmedAt:at,amountCents:6300,method:'pix',paid:true,cashToPixV1:true}};
 const before=JSON.stringify([...rows]);await assert.rejects(receiver.consumeSitePixConfirmation({...e,causation_id:'pix-entregas-v1-'+'f'.repeat(64)}));assert.equal(JSON.stringify([...rows]),before);
 assert.deepEqual(await receiver.consumeSitePixConfirmation(e),{already_processed:false,cash_to_pix_confirmed:true});
 const final=rows.get(ref);assert.equal(final.site_order_commercial.payment_method_raw,'pix');assert.equal(final.site_order_commercial.change_for,undefined);assert.equal(final.site_cash_pix_ack_event_id,mirrorId);assert.deepEqual(final.site_cash_pix_conversion_v1,proof);
 assert.deepEqual(await receiver.consumeSitePixConfirmation(e),{already_processed:true,cash_to_pix_confirmed:true});assert.equal(rows.size,3);
 console.log('FIN01 ENTREGAS: eligibility, exact atomic event, mismatch and ACK replay PASS (synthetic transaction).');
})().catch(e=>{console.error(e);process.exitCode=1});
