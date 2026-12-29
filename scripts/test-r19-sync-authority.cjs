/* R19 — o aparelho não pode ficar com cópia velha de rota ou pedido. Regras puras, sem rede. */
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const mod={exports:{}};new Function('module','exports',ts.transpileModule(fs.readFileSync('lib/operation/open-set-reconciliation.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(mod,mod.exports);
const {SYNC_OVERLAP_MS,incrementalSince,unionById,openIdsToVerify,dropConfirmedAbsent,isStaleRecordError}=mod.exports;
const at=m=>Date.parse('2026-12-29T20:00:00Z')-m*60000;
// Caso reproduzido no laboratório: outro escreveu há 30 min, este aparelho gravou há 1 min, última busca há 60 min.
const remoteChange=at(30),since=incrementalSince(at(1),at(60));
assert.ok(remoteChange>since,'mudança anterior à gravação local precisa entrar na busca');
assert.ok(!(remoteChange>at(1)-5*60000),'a regra antiga não buscava essa mudança');
assert.equal(since,at(60)-SYNC_OVERLAP_MS);
assert.equal(incrementalSince(at(90),at(1)),at(90)-SYNC_OVERLAP_MS,'nunca busca menos que antes');
assert.equal(incrementalSince(at(1),0),0,'sem sincronização registrada, baixa tudo uma vez');
assert.equal(incrementalSince(0,at(1)),0);
assert.deepEqual(unionById([{id:'a',v:1}],[{id:'a',v:2},{id:'b'}]),[{id:'a',v:2},{id:'b'}]);
const open=d=>d.completed!==true;
assert.deepEqual(openIdsToVerify([{id:'gone'},{id:'served'},{id:'done',completed:true}],[{id:'served'}],open),['gone']);
const sig=d=>String(d.v),base=new Map([['gone','1'],['edited','1']]);
assert.deepEqual(dropConfirmedAbsent([{id:'gone',v:1},{id:'edited',v:2},{id:'new',v:1}],new Set(['gone','edited','new']),base,sig).map(d=>d.id),['edited','new'],'só sai o que não mudou durante a busca');
for(const m of ['Este pedido foi atualizado em outro aparelho. Sincronize antes de salvar.','Este pedido mudou de rota ou situação em outro aparelho. Atualize antes de continuar.','A situação da rota mudou. Confira os pedidos antes de vincular.','Um pedido desapareceu do servidor. Sincronize.','A rota de origem foi removida. Sincronize.'])assert.ok(isStaleRecordError(Error(m)),m);
for(const e of [Error('Sem conexão.'),Error('Somente o proprietário pode reatribuir paradas entre rotas.'),Object.assign(Error('mudou em outro aparelho'),{code:'permission-denied'}),null])assert.ok(!isStaleRecordError(e));
const store=fs.readFileSync('store/useAppStore.ts','utf8');
for(const term of ["where('status', '==', 'aberta')","where('completed', '==', false)",'syncCheckpoint: state.syncCheckpoint','await waitForPendingWrites(db)','isStaleRecordError(error)'])assert.ok(store.includes(term.replace('await waitForPendingWrites(db)','waitForPendingWrites(db).then')),term);
// Resposta perdida: a repetição reconhece a própria gravação; qualquer outra mudança continua sendo conferida.
const {transferAlreadyApplied,withReadableMessage}=mod.exports,moved={route_id:'',route_transfer_audit:[{operation_id:'op1'}]};
assert.ok(transferAlreadyApplied([moved],'op1',''));
assert.ok(!transferAlreadyApplied([moved],'op2',''),'mudança de outra pessoa não conta como minha');
assert.ok(!transferAlreadyApplied([moved,{route_id:'rB'}],'op1',''));
assert.equal(withReadableMessage(Object.assign(Error('Connection failed.'),{code:'unavailable'})).message.includes('internet'),true);
assert.equal(withReadableMessage(Error('Pedido já consta concluído.')).message,'Pedido já consta concluído.');
assert.ok(store.indexOf('transferAlreadyApplied(remotes')>0&&store.includes("observeOperationalWrite('route_change'"));
// Aviso de operação sem confirmação: só encerra com a fila comprovadamente no servidor.
const queue={exports:{}};new Function('module','exports',ts.transpileModule(fs.readFileSync('lib/operation/server-queue.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(queue,queue.exports);
const recovery=fs.readFileSync('components/operation/ConnectivityRecovery.tsx','utf8');
assert.ok(recovery.indexOf('serverQueueDrained(')<recovery.indexOf('acknowledgeUnverifiedWrites(owner)')&&recovery.includes('!await serverQueueDrained('),'encerrar exige fila confirmada');
(async()=>{const {serverQueueDrained}=queue.exports;
  assert.equal(await serverQueueDrained(async()=>{},50),true);
  assert.equal(await serverQueueDrained(()=>new Promise(()=>{}),30),false,'sem resposta não é confirmação');
  assert.equal(await serverQueueDrained(async()=>{throw Error('x')},50),false);
  console.log('R19 SYNC AUTHORITY: OK');
})().catch(e=>{console.error(e);process.exit(1)});
