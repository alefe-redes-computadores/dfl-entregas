/** R16-E05: busca contextual do Ligeiro. Acha o que existe, não inventa o que não existe e acompanha a atualização dos registros. Sem rede. */
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),resolve=Module._resolveFilename;
Module._resolveFilename=function(r,...a){if(r.startsWith('@/')){const base=path.join(root,r.slice(2));for(const e of ['.ts','.tsx','/index.ts'])if(fs.existsSync(base+e))return base+e;}return resolve.call(this,r,...a)};
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
const {searchAssistantSnapshotPremium:s}=require(root+'/lib/operation/assistant-search-premium.ts');
const data={deliveries:[{id:'d1',order_id:'8013',ifood_id:'4821',customer_name:'José Antônio',origin:'ifood',address_string:'Rua das Acácias, 120 - São José',phone:'31999887766',value:45,created_at:new Date().toISOString(),fulfillment_mode:'delivery'}],
customers:[{id:'c1',name:'Conceição Araújo',phone:'31988776655',address:'Av. Brasil, 55'}],routes:[{id:'r1',name:'Rota Centro',motoboy_name:'Marcão',status:'aberta',created_at:new Date().toISOString()}],
products:[{id:'p1',name:'Fanta Laranja 2L',category:'Bebidas',active:true},{id:'p2',name:'Coca-Cola Zero 350ml',category:'Bebidas',active:true},{id:'p3',name:'Pão de hambúrguer',category:'Insumos',active:true}]};
const assert=require('node:assert/strict');
const titles=(q,d=data,kind)=>s(q,d,8,kind).map(r=>r.title);
for(const [q,expected] of [['fanta','Fanta Laranja 2L'],['cocacola','Coca-Cola Zero 350ml'],['coca cola','Coca-Cola Zero 350ml'],['99988-7766','José Antônio'],['31 99988 7766','José Antônio'],
  ['ifood','José Antônio'],['antonio jose','José Antônio'],['acacias','José Antônio'],['#8013','José Antônio'],['4821','José Antônio'],['conceicao','Conceição Araújo'],['marcao','Rota Centro']])
  assert.deepEqual(titles(q),[expected],q);
// Fallback honesto: o que não está nos registros não aparece.
for(const q of ['zzz','refrigerante','keeta','99999-0000','a','nescau'])assert.deepEqual(titles(q),[],q);
// Filtro de área não traz registro de outra área.
assert.deepEqual(titles('jose',data,'stock'),[]);
// Registro novo ou alterado aparece na consulta seguinte: nada fica preso ao resultado anterior.
const updated={...data,products:[...data.products.filter(p=>p.id!=='p1'),{id:'p4',name:'Nescau 370g',category:'Insumos',active:true}]};
assert.deepEqual(titles('nescau',updated),['Nescau 370g']);assert.deepEqual(titles('fanta',updated),[]);
console.log('r16 busca do Ligeiro — OK');
