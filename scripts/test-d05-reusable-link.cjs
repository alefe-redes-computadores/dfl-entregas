// D05: link reutilizável durante o pedido e por 48 h após o encerramento; uso único preservado.
const fs=require('fs'),path=require('path'),assert=require('assert'),ts=require('typescript'),crypto=require('crypto');
const root=path.resolve(__dirname,'..'),cache={};
const docs=new Map();let beforeTransaction=null;
const ref=(c,id)=>({id,path:`${c}/${id}`,get:async()=>snap(ref(c,id))});
const snap=r=>({id:r.id,exists:docs.has(r.path),data:()=>docs.has(r.path)?{...docs.get(r.path)}:undefined});
const adminDb={collection:c=>({doc:id=>ref(c,id),where:()=>({limit:()=>({get:async()=>({size:0,docs:[]})})})}),
  runTransaction:async fn=>{if(beforeTransaction){const f=beforeTransaction;beforeTransaction=null;f();}return fn({get:async r=>snap(r),set:(r,v)=>docs.set(r.path,v),
    create:(r,v)=>{assert(!docs.has(r.path));docs.set(r.path,v);},update:(r,v)=>docs.set(r.path,{...docs.get(r.path),...v})})}};
function load(file){if(cache[file])return cache[file].exports;const m={exports:{}};cache[file]=m;
  const out=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:1,target:9,esModuleInterop:true}}).outputText;
  new Function('require','module','exports',out)(id=>{if(id==='server-only')return {};if(id==='@/lib/integration/server/admin')return {adminDb};
    const base=id.startsWith('@/')?path.join(root,id.slice(2)):id.startsWith('.')?path.join(path.dirname(file),id):null;
    if(!base)return require(id);return load(fs.existsSync(base+'.ts')?base+'.ts':path.join(base,'index.ts'));},m,m.exports);return m.exports;}
const core=load(path.join(root,'lib/tracking/gate1/core.ts'));
const storage=load(path.join(root,'lib/tracking/gate1/storage.ts'));
const H=3600_000,iso=ms=>new Date(ms).toISOString();
(async()=>{
  assert.strictEqual(core.reusableAccessEndsAt({completed:false}),Infinity,'pedido aberto não vence');
  assert.strictEqual(core.reusableAccessEndsAt({completed:true,completed_at:iso(1000)}),1000+48*H);
  assert.strictEqual(core.reusableAccessEndsAt({completed:true}),0,'encerrado sem horário não fica aberto');

  docs.set('deliveries/delivery1',{origin:'loja',completed:false,tenant_id:'t',order_id:'1'});
  const c={tenant:'t',eligible_origins:['manual'],link_policy:'reusable_v1'};
  const input={tenant:'t',deliveryId:'delivery1',actorUid:'o',ttlMinutes:90,c};
  docs.set('deliveries/race',{origin:'loja',completed:false,tenant_id:'t',order_id:'race'});
  beforeTransaction=()=>docs.set('deliveries/race',{...docs.get('deliveries/race'),completed:true,completed_at:iso(Date.now())});
  assert.strictEqual((await storage.issueGrant({...input,deliveryId:'race',idempotencyKey:'x'.repeat(16),reusable:true})).state,'invalid','completion between inspection and transaction blocks issuance');
  assert.equal([...docs.keys()].filter(key=>key.startsWith('tracking_grants_v1/')).length,0);
  const first=await storage.issueGrant({...input,idempotencyKey:'k'.repeat(16),reusable:true});
  assert.strictEqual(first.state,'issued');
  assert(Math.abs(Date.parse(first.expires_at)-Date.now()-30*24*H)<60_000,'credencial vale no máximo 30 dias');
  const a=await storage.exchangeToken('t',first.token),b=await storage.exchangeToken('t',first.token);
  assert(a.session_token&&b.session_token&&a.session_token!==b.session_token,'o mesmo link abre de novo');
  assert(Date.parse(a.expires_at)-Date.now()<=30*60_000);
  const again=await storage.issueGrant({...input,idempotencyKey:'r'.repeat(16),reusable:true});
  assert.strictEqual(again.state,'issued');
  assert((await storage.exchangeToken('t',first.token)).session_token,'reenvio não invalida o anterior');
  assert.strictEqual(await storage.exchangeToken('t','z'.repeat(43)),null,'token desconhecido não revela motivo');

  const set=data=>docs.set('deliveries/delivery1',{...docs.get('deliveries/delivery1'),...data});
  set({completed:true,completed_at:iso(Date.now()-47*H)});
  assert((await storage.exchangeToken('t',first.token)).session_token,'47 h após concluir ainda consulta');
  set({completed_at:iso(Date.now()-49*H)});
  assert.deepStrictEqual(await storage.exchangeToken('t',first.token),{closed:'expired'});
  set({completed:false,completed_at:null});
  assert((await storage.exchangeToken('t',first.token)).session_token,'desfazer a baixa reabre');

  // Pedido abandonado: a credencial vence em 30 dias, o pedido não muda e só a loja renova.
  const order={...docs.get('deliveries/delivery1')},clock=Date.now;
  Date.now=()=>clock()+30*24*H+1000;
  assert.deepStrictEqual(await storage.exchangeToken('t',first.token),{closed:'expired'});
  assert.deepStrictEqual(docs.get('deliveries/delivery1'),order,'expirar não altera o pedido');
  const renewed=await storage.issueGrant({...input,idempotencyKey:'n'.repeat(16),reusable:true});
  assert((await storage.exchangeToken('t',renewed.token)).session_token,'renovação pela loja');
  assert.deepStrictEqual(await storage.exchangeToken('t',first.token),{closed:'expired'},'renovar não ressuscita a antiga');
  Date.now=()=>clock()+30*24*H-60_000;
  assert(Date.parse((await storage.exchangeToken('t',first.token)).expires_at)<=clock()+30*24*H+1000,'sessão não passa da credencial');
  Date.now=clock;
  // R17: quem saiu da tela da emissão ainda revoga, porque o servidor devolve o identificador do acesso ativo ao dono.
  const key=core.canonicalOrderKey({...docs.get('deliveries/delivery1'),id:'delivery1'});
  assert.strictEqual((await storage.linkHealth('t',key)).grant_id,first.grant_id,'acesso ativo identificável para revogar');
  const page=fs.readFileSync(path.join(root,'app/mais/acompanhamento/page.tsx'),'utf8');
  assert(/link\?\.state==='active'\?inspection\.link\.grant_id/.test(page)&&page.includes('{activeGrantId&&<button'),'a tela oferece revogar o link ativo');
  assert.strictEqual((await storage.revokeGrant({tenant:'t',grantId:first.grant_id,actorUid:'o',reason:'admin_action',idempotencyKey:'v'.repeat(16)})).state,'revoked');
  assert.deepStrictEqual(await storage.exchangeToken('t',first.token),{closed:'revoked'});
  assert.deepStrictEqual(await storage.exchangeToken('t',again.token),{closed:'revoked'},'revogar derruba todos');

  // Sem a capacidade, continua de uso único.
  docs.set('deliveries/delivery2',{origin:'loja',completed:false,tenant_id:'t',order_id:'2'});
  const single=await storage.issueGrant({...input,deliveryId:'delivery2',idempotencyKey:'s'.repeat(16)});
  assert(single.expires_at);
  assert((await storage.exchangeToken('t',single.token)).session_token);
  assert.strictEqual(await storage.exchangeToken('t',single.token),null);
  console.log('D05 link reutilizável: OK');
})().catch(e=>{console.error(e);process.exit(1);});
