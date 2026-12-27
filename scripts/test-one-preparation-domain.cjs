'use strict';
// Cenários de domínio do GPT (checklist de preparo e baixa de bebida) executados dentro do gate.
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.join(__dirname,'..'),resolve=Module._resolveFilename;
Module._resolveFilename=function(request,...rest){
  if(request.startsWith('@/'))request=path.join(root,request.slice(2));
  return resolve.call(this,request,...rest);
};
require.extensions['.ts']=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),
  {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,filename);
for(const file of ['preparation-checklist.test.ts','order-composition-geo.test.ts','stock-beverage-auto.test.ts'])require(path.join(__dirname,'tests',file));
console.log('ONE preparation domain PASS');
