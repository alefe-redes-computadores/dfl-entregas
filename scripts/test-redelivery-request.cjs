// D02/D01: pedido do cliente preso à falha atual; cobrança só com aceite do mesmo valor e versão; recebimento desligado por padrão.
const fs=require('fs'),path=require('path'),assert=require('assert'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),cache={},docs=new Map();
const ref=(c,id)=>({path:`${c}/${id}`});
const adminDb={collection:c=>({doc:id=>ref(c,id)}),runTransaction:async fn=>fn({
  get:async r=>({exists:docs.has(r.path),data:()=>docs.get(r.path)}),
  create:(r,v)=>{assert(!docs.has(r.path));docs.set(r.path,v);},update:(r,v)=>docs.set(r.path,{...docs.get(r.path),...v})})};
function load(file,extra=''){if(cache[file])return cache[file].exports;const m={exports:{}};cache[file]=m;
  const out=ts.transpileModule(fs.readFileSync(file,'utf8')+extra,{compilerOptions:{module:1,target:9,esModuleInterop:true}}).outputText;
  new Function('require','module','exports',out)(id=>{if(id==='server-only')return {};if(id==='./admin'||/^firebase-admin/.test(id))return {adminDb,FieldValue:{},Timestamp:{},FieldPath:{},getApps:()=>[{}],getApp:()=>({}),initializeApp:()=>({}),cert:()=>({}),getFirestore:()=>adminDb,getAuth:()=>({})};
    const base=id.startsWith('@/')?path.join(root,id.slice(2)):id.startsWith('.')?path.join(path.dirname(file),id):null;
    if(!base)return require(id);return load(fs.existsSync(base+'.ts')?base+'.ts':path.join(base,'index.ts'));},m,m.exports);return m.exports;}
const policy=load(path.join(root,'lib/operation/redelivery-request.ts'));
const server=load(path.join(root,'lib/integration/server/siteRedelivery.ts'));
const site=load(path.join(root,'lib/integration/site-order.ts'));
const identity=load(path.join(root,'lib/integration/identity.ts'));
const at='2026-12-23T15:00:00.000Z';
const failed={completed:false,return_to_store:{attempt_id:'a1'}};
(async()=>{
  const first=policy.applyRedeliveryRequest(failed,{attemptId:'a1',version:1,note:' portão azul ',location:{lat:-20,lng:-44}},at);
  assert.strictEqual(first.status,'requested');assert.strictEqual(first.fee_state,'none');assert.strictEqual(first.note,'portão azul');
  assert.strictEqual(policy.applyRedeliveryRequest({...failed,redelivery_request:first},{attemptId:'a1',version:1},at),null,'versão repetida');
  assert.throws(()=>policy.applyRedeliveryRequest(failed,{attemptId:'outro',version:1},at),/ATTEMPT_CONFLICT/);
  assert.throws(()=>policy.applyRedeliveryRequest({...failed,completed:true},{attemptId:'a1',version:1},at),/ATTEMPT_CONFLICT/);
  const confirmed={...first,status:'confirmed',decided_at:at},keep={...failed,redelivery_request:confirmed};
  const repeat=policy.applyRedeliveryRequest(keep,{attemptId:'a1',version:2,note:'portão azul',location:{lat:-20,lng:-44}},at);
  assert.strictEqual(repeat.status,'confirmed','repetição idêntica não reabre a decisão');
  const added=policy.applyRedeliveryRequest(keep,{attemptId:'a1',version:3,reference:'casa dos fundos'},at);
  assert.strictEqual(added.note,'portão azul','complementar não apaga o recado');assert.strictEqual(added.location.lat,-20);assert.strictEqual(added.status,'requested');
  const blank=policy.applyRedeliveryRequest(keep,{attemptId:'a1',version:4,note:'',reference:'portão',location:null},at);
  assert.strictEqual(blank.note,undefined,'texto vazio remove');assert.strictEqual(blank.location,undefined,'localização nula remove');assert.strictEqual(blank.reference,'portão');
  const changed=policy.applyRedeliveryRequest(keep,{attemptId:'a1',version:4,note:'porta lateral',location:{lat:-21,lng:-45}},at);
  assert.strictEqual(changed.note,'porta lateral');assert.strictEqual(changed.location.lat,-21,'alteração substitui');
  const unreadable=policy.applyRedeliveryRequest(keep,{attemptId:'a1',version:4,reference:'portão',location:{lat:'x'}},at);
  assert.strictEqual(unreadable.location.lat,-20,'posição ilegível não apaga');
  const again={...failed,redelivery_request:{...blank,status:'declined',decided_at:at}};
  assert.strictEqual(policy.applyRedeliveryRequest(again,{attemptId:'a1',version:5,note:'',reference:'portão',location:null},at).status,'declined','repetir a remoção não reabre');
  const removed=policy.applyRedeliveryRequest(keep,{attemptId:'a1',version:5,clear:['note','location']},at);
  assert.strictEqual(removed.note,undefined);assert.strictEqual(removed.location,undefined,'remoção por clear continua aceita');
  assert.throws(()=>policy.applyRedeliveryRequest({...keep,redelivery_closure:{attempt_id:'a1'}},{attemptId:'a1',version:6},at),/ATTEMPT_CONFLICT/,'retorno encerrado não reabre');
  const priced={...first,status:'confirmed',fee_cents:700,fee_state:'proposed'},holder={...failed,redelivery_request:priced};
  assert.throws(()=>policy.applyRedeliveryRequest(holder,{attemptId:'a1',version:2},at),/ALREADY_PRICED/);
  assert.throws(()=>policy.acceptRedeliveryFee(holder,{attemptId:'a1',version:1,feeCents:600}),/FEE_CONFLICT/);
  assert.throws(()=>policy.acceptRedeliveryFee({...failed,redelivery_request:first},{attemptId:'a1',version:1,feeCents:null}),/FEE_CONFLICT/);
  assert.strictEqual(policy.acceptRedeliveryFee(holder,{attemptId:'a1',version:1,feeCents:700}).fee_state,'accepted');

  const id=site.siteDeliveryId('pedido1');
  docs.set('deliveries/'+id,{source_system:'dfl_site',external_order_id:'pedido1',address_string:'Rua A, 1',...failed});
  const linkId=identity.externalIdentityLinkId({source_system:'dfl_site',external_entity_type:'order',external_entity_id:'pedido1'});
  docs.set(identity.INTEGRATION_COLLECTIONS.identities+'/'+linkId,{local_entity_id:id,external_entity_id:'pedido1',source_system:'dfl_site'});
  const event={event_id:'e1',event_type:'order.redelivery_requested',occurred_at:at,source_system:'dfl_site',entity_type:'order',entity_id:'pedido1',schema_version:1,payload:{attemptId:'a1',version:1}};
  await assert.rejects(server.consumeSiteRedelivery(event),/DISABLED/);
  process.env.DFL_REDELIVERY_REQUEST_ENABLED='1';
  assert.deepStrictEqual(await server.consumeSiteRedelivery(event),{already_processed:false});
  assert.deepStrictEqual(await server.consumeSiteRedelivery(event),{already_processed:true});
  const stored=docs.get('deliveries/'+id);
  assert.strictEqual(stored.redelivery_request.status,'requested');assert.strictEqual(stored.address_string,'Rua A, 1');
  await assert.rejects(server.consumeSiteRedelivery({...event,payload:{attemptId:'a1',version:2}}),/CONFLICT/,'mesmo evento com outro conteúdo');
  // Decisão da loja: grátis por padrão, taxa só com aceite, e o que volta ao Site.
  const asked={...failed,redelivery_request:first};
  const free=policy.decideRedelivery(asked,{decision:'confirmed'},at);
  assert.strictEqual(free.fee_state,'none');assert.strictEqual(policy.redispatchNeedsAcceptance({...failed,redelivery_request:free}),false);
  const fee=policy.decideRedelivery(asked,{decision:'confirmed',feeCents:700},at);
  assert.strictEqual(policy.redispatchNeedsAcceptance({...failed,redelivery_request:fee}),true);
  assert.strictEqual(policy.decideRedelivery({...failed,redelivery_request:fee},{decision:'confirmed'},at).fee_state,'none','loja pode dispensar');
  assert.throws(()=>policy.decideRedelivery({...failed,redelivery_request:{...fee,fee_state:'accepted'}},{decision:'declined'},at));
  assert.throws(()=>policy.decideRedelivery(asked,{decision:'confirmed',feeCents:-5},at),/taxa válida/);
  const later=policy.decideRedelivery({...failed,redelivery_request:free},{decision:'confirmed',feeCents:500},at);
  assert.strictEqual(later.fee_state,'proposed','taxa definida depois também pede aceite');
  assert.strictEqual(policy.redispatchNeedsAcceptance({...failed,redelivery_request:later}),true);
  assert.strictEqual(policy.decisionToReport(asked),null,'sem decisão nada é informado');
  assert.strictEqual(policy.decisionToReport({completed:false,return_to_store:null,redispatch:{after_attempt_id:'a1'},redelivery_request:free}).status,'confirmed','reenvio imediato não perde a decisão');
  assert.strictEqual(policy.decisionToReport({completed:false,return_to_store:{attempt_id:'a2'},redelivery_request:free}),null);
  const rec=load(path.join(root,'lib/integration/server/reverseReconciler.ts'),'\nexport const __types=eventTypes;\nexport const __redeliveryPayload=redeliveryPayload;\n');
  const order={completed:false,source_system:'dfl_site',route_id:'r1',return_to_store:{attempt_id:'a1',route_id:'r1',at},redelivery_request:free};
  assert.deepStrictEqual(rec.__types(order,{id:'r1',started_at:at},-1,1,1),['delivery.redelivery_decided']);
  delete process.env.DFL_REDELIVERY_REQUEST_ENABLED;
  assert.deepStrictEqual(rec.__types(order,{id:'r1',started_at:at},-1,1,1),[],'desligado não emite');
  // Taxa recebida: só com aceite e recebimento do mesmo valor e tentativa.
  const accepted={attempt_id:'a1',version:2,status:'confirmed',fee_cents:700,fee_state:'accepted'};
  const paid={attempt_id:'a1',amount_cents:700,method:'pix',received_at:at};
  assert.deepStrictEqual(policy.settledFeeToReport({redelivery_request:accepted,redelivery_fee_receipts:[paid]}),{attemptId:'a1',version:2,feeCents:700,receivedAt:at});
  for(const bad of [{redelivery_request:{...accepted,fee_state:'proposed'},redelivery_fee_receipts:[paid]},{redelivery_request:accepted,redelivery_fee_receipts:[]},
    {redelivery_request:accepted,redelivery_fee_receipts:[{...paid,attempt_id:'a0'}]},{redelivery_request:accepted,redelivery_fee_receipts:[{...paid,amount_cents:500}]},
    {redelivery_request:{...accepted,version:0},redelivery_fee_receipts:[paid]}])assert.strictEqual(policy.settledFeeToReport(bad),null);
  // Link público: o id do pedido só sai com sessão válida e pedido em ocorrência.
  const soon=new Date(Date.now()+3600000).toISOString();
  const rows={session:{tenant_id:'t1',expires_at:soon,grant_id:'g1',grant_generation:1},
    grant:{tenant_id:'t1',status:'active',generation:1,expires_at:soon,delivery_id:'d1'},
    order:{source_system:'dfl_site',external_order_id:'P-9',store_id:'t1',tenant_id:'t1',completed:false,route_id:'r1',return_to_store:{attempt_id:'a1',route_id:'r1',at}}};
  adminDb.collection=c=>({doc:id=>({path:`${c}/${id}`,get:async()=>{const row=/session/.test(c)?rows.session:/grant/.test(c)?rows.grant:rows.order;return {exists:Boolean(row),data:()=>row};}})});
  const storage=load(path.join(root,'lib/tracking/gate1/storage.ts'));
  const handle='s'.repeat(44);
  assert.strictEqual(await storage.redeliveryScopeOrderId('t1',handle),'P-9');
  for(const [key,change] of [['order',{completed:true}],['order',{return_to_store:null}],['order',{source_system:'manual'}],['order',{redelivery_closure:{attempt_id:'a1'}}],
    ['grant',{status:'revoked'}],['session',{expires_at:at.replace('2026','2020')}]]){
    const before=rows[key];rows[key]={...before,...change};
    assert.strictEqual(await storage.redeliveryScopeOrderId('t1',handle),null,`${key} ${JSON.stringify(change)}`);rows[key]=before;
  }
  assert.strictEqual(await storage.redeliveryScopeOrderId('outra',handle),null);
  // Contrato com o Site: "localização já confirmada" só com decisão positiva e o ponto do cliente em uso.
  const payload=load(path.join(root,'lib/integration/server/reverseReconciler.ts')).__redeliveryPayload;
  const placed={...failed,maps_link:'https://www.google.com/maps/search/?api=1&query=-20,-44',redelivery_request:{...confirmed,fee_cents:null}};
  assert.strictEqual(payload(placed).locationConfirmedAt,at);
  assert.strictEqual('locationConfirmedAt' in payload({...placed,maps_link:'https://maps.google.com/outro'}),false,'ponto não aplicado não é confirmado');
  assert.strictEqual('locationConfirmedAt' in payload({...placed,redelivery_request:{...placed.redelivery_request,status:'declined'}}),false);
  assert.strictEqual('locationConfirmedAt' in payload({...placed,redelivery_request:{...placed.redelivery_request,location:undefined}}),false);
  console.log('D02 pedido de nova tentativa: OK');
})().catch(e=>{console.error(e);process.exit(1);});

// Destino aprendido e registro manual (patrimônio de 21/12: OI07 e OI18).
{
  const dest=load(path.join(root,'lib/operation/redelivery-destination.ts'));
  const base={completed:false,return_to_store:{attempt_id:'a1'},maps_link:'https://maps.google.com/antigo',observation:'Casa 2'};
  const patch=dest.destinationPatch(base,{mapsLink:dest.pointLink({lat:-18,lng:-46}),reference:'portão azul'},'site',at);
  assert.match(patch.maps_link,/query=-18,-46$/);assert.strictEqual(patch.observation,'Casa 2 · Referência do cliente: portão azul');
  assert.strictEqual(patch.destination_history[0].previous_maps_link,base.maps_link,'destino anterior preservado');
  assert.strictEqual(dest.destinationPatch({...base,...patch},{mapsLink:patch.maps_link,reference:'portão azul'},'site',at),null,'repetição não duplica');
  assert.strictEqual(dest.destinationPatch({...base,...patch},{reference:'fundos'},'site',at).observation,'Casa 2 · Referência do cliente: fundos','referência nova substitui a anterior');
  const manual=dest.registerCustomerReturn(base,{channel:'ligacao',reference:'portão azul',asksRetry:true},at);
  assert.strictEqual(manual.redelivery_request.version,0);assert.strictEqual(manual.redelivery_request.status,'requested');
  assert.strictEqual(policy.applyRedeliveryRequest({...base,...manual},{attemptId:'a1',version:1},at).version,1,'pedido do Site prevalece sobre o manual');
  assert.strictEqual(policy.decisionToReport({...base,redelivery_request:{...manual.redelivery_request,status:'confirmed',decided_at:at}}),null,'Site não recebe decisão de pedido manual');
  assert.strictEqual(dest.registerCustomerReturn(base,{channel:'outro',reference:'x1',asksRetry:false},at).redelivery_request,undefined,'informar não é pedir nova tentativa');
  assert.throws(()=>dest.registerCustomerReturn(base,{channel:'outro',mapsLink:'rua a',asksRetry:false},at),/link/);
  assert.throws(()=>dest.registerCustomerReturn({...base,return_to_store:null},{channel:'outro',reference:'x',asksRetry:false},at),/pendente/);
  const priced={...manual.redelivery_request,status:'confirmed',fee_cents:500,fee_state:'proposed'};
  assert.strictEqual(dest.acceptManualFee({...base,redelivery_request:priced}).fee_state,'accepted');
  assert.throws(()=>dest.acceptManualFee({...base,redelivery_request:{...priced,channel:undefined}}),/aceite/,'taxa do Site só o cliente aceita no Site');
  console.log('OI07/OI18 destino propagado e registro manual: OK');
}
