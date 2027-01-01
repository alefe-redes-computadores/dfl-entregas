'use strict';
// Numeração distribuída: espaços por aparelho alocados com transação real do Firestore (emulador).
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),path=require('node:path');
const {initializeTestEnvironment,assertFails}=require('@firebase/rules-unit-testing');
const firestore=require('firebase/firestore');
if(!globalThis.crypto)Object.defineProperty(globalThis,'crypto',{value:require('node:crypto').webcrypto});
const project='demo-dfl-entregas-r44-owner';
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8094');
assert.equal(process.env.GCLOUD_PROJECT,project);
const owner=fs.readFileSync('security/firestore.v111-r23-owner-only.rules','utf8').match(/request\.auth\.uid == '([^']+)'/)[1];
const cache=new Map();
function load(file){
 file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;
 const m={exports:{}};cache.set(file,m);
 const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','module','exports',js)(id=>{
  if(id==='firebase/firestore')return firestore;
  if(!id.startsWith('@/')&&!id.startsWith('.'))throw Error('unexpected dependency '+id);
  const next=id.startsWith('@/')?path.resolve(id.slice(2)):path.resolve(path.dirname(file),id);
  return load(next+'.ts');
 },m,m.exports);return m.exports;
}
const slots=load('lib/device-slot.ts'),numbers=load('lib/manual-order-number.ts');
const mem=()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>void m.set(k,v)};};
const at=new Date(2026,11,19,20,0);
async function main(){
 // As regras do arquivo citado precisam ser carregadas; sem elas o emulador usa regras abertas
// e a verificação de acesso restrito ao proprietário não teria como falhar.
const env=await initializeTestEnvironment({projectId:project,firestore:{host:'127.0.0.1',port:8094,rules:fs.readFileSync('security/firestore.v111-r23-owner-only.rules','utf8')}});
 try{
  // Estado limpo: sem isso, rodadas anteriores deixam o contador do emulador adiantado.
  await env.clearFirestore();
  // Cada aparelho usa sua própria conexão (clientes independentes), todos alocando ao mesmo tempo.
  const N=6,devices=Array.from({length:N},(_,i)=>({storage:mem(),db:env.authenticatedContext(owner).firestore(),id:'device-'+i}));
  devices.forEach(d=>d.storage.setItem('dfl:device-id:v1',d.id));
  const got=await Promise.all(devices.map(d=>slots.ensureDeviceSlot(d.db,d.storage,d.id)));
  assert.equal(new Set(got).size,N,'espaços distintos sob alocação concorrente: '+got);
  assert.deepEqual([...got].sort((a,b)=>a-b),Array.from({length:N},(_,i)=>i+1),'sem buracos nem repetição');
  // Idempotência: mesmo aparelho, cache apagado => mesmo espaço (nada novo consumido)
  const again=await slots.ensureDeviceSlot(devices[3].db,mem(),devices[3].id);
  assert.equal(again,got[3],'idempotente por aparelho');
  const doc=(await firestore.getDocFromServer(firestore.doc(devices[0].db,'store','device_slots'))).data();
  assert.equal(doc.next,N+1,'contador não avança em repetição');
  // OFFLINE: cada aparelho numera 25 pedidos do dia sem ver os dos outros; depois reconciliam.
  const local=devices.map((d,i)=>{
   const tag=slots.manualNumberTag(d.storage),list=[],ledger=numbers.createStorageLedger(d.storage);
   assert.equal(tag,slots.slotTag(got[i]));
   for(let k=0;k<25;k++)list.push(numbers.withManualOrderNumber({id:d.id+'-o'+k,origin:'loja'},list,at,[],tag,ledger));
   return list;
  });
  const merged=local.flat();
  assert.equal(merged.length,N*25);
  assert.equal(numbers.findDuplicateOrderNumbers(merged).size,0,'nenhum número repetido após reconciliação');
  assert.equal(new Set(merged.map(x=>x.order_id)).size,N*25);
  // Reprocessar o mesmo pedido não troca o número (estável após sync)
  const reprocessed=numbers.withManualOrderNumber({id:local[2][7].id,origin:'loja'},merged,at,[],slots.manualNumberTag(devices[2].storage));
  assert.equal(reprocessed.order_id,local[2][7].order_id);
  // Persistir de verdade no Firestore e conferir leitura final por outro aparelho
  const writer=devices[0].db;
  await Promise.all(merged.map(x=>firestore.setDoc(firestore.doc(writer,'deliveries',x.id),{id:x.id,order_id:x.order_id,origin:'loja'})));
  const all=await firestore.getDocsFromServer(firestore.collection(devices[5].db,'deliveries'));
  const mine=new Set(merged.map(x=>x.id)),ids=all.docs.filter(d=>mine.has(d.id)).map(d=>d.data().order_id);
  assert.equal(ids.length,N*25);assert.equal(new Set(ids).size,N*25,'Firestore sem duplicidade');
  // Contador ausente/corrompido: nunca reaproveita espaço já registrado.
  const slotRef=firestore.doc(writer,'store','device_slots');
  await firestore.updateDoc(slotRef,{next:firestore.deleteField()});
  const late=mem();late.setItem('dfl:device-id:v1','device-late');
  const lateSlot=await slots.ensureDeviceSlot(writer,late,'device-late');
  assert.equal(lateSlot,N+1,'sem next: maior espaço registrado + 1, nunca 1');
  // Documento reiniciado (ou outro projeto com o mesmo appId): cache livre é re-registrado; cache ocupado é trocado.
  await firestore.deleteDoc(slotRef);
  const holder=mem();holder.setItem('dfl:device-id:v1','device-holder');holder.setItem('dfl:device-slot:v1',JSON.stringify({id:'device-holder',slot:4}));
  assert.equal(await slots.ensureDeviceSlot(writer,holder,'device-holder'),4,'cache livre mantém o mesmo espaço');
  const clash=mem();clash.setItem('dfl:device-id:v1','device-clash');clash.setItem('dfl:device-slot:v1',JSON.stringify({id:'device-clash',slot:4}));
  const moved=await slots.ensureDeviceSlot(writer,clash,'device-clash');
  assert.notEqual(moved,4,'espaço ocupado por outro aparelho nunca é compartilhado');
  assert.equal(slots.cachedDeviceSlot(clash),moved,'cache corrigido para o espaço confirmado');
  assert.equal((await firestore.getDocFromServer(slotRef)).data().next,Math.max(moved,4)+1);
  // Armazenamento que não grava: não aloca (sem espaço novo a cada abertura).
  const readonly={getItem:()=>null,setItem:()=>{throw new Error('quota');}};
  await assert.rejects(slots.ensureDeviceSlot(writer,readonly),/indisponível/);
  await assertFails(firestore.getDocFromServer(firestore.doc(env.authenticatedContext('synthetic-outsider').firestore(),'store','device_slots')));
  console.log('DEVICE SLOTS FIRESTORE PASS: '+N+' aparelhos concorrentes, espaços únicos, idempotência, '+N*25+' pedidos offline reconciliados sem duplicidade, números estáveis, acesso restrito ao proprietário, contador corrompido/doc reiniciado sem espaço repetido.');
 }finally{await env.cleanup();}
}
main().catch(e=>{console.error(e);process.exit(1);});
