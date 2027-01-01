'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path'),ts=require('typescript'),Module=require('module');
const root=path.resolve(__dirname,'..'),cache=new Map();
function load(rel){if(cache.has(rel))return cache.get(rel);const file=path.join(root,rel+'.ts');
 const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 const m=new Module(file,module);m.paths=module.paths;m.require=id=>id.startsWith('@/')?load(id.slice(2)):require(id);m._compile(js,file);cache.set(rel,m.exports);return m.exports;}
const {recognizeCustomers}=load('lib/customer-recognition'),identity=load('lib/customer-identity'),{findStrongCustomer,strongCustomerPairs}=load('lib/customer-identity-360');
const phone='34 99111-2222',address='Rua dos Ipês, 120, Jardim Quebec';
const junin={id:'a',name:'Junin',phone,address};
// Nome diferente com mesmo telefone e endereço: reconhece para o dono decidir, nunca vincula sozinho.
let found=recognizeCustomers([junin],{name:'Júnior César',phone,address});
assert.strictEqual(found.length,1);assert(found[0].samePhone&&found[0].sameAddress&&found[0].nameDiffers);
assert.strictEqual(findStrongCustomer([junin],'Júnior César',{phone,address}),undefined,'sem confirmação não reutiliza');
assert.strictEqual(identity.findExistingCustomer([junin],'Júnior César',{phone,address}),undefined);
// Depois de confirmado, o nome alternativo reutiliza o mesmo cadastro e preserva o nome escolhido.
const known={...junin,name_aliases:identity.withNameAlias(junin,'Júnior César')};
assert.deepStrictEqual(known.name_aliases,['Júnior César']);
assert.strictEqual(findStrongCustomer([known],'junior cesar',{phone,address}).id,'a');
assert.strictEqual(identity.findExistingCustomer([known],'Júnior César',{phone,address}).name,'Junin');
assert.strictEqual(identity.withNameAlias(known,'JUNIOR CESAR (2)'),undefined,'não duplica nome nem cria sufixo');
// Nome alternativo não autoriza fusão nem vence telefone ou endereço diferentes.
assert.strictEqual(findStrongCustomer([known],'Júnior César',{phone:'34 98888-7777',address:'Rua Nova, 5'}),undefined);
assert.strictEqual(strongCustomerPairs([known,{id:'b',name:'Júnior César',phone,address}]).length,0);
// Só endereço igual com nome sem relação, ou telefone conflitante: não sugere.
assert.strictEqual(recognizeCustomers([junin],{name:'Maria',address}).length,0);
assert.strictEqual(recognizeCustomers([junin],{name:'Junin',phone:'34 97777-6666',address}).length,0);
// Telefone compartilhado marcado como intermediário não identifica.
assert.strictEqual(recognizeCustomers([{...junin,address:'',phones:[{id:'p',number:phone,label:'central'}],phone:''}],{name:'X',phone}).length,0);
assert.strictEqual(recognizeCustomers([{...junin,merged_into:'z'}],{name:'Junin',phone}).length,0);
console.log('RECONHECIMENTO DE CLIENTE: PASS');
