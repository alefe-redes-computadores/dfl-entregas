/* R85 Busca 360 — pessoas e dez pedidos mais recentes, sem Firestore. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
const load=(name,overrides={})=>{
  const text=fs.readFileSync(name,'utf8');
  const out=ts.transpileModule(text,{fileName:name,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  const mod=new Module(name,module);mod.filename=process.cwd()+'/'+name;mod.paths=module.paths;
  mod.require=id=>Object.hasOwn(overrides,id)?overrides[id]:require(id);
  mod._compile(out.outputText,mod.filename);
  return mod.exports;
};
const searchR99=load('lib/operation/searchR99.ts');
const intel=load('lib/operation/assistant-search-premium.ts',{'@/lib/operation/searchR99':searchR99});
const order=(id,day)=>({id,customer_id:'c1',customer_name:'Michele',created_at:`2026-11-${String(day).padStart(2,'0')}T21:00:00.000Z`,completed:true,order_id:'p-'+id});
const snapshot={customers:[{id:'c1',name:'Michele'}],deliveries:[order('old',1),order('mid',16),order('new',28)],routes:[],motoboys:[],products:[]};
const before=JSON.stringify(snapshot);
const matches=intel.searchAssistantSnapshotPremium('Michele',snapshot,20);
const orders=matches.filter(x=>x.kind==='delivery');
assert.deepEqual(orders.map(x=>x.id),['delivery:new','delivery:mid','delivery:old'],'mesmo nome lista recentes primeiro');
assert.equal(matches.filter(x=>x.kind==='customer').length,1,'ficha do cliente como alternativa');
assert.equal(intel.resolveAssistantEnter('Michele',matches).state,'choose','nome livre nao abre pedido automaticamente');
assert.equal(intel.resolveAssistantEnter('pedido Michele',intel.searchAssistantSnapshotPremium('pedido Michele',snapshot,20)).state,'choose','varios pedidos com nome igual exigem escolha');
assert.equal(intel.searchAssistantSnapshotPremium('p-old',snapshot,1)[0].id,'delivery:old','busca por codigo exato mantida');
assert.equal(JSON.stringify(snapshot),before,'dados de entrada sem mutacoes');
const home=fs.readFileSync('components/home/OperationalAssistant.tsx','utf8');
assert.match(home,/\.filter\(item => item\.kind === 'delivery'\)\.slice\(0, 10\)/,'Home mostra no maximo 10 pedidos');
assert.match(home,/Abrir ficha, historico e contatos|Abrir ficha, histórico e contatos/,'Home diferencia ficha');
assert.doesNotMatch(home,/onSnapshot\(|runTransaction\(|addDoc\(/,'Busca nao grava no banco');
const intent=load('lib/operation/assistant-intent.ts',{'@/lib/operation/searchR99':searchR99});
const streetSnapshot={...snapshot,customers:[{id:'street',name:'Gabriel A.',address:'Rua Luís Modesto da Silva'}],deliveries:[{...order('street',28),customer_id:'street',customer_name:'Gabriel A.',address_string:'Rua Luís Modesto da Silva'}],products:[{id:'stock-1',name:'Bacon',category:'Carnes',active:true}]};
for(const term of ['esto','estoq','estoque','estoques']){
  assert.deepEqual(intel.searchAssistantSnapshotPremium(term,streetSnapshot,20),[],'atalho de estoque não encontra Modesto');
  assert.equal(intent.assistantDestinations(term)[0].href,'/estoque','atalho parcial abre estoque');
}
const addressMatches=intel.searchAssistantSnapshotPremium('Modesto',streetSnapshot,20);
assert.equal(addressMatches.length,2,'rua continua encontrável por início da palavra');
assert.ok(addressMatches.every(item=>item.detail.includes('Endereço:')),'origem do resultado de endereço explícita');
assert.deepEqual(intel.searchAssistantSnapshotPremium('desto',streetSnapshot,20),[],'substring incidental da rua não retorna cliente');
assert.equal(intel.searchAssistantSnapshotPremium('Bacon no estoque',streetSnapshot,20)[0].id,'stock:stock-1','índice de estoque preservado');
console.log('R85 BUSCA: recência, identidade, estoque e endereço aprovados; sem dados de clientes reais.');
