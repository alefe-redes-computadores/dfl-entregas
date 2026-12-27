'use strict';
// Módulos reais de município e destino para carregadores isolados dos testes (sem rede nem estado externo).
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.join(__dirname,'../..'),cache=new Map();
function load(rel){
 if(cache.has(rel))return cache.get(rel).exports;
 const mod={exports:{}};cache.set(rel,mod);
 const out=ts.transpileModule(fs.readFileSync(path.join(root,rel),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','module','exports',out)(id=>load((id.startsWith('@/')?id.slice(2):path.join(path.dirname(rel),id))+'.ts'),mod,mod.exports);
 return mod.exports;
}
module.exports={
 get '@/lib/operation/order-composition'(){return load('lib/operation/order-composition.ts');},
 get '@/lib/operation-region'(){return load('lib/operation-region.ts');},
 get '@/lib/operation/destination-authority'(){return load('lib/operation/destination-authority.ts');},
};
