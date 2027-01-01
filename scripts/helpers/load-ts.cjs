'use strict';
// Carrega módulos .ts do app (com o atalho "@/") para testes de comportamento, sem empacotador.
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.resolve(__dirname,'..','..'),resolve=Module._resolveFilename;
Module._resolveFilename=function(request,...rest){
  return resolve.call(this,request.startsWith('@/')?path.join(root,request.slice(2)):request,...rest);
};
require.extensions['.ts']=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,file);
module.exports=name=>require(path.join(root,name));
