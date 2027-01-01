const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync('lib/delivery-inbox.ts','utf8');
let exportsObject;
let ts;
try{ts=require('typescript')}catch{}
if(ts){
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const m={exports:{}};
 new Function('require','module','exports',js)(name=>{
  if(name==='@/lib/ifood-parser-quality')return {orderReviewFields:()=>[]};
  if(name==='@/lib/operation/marketplace-text-parser')return {orderTextOrigin:()=> 'ifood'};
  throw Error('unexpected dependency '+name);
 },m,m.exports);
 exportsObject=m.exports;
}else{
 const js=require('node:module').stripTypeScriptTypes(source,{mode:'strip'}).replace(/^import .*;$/gm,'').replace(/export /g,'');
 exportsObject=new Function('orderReviewFields','orderTextOrigin',js+'\nreturn {loadAllInboxDrafts,persistInboxDraftChanges,saveInboxDay,loadInboxDay,DELIVERY_INBOX_PREFIX,strongDraftKey,dedupeInboxImport,flagRepeatedInboxDrafts,findInboxDuplicate};')(()=>[] ,()=> 'ifood');
}
const {loadAllInboxDrafts,persistInboxDraftChanges,saveInboxDay,loadInboxDay,DELIVERY_INBOX_PREFIX,strongDraftKey,dedupeInboxImport,flagRepeatedInboxDrafts,findInboxDuplicate}=exportsObject;
const values=new Map();
global.window={};
global.localStorage={get length(){return values.size},key:i=>[...values.keys()][i]??null,getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
const old='2026-12-31',today='2027-01-01';
const draft=(dayKey,index,source='ifood')=>({id:dayKey+'-'+index,dayKey,createdAt:dayKey+'T15:00:00.000Z',updatedAt:dayKey+'T15:00:00.000Z',source,status:'ready',rawText:'original '+index,parsed:{orderId:String(1000+index),ifoodId:'',customerName:'Cliente '+index,address:'Rua A',customerCharge:'35,00'},confidence:100,missingFields:[]});
const originals=Array.from({length:30},(_,i)=>draft(old,i));
saveInboxDay({version:1,dayKey:old,drafts:originals});
saveInboxDay({version:1,dayKey:today,drafts:[draft(today,0)]});
let all=loadAllInboxDrafts();
assert.equal(all.length,31);
assert.equal(all.filter(d=>d.dayKey===old).length,30);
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
const broken=DELIVERY_INBOX_PREFIX+'2026-11-30';
values.set(broken,'{malformed');
assert.throws(()=>loadAllInboxDrafts());
assert.equal(values.get(broken),'{malformed');
console.log('INBOX-RES-08 cross-day recovery: PASS (31 drafts, date identity, stale ACK guard, malformed preservation)');
