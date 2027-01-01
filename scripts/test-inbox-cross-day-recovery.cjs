'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const root=path.resolve(__dirname,'..');
let ts;try{ts=require('typescript')}catch{}
if(ts){
 const resolve=Module._resolveFilename;
 Module._resolveFilename=function(r,...a){if(r.startsWith('@/')){const base=path.join(root,r.slice(2));for(const e of ['.ts','.tsx','/index.ts'])if(fs.existsSync(base+e))return base+e;}return resolve.call(this,r,...a);};
 require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
}else{
 const {pathToFileURL}=require('node:url');
 Module.registerHooks({resolve(spec,ctx,next){if(spec.startsWith('@/')){const p=path.resolve(root,spec.slice(2));spec=pathToFileURL(fs.existsSync(p+'.ts')?p+'.ts':p).href;}return next(spec,ctx);}});
}
process.env.NEXT_PUBLIC_DFL_FINANCIAL_EPOCH1='true';
const {loadAllInboxDrafts,persistInboxDraftChanges,loadInboxDay,DELIVERY_INBOX_PREFIX,strongDraftKey,dedupeInboxImport,flagRepeatedInboxDrafts,findInboxDuplicate,recoverInterruptedInboxDrafts,finishLinkedInboxDraft}=require('../lib/delivery-inbox.ts');
const {buildInboxDelivery}=require('../lib/operation/inboxBatch.ts');
const {deliveryImportDocumentId}=require('../lib/operation/delivery-import-identity.ts');
const values=new Map();
global.window={};
global.localStorage={get length(){return values.size},key:i=>[...values.keys()][i]??null,getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
const old='2026-12-31',today='2027-01-01';
const draft=(dayKey,index,source='ifood')=>({id:dayKey+'-'+index,dayKey,createdAt:dayKey+'T15:00:00.000Z',updatedAt:dayKey+'T15:00:00.000Z',source,status:'ready',rawText:'original '+index,parsed:{orderId:String(1000+index),ifoodId:'',customerName:'Cliente '+index,address:'Rua A',customerCharge:'35,00'},confidence:100,missingFields:[]});
const originals=Array.from({length:30},(_,i)=>draft(old,i));
// B779/224e6f22 writer: same epoch namespace and exact v1 serialization.
assert.equal(DELIVERY_INBOX_PREFIX,'dfl-epoch1:dfl-delivery-inbox-v1:');
const legacyWrite=(day)=>localStorage.setItem(DELIVERY_INBOX_PREFIX+day.dayKey,JSON.stringify(day));
legacyWrite({version:1,dayKey:old,drafts:originals});
legacyWrite({version:1,dayKey:today,drafts:[draft(today,0)]});
const priorRaw=localStorage.getItem(DELIVERY_INBOX_PREFIX+old);
assert.equal(loadInboxDay(today).drafts.length,1,'B779 view only loads current date');

let all=loadAllInboxDrafts();
assert.equal(all.length,31);
assert.equal(all.filter(d=>d.dayKey===old).length,30);
assert.deepEqual(all.filter(d=>d.dayKey===old),originals);
persistInboxDraftChanges(all,recoverInterruptedInboxDrafts({version:1,dayKey:today,drafts:all}).drafts);
assert.equal(localStorage.getItem(DELIVERY_INBOX_PREFIX+old),priorRaw,'opening updated app does not rewrite legacy bytes');
assert(all.every(d=>d.status==='ready'),'no automatic creation');
assert.notEqual(strongDraftKey(originals[0]),strongDraftKey(draft(today,0)));
assert.equal(dedupeInboxImport([draft(today,0)],originals).unique.length,1);
assert.equal(flagRepeatedInboxDrafts(all).filter(d=>d.duplicateDeliveryId).length,0);
const updated=all.map(d=>d.id===originals[0].id?{...d,status:'review'}:d);
persistInboxDraftChanges(all,updated);
assert.equal(loadInboxDay(old).drafts[0].status,'review');
assert.equal(loadInboxDay(today).drafts.length,1);
const stale=updated;
const current=loadAllInboxDrafts();
persistInboxDraftChanges(current,current.map(d=>d.id===originals[0].id?{...d,status:'launched'}:d));
assert.throws(()=>persistInboxDraftChanges(stale,stale.map(d=>d.id===originals[0].id?{...d,status:'discarded'}:d)),/mudou/);
assert.equal(loadInboxDay(old).drafts[0].status,'launched');
assert.equal(loadInboxDay(old).drafts.length,30);
assert.equal(findInboxDuplicate(originals[0].parsed,[{id:'existing',origin:'ifood',order_id:'1000',created_at:old+'T15:00:00Z'}],'ifood',[],old).id,'existing');
const ctx={mode:'external_delivery',routeId:'',customerId:'',now:today+'T15:00:00.000Z',revision:'test',manualId:'manual'};
for(const source of ['food99','keeta','ifood']){
 const oldDraft={...draft(old,22,source),parsed:{...draft(old,22,source).parsed,ifoodId:source==='ifood'?'12345678':'',drinks:[],observations:[],paymentMethod:null}};
 const created=buildInboxDelivery(oldDraft,ctx);
 assert.equal(created.created_at,ctx.now,'operational creation not backdated');
 assert.equal(deliveryImportDocumentId(created),created.id,'store must keep reserved document ID');
 assert.equal(findInboxDuplicate(oldDraft.parsed,[created],source,[],old).id,created.id);
 if(source!=='ifood'){
  assert(created.id.endsWith(old));
  assert.notEqual(buildInboxDelivery({...oldDraft,dayKey:today},ctx).id,created.id);
  assert.equal(findInboxDuplicate(oldDraft.parsed,[created],source,[],today),null,'new day is not the same order');
 }else assert.equal(buildInboxDelivery({...oldDraft,dayKey:today},ctx).id,created.id,'iFood global ID stable');
}
const second=originals[1];
finishLinkedInboxDraft(localStorage,{dayKey:second.dayKey,id:second.id,createdAt:second.createdAt,source:second.source},['ack-2']);
assert.deepEqual(loadInboxDay(old).drafts[1].launchedDeliveryIds,['ack-2']);
assert.equal(loadInboxDay(old).drafts.length,30);
assert.equal(loadInboxDay(today).drafts.length,1);
const broken=DELIVERY_INBOX_PREFIX+'2026-11-30';
values.set(broken,'{malformed');
assert.throws(()=>loadAllInboxDrafts());
assert.equal(values.get(broken),'{malformed');
console.log('INBOX-RES-08 cross-day recovery: PASS (31 drafts, date identity, stale ACK guard, malformed preservation)');
