'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript');
function load(path,globals={}){
  const module={exports:{}};
  const output=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  new Function('module','exports','require',...Object.keys(globals),output)(module,module.exports,require,...Object.values(globals));
  return module.exports;
}
const a=load('lib/operation/financial-cache-archive.ts');
const key=a.LEGACY_OPERATIONAL_CACHE_KEY, active=key+'-epoch1', receipt='dfl-epoch1:dfl:delivery-creation:v1:fixture:receipt', archiveKey='dfl-cutover-archive:v1:fixture:archive';
const raw=JSON.stringify({version:0,state:{deliveries:[{id:'fixture',payload:'x'.repeat(3313900)}],customers:[]}});
function fixture(){
 const map=new Map([[key,raw],[active,'epoch1'],[receipt,'original receipt'],[archiveKey,'original archive']]);
 return {map,getItem:k=>map.get(k)??null,removeItem:k=>map.delete(k)};
}
(async()=>{
 let f=fixture(),copied='';
 assert(await a.archiveLegacyOperationalCache(f,async value=>{assert.equal(f.getItem(key),raw);copied=value;return copied;},()=>true));
 assert.equal(copied,raw);assert.equal(f.getItem(key),null);
 assert.equal(f.getItem(active),'epoch1');assert.equal(f.getItem(receipt),'original receipt');assert.equal(f.getItem(archiveKey),'original archive');
 assert.equal(await a.archiveLegacyOperationalCache(f,async()=>{throw Error('must not rewrite')},()=>true),false);
 for(const failure of ['disk','readback','session','mutation','invalid','remove']){
  f=fixture();let allowed=true;
  if(failure==='invalid')f.map.set(key,'invalid');
  if(failure==='remove')f.removeItem=()=>{};
  const expected={
   disk:{name:'Error',message:'disk'},
   readback:{name:'Error',message:'FINANCIAL_CACHE_READBACK_FAILED'},
   session:{name:'Error',message:'FINANCIAL_CACHE_SESSION_OR_CONTENT_CHANGED'},
   mutation:{name:'Error',message:'FINANCIAL_CACHE_SESSION_OR_CONTENT_CHANGED'},
   invalid:{name:'SyntaxError'},
   remove:{name:'Error',message:'FINANCIAL_CACHE_RETIRE_FAILED'},
  }[failure];
  await assert.rejects(a.archiveLegacyOperationalCache(f,async value=>{
   if(failure==='disk')throw Error('disk');
   if(failure==='readback')return 'corrupt';
   if(failure==='session')allowed=false;
   if(failure==='mutation')f.map.set(key,'changed');
   return value;
  },()=>allowed),expected,'must reject '+failure);
  assert.equal(f.getItem(key),failure==='invalid'?'invalid':failure==='mutation'?'changed':raw);
  assert.equal(f.getItem(active),'epoch1');assert.equal(f.getItem(receipt),'original receipt');assert.equal(f.getItem(archiveKey),'original archive');
 }
 await assert.rejects(a.archiveLegacyOperationalCache(fixture(),async()=>{throw Error('must not copy')},()=>false),{name:'Error',message:'FINANCIAL_CACHE_SESSION_CHANGED'});
 const map=new Map();let quota=true;
 const storage={getItem:k=>map.get(k)??null,setItem(k,v){if(quota)throw Error('QuotaExceededError');map.set(k,v)},removeItem:k=>map.delete(k)};
 const d=load('lib/sync-diagnostics.ts',{window:{dispatchEvent(){}},localStorage:storage,CustomEvent:class{}});
 const event={startedAt:'2026-12-13T10:00:00Z',finishedAt:'2026-12-13T10:00:01Z',durationMs:1000,status:'error',totalDocuments:0,collections:{},message:'QuotaExceededError: private text'};
 d.recordSyncDiagnostic(event,'fixture');
 assert.equal(d.readSyncDiagnostics('fixture')[0].message,'Falha operacional: QuotaExceededError');
 assert.equal(d.readSyncDiagnostics('other').length,0);
 quota=false;d.recordSyncDiagnostic({...event,status:'success',message:undefined},'fixture');
 assert.equal(d.readSyncDiagnostics('fixture')[0].status,'success');
 assert.equal(d.readSyncDiagnostics('fixture').length,2);
 assert(d.clearSyncDiagnostics('fixture'));assert.equal(d.readSyncDiagnostics('fixture').length,0);
 console.log('Financial native cache archive: exact 3.3M-character projection, private readback, failure and replay preservation, quota diagnostics PASS');
})().catch(error=>{console.error(error);process.exitCode=1});
