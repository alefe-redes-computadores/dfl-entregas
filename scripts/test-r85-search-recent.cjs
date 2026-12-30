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
  mod.require=id=>Object.hasOwn(overrides,id)?overrides[id]:require('./helpers/region.cjs')[id]||require(id);
  mod._compile(out.outputText,mod.filename);
  return mod.exports;
};
const searchR99=load('lib/operation/searchR99.ts');
const intel=load('lib/operation/assistant-search-premium.ts',{'@/lib/delivery-presentation':require('./helpers/load-ts.cjs')('lib/delivery-presentation.ts'),'@/lib/operation/searchR99':searchR99,'@/lib/operation/neighborhood-intelligence':(()=>{const m={exports:{}};new Function('require','module','exports',ts.transpileModule(require('node:fs').readFileSync('lib/operation/neighborhood-intelligence.ts','utf8'),{compilerOptions:{module:1,target:9}}).outputText)(id=>require('./helpers/region.cjs')[id],m,m.exports);return m.exports;})()});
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

const reportTime=load('lib/reports/time.ts');
const operationalTime=load('lib/operational-time.ts',{'@/lib/reports/time':reportTime});
const food99=load('lib/operation/food99-commercial-suggestion.ts',{'@/lib/reports/time':reportTime,'@/lib/operational-time':operationalTime});
const commercial=(id,code,at,extra={})=>({id,origin:'food99',order_id:code,created_at:at,...extra});
const first=commercial('a','123456','2026-11-29T21:00:00Z');
const second=commercial('b','123457','2026-11-29T21:10:00Z');
assert.equal(food99.suggestFood99CommercialCode([],'2026-11-29'),null);
assert.equal(food99.suggestFood99CommercialCode([first],'2026-11-29'),'123457','sugestao a partir do segundo pedido');
assert.equal(food99.suggestFood99CommercialCode([second,first],'2026-11-29'),'123458','cronologia real, nao ordem do array');
assert.equal(food99.suggestFood99CommercialCode([first,{...second,order_id:'123460'}],'2026-11-29'),null,'padrao divergente');
assert.equal(food99.suggestFood99CommercialCode([first,{...second,order_id:first.order_id}],'2026-11-29'),null,'duplicado sem sugestao');
assert.equal(food99.suggestFood99CommercialCode([first],'2026-11-30'),null,'nao reutilizar ontem');
assert.equal(food99.suggestFood99CommercialCode([commercial('z','999999','2026-11-29T21:00:00Z')],'2026-11-29'),null,'sem overflow');
assert.equal(food99.suggestFood99CommercialCode([commercial('z','000001','2026-11-30T01:10:00Z')],'2026-11-29'),'000002','fuso Sao Paulo e zeros a esquerda');
assert.equal(food99.suggestFood99CommercialCode([{...first,origin:'ifood'}],'2026-11-29'),null,'nao mistura origem');
assert.equal(food99.suggestFood99CommercialCode([{...first,developer_test:true}],'2026-11-29'),null,'nao usa pedido de teste');
const stock=load('lib/stock-supply.ts');
assert.deepEqual(stock.purchaseWeightPreview('kg',5,.3,12),{kilograms:1.5,total:60,costPerKg:40});
assert.deepEqual(stock.purchaseWeightPreview('g',5,300,12),{kilograms:1.5,total:60,costPerKg:40});
assert.equal(stock.purchaseWeightPreview('un',5,300,12),null);
assert.equal(stock.purchaseWeightPreview('kg',5,0,12),null);
assert.equal(stock.purchaseWeightPreview('kg',5,.3,-12),null);
console.log('R85 GOLD: sugestao comercial e conversao fracionada aprovadas; nenhum dado produtivo.');

const parser=load('lib/ifood-order-parser.ts',{'@/lib/operational-address':{canonicalizeOperationalAddress:v=>({address:String(v||''),observations:[]})}});
const fields=load('lib/operation/order-field-reader.ts',{'@/lib/ifood-order-parser':parser});
const keeta=load('lib/keeta-order.ts');
const editParser=load('lib/operation/marketplace-text-parser.ts',{'@/lib/ifood-order-parser':parser,'@/lib/operation/order-field-reader':fields,'@/lib/keeta-order':keeta});
for(const [line,change,review] of [['50 (troco para 100)','100,00',false],['50 (troco pra 10)','',true],['50 troco 10','60,00',false]]){
  const raw='Pedido: #123456\nCliente: Teste Laboratório\n'+line;
  const create=parser.parseIfoodOrdersText(raw)[0];
  const edit=editParser.parseMarketplaceText('ifood',raw);
  const create99=editParser.parseMarketplaceOrders('food99',raw)[0];
  const edit99=editParser.parseMarketplaceText('food99',raw);
  for(const parsed of [create,edit,create99,edit99]){
    assert.equal(parsed.customerCharge,'50,00',line+' conserva cobrança');
    assert.equal(parsed.changeFor,change,line+' distingue valor entregue e troco');
    assert.equal(Boolean(parsed.cashChangeReview),review,line+' sinaliza inconsistência');
  }
}
const keetaRaw='Keeta\nPedido: LAB-123\nCliente: Teste Laboratório\nTotal: R$ 50,00\nPagamento: pix';
assert.deepEqual(editParser.parseMarketplaceOrders('keeta',keetaRaw)[0],editParser.parseMarketplaceText('keeta',keetaRaw),'mesmo leitor Keeta na criação e na edição');
console.log('R85 GOLD: paridade de troco e importação real em criação/edição aprovada.');

// Cadastro + pedido do mesmo cliente: o pedido aparece como pedido, não como segundo cliente.
{
  const fs=require('fs'),path=require('path'),assert=require('assert'),ts=require('typescript'),root=path.resolve(__dirname,'..'),cache={};
  const load=file=>{if(cache[file])return cache[file].exports;const m={exports:{}};cache[file]=m;
    new Function('require','module','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:1,target:9,esModuleInterop:true}}).outputText)(id=>{
      const base=id.startsWith('@/')?path.join(root,id.slice(2)):id.startsWith('.')?path.join(path.dirname(file),id):null;return base?load(base+'.ts'):require(id);},m,m.exports);return m.exports;};
  const {searchAssistantSnapshotPremium:search}=load(path.join(root,'lib/operation/assistant-search-premium.ts'));
  const snapshot={deliveries:[{id:'d1',order_id:'9001',customer_id:'c1',customer_name:'Maria Teste',address_string:'Rua A, 1'}],customers:[{id:'c1',name:'Maria Teste'}],routes:[],products:[]};
  const found=search('Maria',snapshot);
  assert.deepStrictEqual(found.map(r=>r.title).sort(),['Maria Teste','Pedido 9001 · Maria Teste']);
  assert.strictEqual(search('Maria',{...snapshot,customers:[]})[0].title,'Maria Teste','sem cadastro, o título segue o nome');
  console.log('busca: cadastro e pedido distinguidos');
}
