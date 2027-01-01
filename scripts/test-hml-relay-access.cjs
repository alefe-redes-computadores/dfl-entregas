// Encaminhamento HML: só na homologação, só conta admitida, só para o Site de homologação.
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const m={exports:{}};new Function('module','exports','require',ts.transpileModule(fs.readFileSync('lib/tracking/hml/policy.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(m,m.exports,require);
const {hmlRelayAccess}=m.exports;
const env={DFL_HML_TRACKING_ENABLED:'1',DFL_TRACKING_TENANT_ID:'DFL_HML_A',DFL_TRACKING_HML_OWNER_OPT_IN:'1',NEXT_PUBLIC_FIREBASE_PROJECT_ID:'dfl-finance',
 DFL_TRACKING_HML_TESTER_UIDS:'contaTeste01',DFL_SITE_INTEGRATION_URL:'https://dfl-site-tracking-hml.vercel.app/api/integration/events'};
const ok=(patch={},uid='contaTeste01',project='dfl-finance')=>hmlRelayAccess({...env,...patch},uid,project).allowed;
assert.equal(ok(),true);
assert.equal(ok({},'outraConta01'),false,'conta fora da lista');
assert.equal(ok({DFL_TRACKING_HML_REVOKED_UIDS:'contaTeste01'}),false,'revogada');
assert.equal(ok({DFL_HML_TRACKING_ENABLED:'0'}),false);
assert.equal(ok({},'contaTeste01','dfl-painel'),false,'credencial que não é de homologação');
for(const url of ['','https://dafamilialanches.com.br/api','https://www.dafamilialanches.com.br/api','http://dfl-site-tracking-hml.vercel.app/x','https://dfl-site-tracking-hml.vercel.app.evil.com/x','https://da-familia-lanches.vercel.app/x'])
 assert.equal(ok({DFL_SITE_INTEGRATION_URL:url}),false,'destino '+url);
const route=fs.readFileSync('app/api/internal/hml-relay/route.ts','utf8');
assert(route.includes('if (!hmlBuildEnabled(env)) return')&&route.includes("collection('hml_revoked_uids')")&&!/notifyManual|Messaging/i.test(route),'sem mensagens; revogação conferida');
// A rota de verdade, com Firebase simulado: quem passa, quem é recusado e o que ela chega a executar.
(async()=>{
 const load=(world)=>{const mod={exports:{}};const fake={
   'server-only':{},'next/server':{NextResponse:{json:(body,init)=>({status:init.status,body})}},
   '@/lib/integration/server/admin':{adminApp:{options:{}},
     adminAuth:{verifyIdToken:async(token,checkRevoked)=>{world.checkRevoked=checkRevoked;if(token!=='bom')throw Error('token');return{uid:world.uid,email:'Teste@Exemplo.com'};}},
     adminDb:{collection:name=>({doc:id=>({get:async()=>{const data=world.db[name+'/'+id];return{exists:data!==undefined,data:()=>data};}}),where:(field,op,value)=>({limit:()=>({get:async()=>({docs:(name==='integration_outbox'?world.outbox||[]:[]).filter(e=>e[field]===value).map(e=>({data:()=>({...e})}))})})})})}},
   '@/lib/integration/server/reverseReconciler':{reconcileReverseTrackingOutbox:async(o)=>{world.reconcile.push(o);return{ok:true,eventIds:['e1']};}},
   '@/lib/integration/server/reverseRelay':{drainReverseIntegrationEventIds:async(ids)=>{world.drained.push(ids);for(const e of world.outbox||[])if(ids.includes(e.event_id))e.status=world.siteDown?'failed':'sent';return{ok:true,sent:ids.length,failed:0,unsettled:0,results:ids.map(eventId=>({eventId,claimed:true,ok:!world.siteDown}))};}},
   '@/lib/integration/site-order':{isSiteDeliveryId:v=>typeof v==='string'&&v.startsWith('site-order-v1__')},
   '@/lib/tracking/hml/policy':m.exports};
  new Function('module','exports','require','process',ts.transpileModule(route,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(mod,mod.exports,name=>{if(!(name in fake))throw Error('import inesperado '+name);return fake[name];},{env:world.env});
  return mod.exports.POST;};
 const call=async(patch={},token='bom')=>{const world={uid:'contaTeste01',db:{},reconcile:[],drained:[],env:{...env,FIREBASE_SERVICE_ACCOUNT_JSON:'{"project_id":"dfl-finance"}'},...patch};
  const res=await load(world)({headers:{get:name=>name==='x-dfl-pix-delivery'?(world.pixHeader||null):token?'Bearer '+token:''}});return{status:res.status,body:res.body,world};};
 const ran=r=>r.world.reconcile.length+r.world.drained.length;
 const good=await call();
 assert.equal(good.status,200);assert(Array.isArray(good.body.orders),'evidência por pedido');assert.equal(good.world.checkRevoked,true,'sessão revogada ou conta desativada é recusada');
 assert.deepEqual({...good.world.reconcile[0]},{tracking:true,recovery:false,analytics:false,activeLimit:40},'escopo mínimo: só acompanhamento');
 for(const [label,result,status] of [
  ['produção',await call({env:{...env,DFL_HML_TRACKING_ENABLED:''}}),404],['sem sessão',await call({},''),401],['sessão inválida',await call({},'ruim'),401],
  ['conta fora da lista',await call({uid:'outraConta01'}),403],
  ['revogada no banco',await call({db:{'hml_revoked_uids/contaTeste01':{}}}),403],
  ['liberação desativada',await call({db:{'hml_admins/teste@exemplo.com':{active:false}}}),403],
  ['envio real ligado',await call({env:{...env,FIREBASE_SERVICE_ACCOUNT_JSON:'{"project_id":"dfl-finance"}',DFL_BOT_PIX_CONFIRMATION_V2_ENABLED:'true'}}),403],
  ['espelho Pix com destino que não é o Site de homologação',await call({env:{...env,FIREBASE_SERVICE_ACCOUNT_JSON:'{"project_id":"dfl-finance"}',DFL_BOT_PIX_SYNC_ENABLED:'true',DFL_SITE_INTEGRATION_URL:'https://dfl-site-outro.vercel.app/api/integration/events'}}),403],
  ['credencial produtiva',await call({env:{...env,FIREBASE_SERVICE_ACCOUNT_JSON:'{"project_id":"dfl-painel"}'}}),403],
 ]){assert.equal(result.status,status,label);assert.equal(ran(result),0,label+': nada é executado');}
 assert.equal((await call({db:{'hml_admins/teste@exemplo.com':{active:true}}})).status,200,'liberação ativa segue válida');
 // Confirmação Pix pela conta de teste: só com o recibo do Site; repetir não reenvia o que já foi aceito.
 const pixEnv={...env,FIREBASE_SERVICE_ACCOUNT_JSON:'{"project_id":"dfl-finance"}',DFL_BOT_PIX_SYNC_ENABLED:'true'};
 const id='site-order-v1__pedido1',ev=()=>({event_id:'pix-entregas-v1-aaa',event_type:'delivery.payment_confirmed',source_system:'dfl_entregas',entity_id:id,status:'pending'});
 const manual={event_id:'manual-pix-confirmed-v1__dfl-x',event_type:'delivery.payment_confirmed',source_system:'dfl_entregas',entity_id:'dfl-x',status:'pending'};
 const outbox=[ev(),{...manual}];
 const down=await call({env:pixEnv,outbox,siteDown:true,pixHeader:id});
 assert.equal(down.body.pix,'pending','Site fora do ar não vira confirmado');
 assert.equal(down.world.drained[0].includes(manual.event_id),false,'Pix manual (mensagem) nunca é enviado por aqui');
 const up=await call({env:pixEnv,outbox,pixHeader:id});
 assert.equal(up.body.pix,'confirmed','nova tentativa conclui com recibo');
 const again=await call({env:pixEnv,outbox,pixHeader:id});
 assert.deepEqual([again.body.pix,again.world.drained[0].includes('pix-entregas-v1-aaa')],['confirmed',false],'repetir não reenvia');
 const off=await call({env:{...env,FIREBASE_SERVICE_ACCOUNT_JSON:'{"project_id":"dfl-finance"}'},outbox:[ev()],pixHeader:id});
 assert.deepEqual([off.body.pix,off.world.drained[0].includes('pix-entregas-v1-aaa')],['off',false],'desligado não envia nem diz que confirmou');
 console.log('HML relay: somente homologação, conta admitida, revogação efetiva, sem mensagens');
})().catch(e=>{console.error(e);process.exit(1)});
