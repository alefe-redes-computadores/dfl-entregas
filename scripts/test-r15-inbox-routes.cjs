'use strict';
// E11/E12: aba de abertura da Caixa e dados da escolha de rota, só com fatos.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),cache=new Map();
function lib(file){const full=path.join(root,file);if(cache.has(full))return cache.get(full).exports;const m=new Module(full,module);cache.set(full,m);m.paths=Module._nodeModulePaths(path.dirname(full));m.filename=full;
  const original=m.require.bind(m);m.require=id=>id.startsWith('@/')?lib(id.slice(2)+'.ts'):id.startsWith('./')?lib(path.relative(root,path.join(path.dirname(full),id))+'.ts'):original(id);
  m._compile(ts.transpileModule(fs.readFileSync(full,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true,resolveJsonModule:true}}).outputText,full);return m.exports;}
const {openingInboxChannel}=lib('lib/operation/inboxPresentation.ts');
assert.equal(openingInboxChannel({sitePending:2,syncSettled:false,waitedOut:false}),'site','pedido pendente não espera');
assert.equal(openingInboxChannel({sitePending:0,syncSettled:false,waitedOut:false}),null,'carregando não é "sem pedidos"');
assert.equal(openingInboxChannel({sitePending:0,syncSettled:true,waitedOut:false}),'manual');
assert.equal(openingInboxChannel({sitePending:0,syncSettled:false,waitedOut:true}),'manual','sem rede não trava');
const {routeAreaLabel,routeChoice}=lib('lib/operation/routeChoice.ts');
assert.equal(routeAreaLabel([]),'');
assert.equal(routeAreaLabel([{address_string:'Rua sem bairro, 10'}]),'','sem bairro informado, sem região');
assert.equal(routeAreaLabel([{address_string:'Rua A, 1 - Guanabara'},{address_string:'Rua B, 2 - Guanabara'},{address_string:'Rua C, 3 - Centro'}]),'Guanabara, Centro');
const choice=routeChoice({id:'r',name:'Rota 03',status:'aberta'},[{id:'a',route_id:'r',address_string:'Rua A, 1 - Guanabara'},{id:'b',route_id:'x',address_string:'Rua Z'},{id:'c',route_id:'r',address_string:'Rua C',source_system:'dfl_site',site_order_status:'cancelado'}]);
assert.equal(choice.destinations.length,1,'só entregas válidas desta rota');
assert.equal(choice.motoboy,'Sem motoboy');assert.equal(choice.started,false);
const read=f=>fs.readFileSync(path.join(root,f),'utf8'),page=read('app/loja/caixa-de-entrada/page.tsx');
assert(page.includes('setChannel(current=>current??opening)'),'escolha do operador não é trocada');
assert(page.includes("setChannel('manual'); setText("),'importação trazida do cadastro abre em Importar');
for(const file of ['components/deliveries/RoutePickerSheet.tsx','components/store/SiteInboxPanel.tsx','components/deliveries/BatchRouteBar.tsx'])assert(read(file).includes('<RouteChoiceList'),file);
console.log('r15 caixa e rotas — OK');
