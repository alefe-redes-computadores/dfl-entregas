#!/usr/bin/env node
/* Migração do estado operacional para IndexedDB (Dexie) e suas falhas, sobre fake-indexeddb.
 * A atualização a partir da versão anterior também foi exercitada no Chromium (ver docs/ONE-PERSISTENCIA-LOCAL-20261222.md). */
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const {createStore}=require('zustand/vanilla'),{persist}=require('zustand/middleware');
require('fake-indexeddb/auto');
const cache=new Map();
const load=file=>{if(cache.has(file))return cache.get(file);const m={exports:{}};
  new Function('require','module','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText)(n=>n.startsWith('.')?load(file.slice(0,file.lastIndexOf('/')+1)+n.slice(2)+'.ts'):require(n),m,m.exports);
  cache.set(file,m.exports);return m.exports;};
const P=load('lib/store/operationalPersistStorage.ts'),D=load('lib/store/snapshotDatabase.ts');
const named=(name)=>{const e=new Error(name);e.name=name;return e;};

function webStorage(){
  const data=new Map(),s={data,failure:null,writes:0,
    getItem:k=>data.get(k)??null,setItem:(k,v)=>{if(s.failure)throw s.failure;s.writes++;data.set(k,v);},removeItem:k=>data.delete(k)};
  return s;
}
/** Dexie real (sobre IndexedDB em memória) com falhas injetáveis em cada etapa. */
let spaces=0;
function database(){
  const name='teste-'+(++spaces),d={name,fail:{},saves:[],
    open:()=>{const real=D.openSnapshotDatabase(name);return {...real,
      load:async()=>{if(d.fail.load)throw d.fail.load;const out=await real.load();if(d.fail.corrupt&&out)out.state.deliveries=[];return out;},
      write:async(state,info)=>{if(d.fail.save)throw d.fail.save;const r=await real.write(state,info);if(r.put||r.removed)d.saves.push(r);return r;}};},
    read:async()=>{const db=D.openSnapshotDatabase(name);const out=await db.load();db.close();return out;}};
  return d;
}
const KEY='cofre';
/** Um "processo" do app: cria a loja, espera a hidratação e devolve os controles. */
async function boot(web,db){
  const storage=P.operationalPersistStorage(()=>web,()=>db&&db.open());
  let hydrated;const ready=new Promise(r=>{hydrated=r;});
  let remote=0;
  const store=createStore(persist(set=>({deliveries:[],theme:'escuro',ephemeral:0,add:async d=>{set(s=>({deliveries:[...s.deliveries,d]}));remote++;}}),
    {name:KEY,storage,partialize:s=>({deliveries:s.deliveries,theme:s.theme}),onRehydrateStorage:()=>()=>hydrated()}));
  // Mudança antes do fim da leitura: não pode gravar estado vazio por cima de nada.
  store.setState({ephemeral:1});
  await ready;await storage.settled();
  return {store,storage,remote:()=>remote,settle:()=>storage.settled()};
}
const legacy=JSON.stringify({state:{deliveries:[{id:'a',note:'ç ã'},{id:'b'}],theme:'claro'},version:0});
const ids=app=>app.store.getState().deliveries.map(d=>d.id);
const dbIds=async db=>(await db.read())?.state.deliveries.map(d=>d.id);

(async()=>{
  // 1. Primeira abertura: copia, confere e mantém a origem.
  let web=webStorage(),db=database();web.data.set(KEY,legacy);
  let app=await boot(web,db);
  assert.deepEqual(ids(app),['a','b']);assert.equal(app.store.getState().theme,'claro');
  assert.deepEqual(await dbIds(db),['a','b']);assert.equal(web.data.get(KEY),legacy,'origem preservada na abertura que migra');
  // 2. Segunda abertura: banco lido com sucesso, origem liberada.
  app=await boot(web,db);
  assert.deepEqual(ids(app),['a','b']);assert.equal(web.data.has(KEY),false);assert.equal(web.data.get(KEY+':idb'),'1');
  // 3. Só a coleção que mudou é regravada; mudança alheia não grava.
  let count=db.saves.length;app.store.setState({ephemeral:2});await app.settle();assert.equal(db.saves.length,count);
  app.store.setState({theme:'escuro'});await app.settle();assert.deepEqual(db.saves.at(-1),{put:1,removed:0},'só a preferência');
  await app.store.getState().add({id:'c'});await app.settle();assert.deepEqual(db.saves.at(-1),{put:1,removed:0},'só o pedido novo');
  app.store.setState({deliveries:app.store.getState().deliveries.map(d=>d.id==='b'?{...d,paid:true}:d)});await app.settle();assert.deepEqual(db.saves.at(-1),{put:1,removed:0},'só o pedido alterado');
  app.store.setState({deliveries:[...app.store.getState().deliveries].reverse()});await app.settle();
  app=await boot(web,db);assert.deepEqual(ids(app),['c','b','a'],'ordem preservada');assert.equal(app.store.getState().deliveries[1].paid,true);
  app.store.setState({deliveries:app.store.getState().deliveries.filter(d=>d.id!=='c').reverse()});await app.settle();assert.deepEqual(db.saves.at(-1),{put:0,removed:1});
  app.store.setState({deliveries:[...app.store.getState().deliveries,{id:'c'}]});await app.settle();
  app=await boot(web,db);assert.deepEqual(ids(app),['a','b','c'],'reabertura');
  // 4. Banco cheio: a ação e o envio seguem, o aviso aparece, o anterior fica.
  db.fail.save=named('QuotaExceededError');await app.store.getState().add({id:'d'});await app.settle();
  assert.equal(app.remote(),1);assert.equal(P.localSnapshotProblem(),'full');assert.deepEqual(await dbIds(db),['a','b','c']);
  db.fail.save=null;await app.store.getState().add({id:'e'});await app.settle();
  assert.equal(P.localSnapshotProblem(),null);assert.deepEqual(await dbIds(db),['a','b','c','d','e'],'o que ficou pendente entra na gravação seguinte');
  // 5. Banco migrado ilegível: nada é sobrescrito.
  db.fail.load=named('UnknownError');let kept=JSON.stringify((await db.read()).state);app=await boot(web,db);
  assert.equal(P.localSnapshotProblem(),'unreadable');assert.deepEqual(ids(app),[]);
  await app.store.getState().add({id:'x'});await app.settle();
  assert.equal(app.remote(),1);db.fail.load=null;assert.equal(JSON.stringify((await db.read()).state),kept);assert.equal(web.data.has(KEY),false);
  db.fail.load=null;app=await boot(web,db);assert.deepEqual(ids(app),['a','b','c','d','e'],'volta a ler depois');
  // 5b. Migrou mas ainda não liberou a origem, e o banco falha: mostra a origem sem gravar em nada.
  { const w=webStorage(),d=database();w.data.set(KEY,legacy);await boot(w,d);d.fail.load=named('UnknownError');
    const a=await boot(w,d);assert.deepEqual(ids(a),['a','b']);await a.store.getState().add({id:'x'});await a.settle();assert.equal(w.data.get(KEY),legacy);assert.equal(P.localSnapshotProblem(),'unreadable'); }
  // 5c. Corte financeiro: arquiva o patrimônio esteja onde estiver.
  for(const released of [false,true]){
    const w=webStorage(),d=database();w.data.set(KEY,legacy);const a=await boot(w,d);await a.store.getState().add({id:'c'});await a.settle();
    if(released)await boot(w,d);
    const source=P.persistedSnapshotSource(w,()=>d.open());const text=await source.getItem(KEY);
    assert.deepEqual(JSON.parse(text).state.deliveries.map(x=>x.id),['a','b','c'],'o banco é mais novo que a origem');
    assert.equal(await source.getItem(KEY),text,'leitura estável para a conferência do arquivo');
    await source.removeItem(KEY);assert.equal(await source.getItem(KEY),null);assert.equal(w.data.size,0);assert.equal(await d.read(),null);
  }
  // 5d. Aparelho novo cujo banco falha depois: não cria uma segunda cópia que passaria por mais nova.
  { const w=webStorage(),d=database();let a=await boot(w,d);await a.store.getState().add({id:'n'});await a.settle();d.fail.load=named('UnknownError');
    a=await boot(w,d);await a.store.getState().add({id:'x'});await a.settle();assert.equal(w.data.has(KEY),false);d.fail.load=null;a=await boot(w,d);assert.deepEqual(ids(a),['n']); }
  // 5e. Preferência local sobrevive a encerramento antes da gravação no banco.
  { const w=webStorage(),d=database();let a=await boot(w,d);await a.store.getState().add({id:'p'});await a.settle();d.fail.save=named('AbortError');
    a.store.setState({theme:'claro'});d.fail.save=null;a=await boot(w,d);assert.equal(a.store.getState().theme,'claro'); }
  // 5f. Cópia apagada pelo sistema não passa por aparelho novo.
  { const w=webStorage(),d=database();let a=await boot(w,d);await a.store.getState().add({id:'q'});await a.settle();
    const gone=database();a=await boot(w,gone);assert.equal(P.localSnapshotProblem(),'lost');await a.store.getState().add({id:'r'});await a.settle();assert.equal(P.localSnapshotProblem(),'lost','aviso permanece nesta sessão'); }
  // 5g. Preparar retorno: a versão anterior lê a cópia; esta continua tratando o banco como fonte.
  { const w=webStorage(),d=database();let a=await boot(w,d);await a.store.getState().add({id:'s'});await a.settle();
    assert.equal(await P.restoreWebCopy(w,KEY,()=>d.open()),'restored');assert.deepEqual(JSON.parse(w.data.get(KEY)).state.deliveries.map(x=>x.id),['s']);
    await a.store.getState().add({id:'t'});await a.settle();a=await boot(w,d);assert.deepEqual(ids(a),['s','t'],'cópia exportada não sobrepõe o que veio depois');assert.equal(w.data.has(KEY),false);
    assert.equal(await P.restoreWebCopy(w,'outro',()=>database().open()),'nothing');
    w.failure=named('QuotaExceededError');assert.equal(await P.restoreWebCopy(w,KEY,()=>d.open()),'full'); }
  // Aviso de envio pendente: só quando demora, e inclusive o que veio de antes.
  { const Q=load('lib/operation/server-queue.ts'),seen=[],gates=[];const wait=()=>new Promise(r=>gates.push(r));
    const w=Q.createServerQueueWatcher({wait,onChange:v=>seen.push(v),delayMs:5}),sleep=ms=>new Promise(r=>setTimeout(r,ms));
    w.check();gates.shift()();await sleep(15);assert.deepEqual(seen,[],'confirmação rápida não aparece');
    w.check();await sleep(15);assert.deepEqual(seen,[true]);w.check();gates.shift()();await sleep(1);assert.equal(gates.length,1,'reavalia o que chegou durante a espera');
    gates.shift()();await sleep(1);assert.deepEqual(seen,[true],'não declara limpa sem confirmar de novo');assert.equal(gates.length,1);
    gates.shift()();await sleep(1);assert.deepEqual(seen,[true,false]);
    // Gravação feita durante a espera, sem novo pedido de reavaliação: a confirmação extra a alcança.
    w.check();await sleep(15);gates.shift()();await sleep(15);assert.deepEqual(seen,[true,false,true],'segue pendente até a segunda resposta');gates.shift()();await sleep(1);assert.deepEqual(seen,[true,false,true,false]);
    w.stop();w.check();assert.equal(gates.length,0); }
  // Duas abas no mesmo banco: união por registro. Aba desatualizada não apaga o que a outra gravou.
  { const name='abas-'+Math.random(),one=D.openSnapshotDatabase(name),two=D.openSnapshotDatabase(name);
    const row=(id,day,extra={})=>({id,operational_date:day,updated_at:'2026-12-20T10:00:00Z',...extra});
    const a=row('a','2026-12-20'),b=row('b','2026-12-20'),c=row('c','2026-12-20');
    await one.write({deliveries:[a,b,c],theme:'escuro'},{version:0});
    const seenByTwo=(await two.load()).state;                       // as duas partem do mesmo retrato
    const aNova={...a,status:'concluída',updated_at:'2026-12-20T11:00:00Z'};
    await one.write({deliveries:[aNova,c,row('da-aba-1','2026-12-21')],theme:'claro'},{version:0}); // altera a, remove b, cria
    const [a2,b2,c2]=seenByTwo.deliveries,cNova={...c2,note:'portão azul',updated_at:'2026-12-20T12:00:00Z'};
    await two.write({deliveries:[a2,b2,cNova,row('da-aba-2','2026-12-22')],theme:'escuro'},{version:0});
    const read=async()=>{const db=D.openSnapshotDatabase(name);const out=(await db.load()).state;db.close();return out;};
    let got=await read();const by=()=>Object.fromEntries(got.deliveries.map(r=>[r.id,r]));
    assert.deepEqual(Object.keys(by()).sort(),['a','c','da-aba-1','da-aba-2'],'união sem órfãos; remoção de b respeitada');
    assert.equal(by().a.status,'concluída','a aba velha não reverte a alteração mais nova');
    assert.equal(by().c.note,'portão azul');assert.equal(got.theme,'claro','preferência não alterada nesta aba não é revertida');
    // A aba velha continua gravando com a memória dela: segue mesclando.
    await two.write({deliveries:[a2,cNova,row('da-aba-2','2026-12-22'),row('depois','2026-12-22')],theme:'escuro'},{version:0});
    got=await read();assert.equal(by().a.status,'concluída');assert.ok(by()['da-aba-1']&&by().depois);
    // Alterado na outra aba e removido nesta: a alteração não se perde.
    await one.load();const now=(await read()).deliveries;
    await one.write({deliveries:now.map(r=>r.id==='c'?{...r,note:'interfone 12',updated_at:'2026-12-20T13:00:00Z'}:r),theme:'claro'},{version:0});
    await two.write({deliveries:[a2,row('da-aba-2','2026-12-22'),row('depois','2026-12-22')],theme:'escuro'},{version:0});
    got=await read();assert.equal(by().c.note,'interfone 12');one.close();two.close();
  }
  // 6. Versão antiga voltou a gravar no armazenamento anterior: ela prevalece.
  web.data.set(KEY,JSON.stringify({state:{deliveries:[{id:'antiga'}],theme:'claro'},version:0}));
  app=await boot(web,db);assert.deepEqual(ids(app),['antiga']);assert.deepEqual(await dbIds(db),['antiga']);assert.ok(web.data.has(KEY));
  // 7. Interrupção ou falha em cada etapa da migração: a origem nunca se perde.
  for(const fail of [{save:named('QuotaExceededError')},{corrupt:true}]){
    web=webStorage();db=database();web.data.set(KEY,legacy);Object.assign(db.fail,fail);
    app=await boot(web,db);assert.deepEqual(ids(app),['a','b']);assert.equal(web.data.get(KEY).includes('"a"'),true);
    assert.equal(await db.read(),null,'cópia não conferida é descartada');
    await app.store.getState().add({id:'c'});assert.match(web.data.get(KEY),/"c"/,'segue no armazenamento anterior');
    db.fail={};app=await boot(web,db);assert.deepEqual(ids(app),['a','b','c']);assert.deepEqual(await dbIds(db),['a','b','c'],'retoma na abertura seguinte');
  }
  // 8. Morte do processo entre copiar e liberar: nada se perde.
  web=webStorage();db=database();web.data.set(KEY,legacy);await boot(web,db);
  web.removeItem=()=>{throw named('SecurityError');};app=await boot(web,db);
  assert.deepEqual(ids(app),['a','b']);assert.equal(web.data.get(KEY),legacy);
  app=await boot(web,db);assert.deepEqual(ids(app),['a','b']);
  // 9. Origem corrompida e sem banco: bytes preservados, nada gravado, app abre.
  web=webStorage();db=database();web.data.set(KEY,'{quebrado');app=await boot(web,db);
  await app.store.getState().add({id:'z'});await app.settle();
  assert.equal(web.data.get(KEY),'{quebrado');assert.equal(await db.read(),null);
  // 10. Sem IndexedDB: comportamento anterior, inclusive armazenamento cheio e outros erros.
  web=webStorage();web.data.set(KEY,legacy);app=await boot(web,null);assert.deepEqual(ids(app),['a','b']);
  web.failure=named('QuotaExceededError');await app.store.getState().add({id:'c'});
  assert.equal(app.remote(),1);assert.equal(P.localSnapshotProblem(),'full');assert.equal(web.data.get(KEY),legacy);
  web.failure=null;const writes=web.writes;await app.store.getState().add({id:'d'});app.store.setState({ephemeral:9});assert.equal(web.writes,writes+1);
  web.failure=new Error('acesso negado');assert.throws(()=>app.store.setState({theme:'x'}),/acesso negado/);
  // 11. Volume, identidades repetidas, campos indefinidos e esquema.
  web=webStorage();db=database();const many=Array.from({length:3000},(_,i)=>({id:'d'+i,route_id:'r'+(i%40)}));many.push({id:'d0',dup:true});
  web.data.set(KEY,JSON.stringify({state:{deliveries:many,theme:'claro'},version:0}));app=await boot(web,db);app=await boot(web,db);
  assert.equal(app.store.getState().deliveries.length,3001,'identidade repetida é preservada');
  count=db.saves.length;await app.store.getState().add({id:'novo',note:undefined});await app.settle();assert.deepEqual(db.saves.at(-1),{put:1,removed:0},'um pedido em 3 mil grava uma linha');
  app=await boot(web,db);assert.equal('note' in app.store.getState().deliveries.at(-1),false,'undefined não é guardado, como antes');
  const Dexie=require('dexie').default||require('dexie');const raw=new Dexie(D.snapshotDatabaseName(db.name));await raw.open();
  const block=await raw.table('deliveries').where('ids').equals('d1500').first();assert.ok(block.ids.includes('d1500'),'registro localizável pela identidade');
  assert.equal(await raw.table('deliveries').count(),16,'sem data: faixas estáveis');assert.equal(raw.verno,1);raw.close();
  // 12. Blocos por dia: a alteração regrava só o dia; mudar de dia move o registro.
  const w2=webStorage(),d2=database();let a2=await boot(w2,d2);
  a2.store.setState({deliveries:[{id:'a',operational_date:'2026-12-20'},{id:'b',operational_date:'2026-12-21'},{id:'c',operational_date:'2026-12-21'}]});await a2.settle();
  const blocks=async()=>{const r=new Dexie(D.snapshotDatabaseName(d2.name));await r.open();const all=await r.table('deliveries').toArray();r.close();return Object.fromEntries(all.map(x=>[x.k,x.ids]));};
  assert.deepEqual(await blocks(),{'2026-12-20':['a'],'2026-12-21':['b','c']});
  a2.store.setState({deliveries:a2.store.getState().deliveries.map(x=>x.id==='a'?{...x,operational_date:'2026-12-21'}:x)});await a2.settle();
  assert.deepEqual(await blocks(),{'2026-12-21':['a','b','c']},'bloco vazio é removido');
  a2=await boot(w2,d2);assert.deepEqual(ids(a2),['a','b','c']);
  // Recorte estável e reaproveitamento de listas sem novidade.
  const rows=[1,2,3];assert.equal(P.stableHead(rows,2),P.stableHead(rows,2));assert.equal(P.stableHead(rows,9),rows);
  const M=load('lib/operation/snapshotMerge.ts'),list=[{id:'a'},{id:'b'}];
  assert.equal(M.keepUnchanged(list,M.mergeCloudFirstById([],list)),list);
  assert.notEqual(M.keepUnchanged(list,M.mergeCloudFirstById([{id:'a'}],list)),list);
  assert.notEqual(M.keepUnchanged(list,[list[1],list[0]]),list);
  const settings={a:1,b:[2]};assert.equal(M.keepSameContent(settings,{a:1,b:[2]}),settings);assert.notEqual(M.keepSameContent(settings,{a:1,b:[3]}),settings);
  assert.match(fs.readFileSync('store/useAppStore.ts','utf8'),/operationalPersistStorage\(\(\) => window\.localStorage\)/);
  console.log('ONE local snapshot PASS');
})().catch(error=>{console.error(error);process.exit(1);});
