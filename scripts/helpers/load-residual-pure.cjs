'use strict';
// Explicit local dependency closure: no network, no production Firestore, no permissive fallback.
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const allowed=new Set([
 'lib/operation-region.ts','lib/operation/order-composition.ts','lib/operation/site-addon-groups.ts',
 'lib/operational-address.ts','lib/ifood-order-parser.ts','lib/keeta-order.ts',
 'lib/operation/delivery-import-identity.ts','lib/operation/marketplace-text-parser.ts','lib/operation/order-field-reader.ts','lib/ifood-parser-quality.ts',
 'lib/operation/route-departure-readiness.ts','lib/operation/return-to-store.ts','lib/operation/remoteOperationGuards.ts','lib/operation/returned-handover.ts','lib/integration/site-order.ts',
 'lib/integration/contracts.ts','lib/integration/site-combo-unit-guard.ts',
 'lib/operation/beverage-normalization.ts','lib/store/guardedEntityUpdate.ts',
 'lib/operation/site-order-presentation.ts','lib/operation/route-sparse-order.ts','lib/delivery-finance.ts'
]);
const cache=new Map();
function loadPure(file){
 file=path.relative(process.cwd(),path.resolve(file)).split(path.sep).join('/');
 if(!allowed.has(file))throw Error('Residual pure loader: unexpected file '+file);
 if(cache.has(file))return cache.get(file).exports;
 const mod={exports:{}};
 const output=ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 if(output.diagnostics.some(d=>d.category===ts.DiagnosticCategory.Error))throw Error('Residual pure loader: invalid TS '+file);
 cache.set(file,mod);
 new Function('require','module','exports',output.outputText)(id=>{
   if(id==='firebase/firestore'&&file==='lib/store/guardedEntityUpdate.ts')return {doc(){throw Error('Firestore forbidden in pure loader')},runTransaction(){throw Error('Firestore forbidden in pure loader')}};
   const dep=id.startsWith('@/')?id.slice(2):id.startsWith('.')?path.join(path.dirname(file),id):null;
   if(!dep)throw Error('Residual pure loader: unexpected import '+id);
   return loadPure(dep+'.ts');
 },mod,mod.exports);
 return mod.exports;
}
module.exports={loadPure};
