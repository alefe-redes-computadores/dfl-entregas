'use strict';
// §05: o número mostrado é exatamente o que a revisão lista; nada é unificado sem decisão.
const assert=require('assert'),fs=require('fs'),path=require('path'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8'),cache=new Map();
function load(file){if(cache.has(file))return cache.get(file);const m={exports:{}};cache.set(file,m.exports);
  new Function('module','exports','require',ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,id=>id.startsWith('@/')?load(id.slice(2)+'.ts'):id.startsWith('./')?load(path.join(path.dirname(file),id)+'.ts'):require(id));
  cache.set(file,m.exports);return m.exports;}
const {customerReviewCases,reviewQueue}=load('lib/customer-review-cases.ts');
const c=(id,name,phone,address,extra={})=>({id,name,phone,address,...extra});
const customers=[c('b','Ana Lima','34999990001','Rua Um, 10',{createdAt:'2026-05-01'}),c('a','Ana Lima','34999990001','Rua Um, 10',{createdAt:'2026-01-01'}),
  c('c','Beto Reis','','Rua Dois, 20'),c('d','Beto Reis','','Rua Dois, 20'),c('e','Caio','34999990002','Rua Três, 3'),c('f','Ana Lima','34999990001','Rua Um, 10',{merged_into:'a'})];
const deliveries=[{id:'1',customer_id:'a'},{id:'2',customer_id:'a'}];
const cases=customerReviewCases(customers,deliveries);
assert.deepEqual(cases.map(x=>x.kind),['identity','address']);
assert.deepEqual(cases[0].members.map(m=>m.customer.id),['a','b'],'mais antigo primeiro; cadastro já unificado não volta');
assert.equal(cases[0].members[0].orders,2);assert.equal(cases[0].members[0].phoneEnd,'0001');
assert.equal(customerReviewCases(customers,deliveries,[cases[0].key]).length,1,'"são diferentes" sai da conta');
const later=reviewQueue(cases,[cases[0].key]);assert.equal(later.length,2);assert.equal(later[0].kind,'address','revisar depois vai para o fim, sem sumir');
for(const file of ['app/clientes/page.tsx','app/clientes/duplicados/page.tsx'])assert(read(file).includes('customerReviewCases(customers,deliveries,dismissed)'),file);
console.log('REVISÃO DE CADASTROS: PASS');
