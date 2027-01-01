'use strict';
// Pedidos do Site: marcas inofensivas seguem Local First; o resto exige confirmação remota.
const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript');
const m={exports:{}};
new Function('module','exports',ts.transpileModule(fs.readFileSync('lib/operation/siteLocalFirst.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports);
const {isLocalSafeSitePatch:safe,isOfflineFailure:offline}=m.exports;
assert(safe({is_urgent:true}));assert(safe({confirmation_code:'1234'}));
for(const patch of [{},{value:10},{completed:true},{is_paid:true},{route_id:'r'},{pickup_ready_at:'x'},{is_urgent:true,value:10},{observation:'x'},{preparation_review:null}])
  assert(!safe(patch),'exige confirmação remota: '+JSON.stringify(patch));
assert(offline({code:'unavailable'},true));
assert(!offline({code:'permission-denied'},false),'recusa das regras não vira escrita local');
assert(!offline(Error('Confira a revisão comercial antes de continuar.'),false),'recusa da guarda não vira escrita local');
const store=fs.readFileSync('store/useAppStore.ts','utf8');
assert.match(store,/isLocalSafeSitePatch\(updatedData\)/);
assert.match(store,/if\(!isOfflineFailure\(error,[^\n]*\)throw error;\s*return updateDoc\(ref,fields\);/);
assert.match(store,/remoteDelivery\?\.site_commercial_revision_fence\)throw/,'guarda de revisão preservada');
console.log('ONE site local first PASS');
