'use strict';
// Emulator-only. No production tokens, project, Admin credentials or writes.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,collection,getDoc,getDocs,setDoc,updateDoc,deleteDoc,writeBatch}=require('firebase/firestore');
const project='demo-dfl-entregas-r44-owner';
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8094');
assert.equal(process.env.GCLOUD_PROJECT,project);
for(const k of ['NEXT_PUBLIC_FIREBASE_PROJECT_ID','FIREBASE_PROJECT_ID','GOOGLE_APPLICATION_CREDENTIALS'])assert.equal(process.env[k]||'','');
const owner=fs.readFileSync('security/firestore.v111-r23-owner-only.rules','utf8').match(/request\\.auth\\.uid == '([^']+)'/)[1];
const legacy={fulfillment_mode:'delivery',payment_method:'dinheiro',payment_state:'collect_on_delivery',is_paid:false,value:80};
const platform={fulfillment_mode:'external_delivery',payment_method:null,payment_state:'platform_managed',is_paid:false,value:80};
let n=0;
const allow=async(p,label)=>{await assertSucceeds(p);n++;console.log('ALLOW epoch1',label)};
const deny=async(p,label)=>{await assertFails(p);n++;console.log('DENY epoch1',label)};
async function phase(kind){
 const rules=fs.readFileSync('security/firestore.financial-epoch1-'+kind+'.candidate.rules','utf8');
 const env=await initializeTestEnvironment({projectId:project,firestore:{host:'127.0.0.1',port:8094,rules}});
 try{
  const google=env.authenticatedContext(owner,{firebase:{sign_in_provider:'google.com'}}).firestore();
  const wrongProvider=env.authenticatedContext(owner,{firebase:{sign_in_provider:'google.com'},dfl_finance_epoch:1}).firestore();
  const custom=env.authenticatedContext(owner,{firebase:{sign_in_provider:'custom'},dfl_finance_epoch:1}).firestore();
  const noEpoch=env.authenticatedContext(owner,{firebase:{sign_in_provider:'custom'}}).firestore();
  const other=env.authenticatedContext('not-the-owner',{firebase:{sign_in_provider:'custom'},dfl_finance_epoch:1}).firestore();
  const guest=env.unauthenticatedContext().firestore();
  const p=(db,id)=>doc(db,'deliveries','epoch1-'+kind+'-'+id);
  const control=db=>doc(db,'dfl_financial_cutover','active');
  await env.withSecurityRulesDisabled(async ctx=>{const db=ctx.firestore();await setDoc(p(db,'legacy'),legacy);await setDoc(doc(db,'routes','epoch1-'+kind),{status:'aberta'});await deleteDoc(control(db));});
  for(const db of [other,guest]){await deny(getDoc(p(db,'legacy')),'other/anon delivery');await deny(setDoc(p(db,'other'),legacy),'other/anon write');}
  for(const db of [google,custom,wrongProvider,noEpoch])await deny(setDoc(control(db),{epoch:1,enabled:true}),'no client may self-activate');
  if(kind==='stage'){
   await allow(getDocs(collection(google,'deliveries')),'legacy query remains available');
   await allow(updateDoc(p(google,'legacy'),{value:81}),'legacy ordinary edit');
   await allow(setDoc(p(google,'ordinary'),legacy),'legacy ordinary create');
   for(const db of [google,custom,wrongProvider,noEpoch])await deny(setDoc(p(db,'new'),platform),'new encoding fenced before cut');
   await deny(updateDoc(p(google,'legacy'),platform),'legacy conversion fenced');
   await deny(setDoc(p(custom,'partial'),{...platform,payment_state:'pending'}),'null encoding fenced independently');
   const batch=writeBatch(google);batch.set(p(google,'batch'),platform);batch.set(doc(google,'routes','epoch1-batch-stage'),{status:'aberta'});
   await deny(batch.commit(),'atomic batch cannot bypass fence');
   assert.equal((await getDoc(doc(google,'routes','epoch1-batch-stage'))).exists(),false);
  }else{
   for(const db of [google,wrongProvider,noEpoch]){
    await deny(getDoc(p(db,'legacy')),'legacy provider or absent epoch read');
    await deny(getDocs(collection(db,'deliveries')),'legacy query denied');
    await deny(updateDoc(p(db,'legacy'),{value:0}),'legacy write denied');
    await deny(getDoc(doc(db,'routes','epoch1-active')),'legacy route read denied');
   }
   await allow(getDocs(collection(custom,'deliveries')),'compatible owner query');
   await allow(setDoc(p(custom,'ordinary'),legacy),'compatible ordinary write');
   await deny(setDoc(p(custom,'new'),platform),'custom cannot introduce encoding before activation');
   await env.withSecurityRulesDisabled(async ctx=>setDoc(control(ctx.firestore()),{epoch:1,enabled:true}));
   await allow(setDoc(p(custom,'new'),platform),'valid platform truth after administrative activation');
   await allow(getDoc(p(custom,'new')),'compatible reads platform record');
   for(const db of [google,wrongProvider,noEpoch])await deny(getDoc(p(db,'new')),'legacy cannot see new record');
   for(const patch of [{is_paid:true},{payment_method:'pix'},{fulfillment_mode:'delivery'},{change_for:100},{payment_splits:[{method:'pix'}]}])await deny(setDoc(p(custom,'invalid'),{...platform,...patch}),'invalid platform representation rejected');
   await env.withSecurityRulesDisabled(async ctx=>setDoc(control(ctx.firestore()),{epoch:1,enabled:false}));
   await deny(setDoc(p(custom,'disabled'),platform),'kill switch blocks new encoding');
   await allow(getDoc(p(custom,'new')),'kill switch does not lose existing read');
  }
 }finally{await env.cleanup()}
}
(async()=>{await phase('stage');await phase('active');console.log('FINANCIAL EPOCH1 RULES EMULATOR',n,'cases; synthetic claims only, no Auth refresh/device certification');})().catch(e=>{console.error(e);process.exitCode=1});
