#!/usr/bin/env node
/* Trava de revisão comercial: endpoint real do Entregas, banco em memória e assinatura real.
 * Se o repositório do Site estiver ao lado (DFL_SITE_REPO), o cliente real do Site é quem chama. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process'),ts=require('typescript');
const root=path.resolve(__dirname,'..');
const secret='fixture-only-secret';process.env.DFL_INTEGRATION_SIGNING_SECRET=secret;
const db=new Map();
const ref=(c,id)=>({key:c+'/'+id});
const adminDb={collection:c=>({doc:id=>ref(c,id)}),async runTransaction(fn){
  const writes=[];
  const tx={get:async r=>{const v=db.get(r.key);return {exists:Boolean(v),data:()=>v&&structuredClone(v)};},
    set:(r,v)=>writes.push([r.key,v]),update:(r,v)=>writes.push([r.key,{...db.get(r.key),...v}])};
  const out=await fn(tx);for(const [k,v] of writes)db.set(k,v);return out;
}};
const mocks={'server-only':{},'node:crypto':crypto,'./admin':{adminDb},'@/lib/integration/server/admin':{adminDb},
  'next/server':{NextResponse:{json:(body,init={})=>new Response(JSON.stringify(body),{status:init.status||200,headers:init.headers})}}};
const cache=new Map();
function load(file,source){
  if(cache.has(file)&&!source)return cache.get(file).exports;
  const m={exports:{}};cache.set(file,m);
  const code=ts.transpileModule(source??fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText;
  new Function('require','module','exports',code)(name=>{
    if(name in mocks)return mocks[name];
    if(!name.startsWith('.')&&!name.startsWith('@/'))return require(name);
    const base=name.startsWith('@/')?path.join(root,name.slice(2)):path.resolve(path.dirname(file),name);
    return load([base+'.ts',base+'.tsx',path.join(base,'index.ts')].find(fs.existsSync));
  },m,m.exports);
  return m.exports;
}
const route=load(path.join(root,'app/api/integration/commercial-revision-fence/route.ts'));
const {siteDeliveryId}=load(path.join(root,'lib/integration/site-order.ts'));
const orderId='fixture-order-01',deliveryKey='deliveries/'+siteDeliveryId(orderId);
const fence={orderId,eventId:`evt-v1__order.updated__${orderId}__commercial-1`,revision:1,baseCents:5000,nextCents:6200};
const call=async (url,init)=>route.POST(new Request(url,init));
function direct(body,{tamper=false}={}){
  const raw=JSON.stringify(body),timestamp=new Date().toISOString();
  const signature='sha256='+crypto.createHmac('sha256',tamper?'outro':secret).update(`${timestamp}.${raw}`).digest('hex');
  return call('https://fixture.invalid/api/integration/commercial-revision-fence',{method:'POST',body:raw,headers:{'x-dfl-event-id':body.eventId,'x-dfl-timestamp':timestamp,'x-dfl-signature':signature}});
}
const seed=extra=>{db.clear();db.set(deliveryKey,{source_system:'dfl_site',external_order_id:orderId,value:50,completed:false,site_order_status:'Em preparo',...extra});};
(async()=>{
  seed();
  let res=await direct({...fence,action:'reserve'},{tamper:true});
  assert.equal(res.status,401);assert.equal(db.get(deliveryKey).site_commercial_revision_fence,undefined,'assinatura inválida não grava');
  res=await direct({...fence,action:'reserve'});
  assert.equal(res.status,200);assert.equal((await res.json()).state,'reserved');assert.equal(res.headers.get('x-dfl-event-id'),fence.eventId);
  assert.equal(db.get(deliveryKey).site_commercial_revision_fence.eventId,fence.eventId);
  assert.equal((await (await direct({...fence,action:'reserve'})).json()).state,'reserved','repetição é idempotente');
  res=await direct({...fence,nextCents:9900,action:'reserve'});assert.equal(res.status,409,'mesmo evento com outro conteúdo é conflito');
  res=await direct({...fence,action:'release'});assert.equal((await res.json()).state,'released');
  assert.equal(db.get(deliveryKey).site_commercial_revision_fence,null);
  assert.equal((await direct({...fence,action:'reserve'})).status,409,'liberada não volta a reservar');
  seed({is_paid:true});
  assert.equal((await (await direct({...fence,action:'reserve'})).json()).error,'REVISION_PAYMENT_REVIEW','pago não muda de valor sem conferência');
  seed({route_id:'r1'});db.set('routes/r1',{status:'aberta',started_at:'2026-12-22T20:00:00Z'});
  assert.equal((await (await direct({...fence,action:'reserve'})).json()).error,'REVISION_OPERATIONAL_CONFLICT','rota na rua não aceita revisão');

  const site=process.env.DFL_SITE_REPO||path.resolve(root,'../da-familia-lanches-v2');
  const sitePath='src/lib/integration/server/commercialRevisionFence.ts';
  let client=null;
  for(const rev of [process.env.DFL_SITE_REF,'FETCH_HEAD','HEAD'].filter(Boolean))
    try{client={rev,source:cp.execFileSync('git',['-C',site,'show',`${rev}:${sitePath}`],{stdio:['ignore','pipe','ignore']}).toString()};break;}catch{}
  if(!client){console.log('ONE revision fence PASS (cliente do Site ausente: par não exercitado)');return;}
  const signatureSource=cp.execFileSync('git',['-C',site,'show',`${client.rev}:src/lib/integration/server/signature.ts`]).toString();
  mocks['./config']={assertRelayRuntimeReady:()=>({targetUrl:'https://fixture.invalid/api/integration/events',signingSecret:secret,requestTimeoutMs:5000})};
  mocks['./signature']=load(path.join(root,'__site_signature.ts'),signatureSource);
  const siteClient=load(path.join(root,'__site_fence.ts'),client.source);
  delete mocks['./signature'];
  global.fetch=(url,init)=>call(String(url),{method:init.method,headers:init.headers,body:init.body});
  seed();
  await siteClient.sendRevisionFence(fence,'reserve');
  assert.equal(db.get(deliveryKey).site_commercial_revision_fence.eventId,fence.eventId);
  await siteClient.sendRevisionFence(fence,'release');
  assert.equal(db.get(deliveryKey).site_commercial_revision_fence,null);
  seed({is_paid:true});
  await assert.rejects(siteClient.sendRevisionFence(fence,'reserve'),/REVISION_PAYMENT_REVIEW/);
  console.log('ONE revision fence PASS (par real com o cliente do Site)');
})().catch(error=>{console.error(error);process.exit(1);});
