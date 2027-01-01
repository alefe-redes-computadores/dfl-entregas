'use strict';
// Run the existing TypeScript domain tests in the same alias context as Next.
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const resolve = Module._resolveFilename;
Module._resolveFilename = function(request, ...args) {
  return resolve.call(this, request.startsWith('@/') ? path.join(root,request.slice(2)) : request, ...args);
};
require.extensions['.ts'] = (mod, filename) => {
  const result = ts.transpileModule(fs.readFileSync(filename,'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true},
    fileName:filename
  });
  mod._compile(result.outputText,filename);
};
for (const name of ['preparation-checklist','route-change-calculator','stock-freight-allocation','supplier-comparison']) {
  require('./tests/'+name+'.test.ts');
}
