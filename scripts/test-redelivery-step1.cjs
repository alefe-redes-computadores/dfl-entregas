// Retentativas, passo 1: devolvido fora da fila, sem saída/próxima parada; tentativa superada não prevalece.
const fs=require('fs'),path=require('path'),assert=require('assert'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),cache={};
function load(file,extra=''){if(cache[file])return cache[file].exports;const m={exports:{}};cache[file]=m;
 const out=ts.transpileModule(fs.readFileSync(file,'utf8')+extra,{compilerOptions:{module:1,target:9,esModuleInterop:true}}).outputText;
 new Function('require','module','exports',out)(id=>{if(id==='server-only')return {};if(id==='./admin'||/^firebase-admin/.test(id))return {adminDb:{},FieldValue:{},Timestamp:{},FieldPath:{}};
  const base=id.startsWith('@/')?path.join(root,id.slice(2)):id.startsWith('.')?path.join(path.dirname(file),id):null;
  if(!base)return require(id);return load(fs.existsSync(base+'.ts')?base+'.ts':path.join(base,'index.ts'));},m,m.exports);return m.exports;}
const rec=load(path.join(root,'lib/integration/server/reverseReconciler.ts'),'\nexport const __types=eventTypes;\n');
const core=load(path.join(root,'lib/tracking/gate1/core.ts'));
const at='2026-12-23T12:00:00.000Z',route={id:'r1',started_at:at};
const attempt={id:'t1',reason:'customer_absent',at,route_id:'r1',returned_to_store:true};
const returned={completed:false,route_id:'r1',delivery_attempts:[attempt],return_to_store:{attempt_id:'t1',route_id:'r1',at,reason:'customer_absent'}};
assert.deepStrictEqual(rec.__types(returned,route,-1,1,2),[],'devolvido não emite saída nem posição');
assert.deepStrictEqual(rec.__types(returned,{...route,status:'fechada'},-1,1,2),['route.completed'],'rota encerrada mantém o comportamento');
assert.deepStrictEqual(rec.__types({...returned,completed:true,completed_at:at},route,-1,1,2),['delivery.completed'],'conclusão prevalece');
assert.deepStrictEqual(rec.__types({completed:false,route_id:'r1'},route,0,1,2),['delivery.out_for_delivery','delivery.next_stop'],'o seguinte passa a ser o próximo');
assert.strictEqual(core.hasCurrentAttempt(returned),true);
assert.strictEqual(core.hasCurrentAttempt({...returned,route_id:'r2',return_to_store:null}),false,'reenviado em outra rota');
assert.strictEqual(core.hasCurrentAttempt({...returned,return_to_store:null}),false,'reinserido após devolução');
assert.strictEqual(core.hasCurrentAttempt({completed:false,route_id:'r1',delivery_attempts:[{...attempt,returned_to_store:false}]}),true,'sem devolução, mesma rota');
assert.strictEqual(core.hasCurrentAttempt({completed:false,route_id:'r2',delivery_attempts:[attempt,{...attempt,id:'t2',at:'2026-12-23T14:00:00.000Z',route_id:'r2'}],return_to_store:{attempt_id:'t2',route_id:'r2',at,reason:'no_response'}}),true,'segunda falha volta a valer');
const src=fs.readFileSync(path.join(root,'lib/integration/server/reverseReconciler.ts'),'utf8');
assert(src.includes('stopGroups[stopIndex - 1]?.pending.length === 0'),'parada devolvida não conta como anterior concluída');
// Passo 2: falha só com a emissão ligada; reinserção registrada e informada na nova saída.
process.env.DFL_DELIVERY_FAILED_EMIT='1';
assert.deepStrictEqual(rec.__types(returned,route,-1,1,2),['delivery.failed']);
assert.deepStrictEqual(rec.__types(returned,{...route,status:'fechada'},-1,1,2),['delivery.failed'],'rota encerrada não apaga a falha');
assert.deepStrictEqual(rec.__types({...returned,completed:true,completed_at:at},route,-1,1,2),['delivery.completed']);
delete process.env.DFL_DELIVERY_FAILED_EMIT;
assert(src.includes('afterAttemptId: resumedAttempt(item.data)!.id'));
const store=fs.readFileSync(path.join(root,'store/useAppStore.ts'),'utf8');
assert(store.includes('redispatch:{after_attempt_id:deliveryToUpdate.return_to_store.attempt_id,at:now}'));
console.log('retentativas passos 1 e 2: OK');
