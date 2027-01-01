'use strict';
// Chave copiada e "já paguei" são avisos do cliente: gravam o horário e nunca confirmam o pagamento.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),crypto=require('node:crypto');
const rows=new Map();
const doc=(c,id)=>({key:c+'/'+id});
const snap=k=>({exists:rows.has(k),data:()=>rows.has(k)?structuredClone(rows.get(k)):undefined});
const adminDb={collection:c=>({doc:id=>doc(c,id)}),runTransaction:async fn=>fn({get:async r=>snap(r.key),update:(r,v)=>rows.set(r.key,{...rows.get(r.key),...v}),create:(r,v)=>{assert(!rows.has(r.key));rows.set(r.key,v);}})};
const ROOT=path.resolve(__dirname,'..'),cache=new Map();
const stubs={'server-only':{},'./admin':{adminDb},'./receiptIntegrity':{integrationEventFingerprint:e=>JSON.stringify(e),assertIntegrationReceipt:(e,seen)=>assert.equal(seen.event_fingerprint_v1,JSON.stringify(e))},
  '../identity':{externalIdentityLinkId:({external_entity_id})=>external_entity_id,INTEGRATION_COLLECTIONS:{inbox:'inbox',identities:'links'}},'../site-order':{siteDeliveryId:id=>'site-order-v1__'+id}};
function load(file){
  if(cache.has(file))return cache.get(file).exports;
  const module={exports:{}};cache.set(file,module);
  const out=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  new Function('require','module','exports',out.outputText)(n=>n.startsWith('node:')?require(n):stubs[n]??assert.fail('módulo inesperado '+n),module,module.exports);
  return module.exports;
}
const {consumeSitePixSignal}=load(path.join(ROOT,'lib/integration/server/sitePixCopy.ts'));
const order='pedido-1',delivery='site-order-v1__'+order,hash=crypto.createHash('sha256').update(order).digest('hex');
const event=(type,prefix,field,at)=>({event_id:prefix+hash,event_type:type,source_system:'dfl_site',entity_type:'order',entity_id:order,schema_version:1,occurred_at:at,payload:{orderId:order,deliveryId:delivery,[field]:at}});
(async()=>{
  rows.set('links/'+order,{local_entity_id:delivery,external_entity_id:order,source_system:'dfl_site'});
  rows.set('deliveries/'+delivery,{source_system:'dfl_site',external_order_id:order,payment_method:'pix',is_paid:false,payment_state:'pending'});
  const at=new Date(Date.now()-60000).toISOString();
  const informed=event('order.pix_payment_informed','pix-informed-v1-','informedAt',at);
  assert.equal((await consumeSitePixSignal(informed)).already_processed,false);
  assert.equal((await consumeSitePixSignal(informed)).already_processed,true);
  await consumeSitePixSignal(event('order.pix_key_copied','pix-copy-v1-','copiedAt',at));
  const saved=rows.get('deliveries/'+delivery);
  assert.equal(saved.site_pix_informed_at,at);assert.equal(saved.site_pix_key_copied_at,at);
  assert.equal(saved.is_paid,false);assert.equal(saved.payment_state,'pending');
  await assert.rejects(consumeSitePixSignal({...informed,event_id:'outro'}),/Aviso de pagamento Pix inválido/);
  rows.get('deliveries/'+delivery).payment_method='dinheiro';
  await assert.rejects(consumeSitePixSignal(informed),/diverge/);
  console.log('Avisos de Pix do Site: gravação única, sem confirmar pagamento PASS');
})().catch(e=>{console.error(e);process.exit(1)});
