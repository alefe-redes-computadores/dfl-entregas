'use strict';
// Real SDK Auth issuance/refresh + actual enrollment route + actual Rules.
// All identities, codes, key material, data and network targets are local fixtures.
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),crypto=require('node:crypto');
const project='demo-dfl-entregas-r44-owner';
assert.equal(process.env.GCLOUD_PROJECT,project);
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8094');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9098');
for(const name of ['FIREBASE_SERVICE_ACCOUNT_JSON','GOOGLE_APPLICATION_CREDENTIALS','NEXT_PUBLIC_FIREBASE_PROJECT_ID','FIREBASE_PROJECT_ID'])assert.equal(process.env[name]||'','');
const admin=require('firebase-admin/app'),adminAuth=require('firebase-admin/auth'),adminStore=require('firebase-admin/firestore');
const apps=require('firebase/app'),authSdk=require('firebase/auth'),dbSdk=require('firebase/firestore');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {NextRequest}=require('next/server');
const clients=[];
const client=name=>{
 const app=apps.initializeApp({projectId:project,apiKey:'fixture-only',authDomain:project+'.invalid'},name);
 clients.push(app);
 const auth=authSdk.getAuth(app);authSdk.connectAuthEmulator(auth,'http://127.0.0.1:9098',{disableWarnings:true});
 const db=dbSdk.getFirestore(app);dbSdk.connectFirestoreEmulator(db,'127.0.0.1',8094);
 return {app,auth,db};
};
function load(path,imports={}){
 const out={exports:{}};
 const js=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','module','exports',js)(name=>Object.hasOwn(imports,name)?imports[name]:require(name),out,out.exports);
 return out.exports;
}
const policy=load('lib/operation/financial-epoch.ts');
const platform={fulfillment_mode:'external_delivery',payment_method:null,payment_state:'platform_managed',is_paid:false,value:80};
const ordinary={fulfillment_mode:'delivery',payment_method:'pix',payment_state:'paid',is_paid:true,value:30};
async function main(){
 const keys=crypto.generateKeyPairSync('rsa',{modulusLength:2048});
 const adminApp=admin.initializeApp({projectId:project,credential:admin.cert({projectId:project,clientEmail:'fixture@'+project+'.iam.gserviceaccount.com',privateKey:keys.privateKey.export({type:'pkcs8',format:'pem'}).toString()})},'epoch-auth-fixture');
 const db=adminStore.getFirestore(adminApp),raw=adminAuth.getAuth(adminApp);
 let env;
 try{
  const legacy=client('legacy-app'),enrollment=client('epoch-app'),outsider=client('outsider-app'),unclaimed=client('unclaimed-app');
  const google=subject=>authSdk.GoogleAuthProvider.credential(JSON.stringify({sub:subject,email:subject+'@example.invalid',email_verified:true}));
  const old=(await authSdk.signInWithCredential(legacy.auth,google('epoch-owner'))).user;
  const candidate=(await authSdk.signInWithCredential(enrollment.auth,google('epoch-owner'))).user;
  const other=(await authSdk.signInWithCredential(outsider.auth,google('epoch-outsider'))).user;
  assert.equal(candidate.uid,old.uid);assert.notEqual(other.uid,old.uid);
  const uid=old.uid;
  assert.match(uid,/^[A-Za-z0-9_-]+$/);
  const ownerOnly=fs.readFileSync('security/firestore.v111-r23-owner-only.rules','utf8').match(/request\.auth\.uid == '([^']+)'/)[1];
  const rules=fs.readFileSync('security/firestore.financial-epoch1-active.candidate.rules','utf8').replace("uid == '"+ownerOnly+"'","uid == '"+uid+"'");
  assert.notEqual(rules,fs.readFileSync('security/firestore.financial-epoch1-active.candidate.rules','utf8'));
  env=await initializeTestEnvironment({projectId:project,firestore:{host:'127.0.0.1',port:8094,rules}});
  const endpoint=load('app/api/system/financial-enrollment/route.ts',{'@/lib/integration/server/admin':{adminApp,adminDb:db},'@/lib/access/roles':{isSuperadminUid:v=>v===uid},'@/lib/operation/financial-epoch':policy});
  const send=(token,body)=>endpoint.POST(new NextRequest('http://127.0.0.1/api/system/financial-enrollment',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body)}));
  const request=(token,code)=>send(token,{code});
  const code=crypto.randomBytes(32).toString('hex'),hash=crypto.createHash('sha256').update(code).digest('hex'),reservation=db.collection('dfl_financial_cutover').doc('enroll-'+hash);
  await reservation.set({uid,epoch:1,used_at:null,expires_at_ms:Date.now()+600000});
  const oldToken=await old.getIdToken(true),candidateToken=await candidate.getIdToken(true);
  assert.equal((await raw.verifyIdToken(oldToken,true)).firebase.sign_in_provider,'google.com');
  delete process.env.DFL_FINANCIAL_ENROLLMENT_ENABLED;
  assert.equal((await request(candidateToken,code)).status,503,'feature disabled by default');
  process.env.DFL_FINANCIAL_ENROLLMENT_ENABLED='true';
  assert.equal((await request(await other.getIdToken(true),code)).status,403,'other UID cannot consume owner enrollment');
  assert.equal((await request(candidateToken,'z'.repeat(64))).status,400,'invalid code rejected');
  assert.equal((await reservation.get()).data().used_at,null);
  const replies=await Promise.all([request(candidateToken,code),request(candidateToken,code)]);
  assert.deepEqual(replies.map(r=>r.status).sort(),[200,403],'one-use reservation survives concurrent real endpoint requests');
  assert.equal(typeof (await reservation.get()).data().used_at,'string');
  const result=await replies.find(r=>r.status===200).json();assert.equal(result.ok,true);assert.equal(typeof result.customToken,'string');
  assert.equal((await request(candidateToken,code)).status,403,'replay denied');
  const admitted=(await authSdk.signInWithCustomToken(enrollment.auth,result.customToken)).user;
  assert.equal(admitted.uid,uid);
  const fresh=await admitted.getIdTokenResult(true);
  assert(policy.compatibleFinancialClaims(fresh.claims),'actual Auth SDK refreshed token must retain compatible claims');
  assert(policy.compatibleFinancialClaims(await raw.verifyIdToken(fresh.token,true)),'Admin verifier receives the compatible provider and epoch');
  const noEpoch=(await authSdk.signInWithCustomToken(unclaimed.auth,await raw.createCustomToken(uid))).user;
  assert.equal(noEpoch.uid,uid);assert(!policy.compatibleFinancialClaims((await noEpoch.getIdTokenResult(true)).claims));
  assert(!policy.compatibleFinancialClaims((await old.getIdTokenResult(true)).claims),'legacy Google refresh does not inherit admission');
  await db.collection('deliveries').doc('auth-ordinary').set(ordinary);
  await db.collection('dfl_financial_cutover').doc('active').set({epoch:1,enabled:false});
  assert.equal((await send(oldToken,{issue:true})).status,403,'legacy owner cannot issue codes');
  assert.equal((await send(await other.getIdToken(true),{issue:true})).status,403,'outsider cannot issue codes');
  assert.equal((await send(await noEpoch.getIdToken(true),{issue:true})).status,403,'unclaimed custom session cannot issue codes');
  assert.equal((await send(fresh.token,{issue:true,uid:'other'})).status,400,'no caller-supplied UID');
  const issued=await Promise.all([send(fresh.token,{issue:true}),send(fresh.token,{issue:true})]);
  assert.deepEqual(issued.map(x=>x.status).sort(),[200,429],'concurrent issuance rate limited');
  const ticket=await issued.find(x=>x.status===200).json();
  assert(policy.enrollmentCodeValid(ticket.code));
  assert(ticket.expiresAt>Date.now()&&ticket.expiresAt<=Date.now()+5*60000);
  const saved=await db.collection('dfl_financial_cutover').doc('enroll-'+crypto.createHash('sha256').update(ticket.code).digest('hex')).get();
  assert.equal(saved.data().uid,uid);assert.equal(saved.data().used_at,null);assert.equal(saved.data().expires_at_ms,ticket.expiresAt);
  const another=client('new-device');
  const anotherUser=(await authSdk.signInWithCredential(another.auth,google('epoch-owner'))).user;
  const anotherToken=await anotherUser.getIdToken(true);
  const acceptedTicket=await request(anotherToken,ticket.code);
  assert.equal(acceptedTicket.status,200);
  assert.equal((await request(anotherToken,ticket.code)).status,403,'issued code is one-use');
  const anotherCustom=(await authSdk.signInWithCustomToken(another.auth,(await acceptedTicket.json()).customToken)).user;
  assert(policy.compatibleFinancialClaims((await anotherCustom.getIdTokenResult(true)).claims));
  assert.equal((await db.collection('dfl_financial_cutover').doc('active').get()).data().enabled,false,'issuance does not activate finance');
  const delivery=(c,id)=>dbSdk.doc(c.db,'deliveries',id);
  await assertSucceeds(dbSdk.getDocFromServer(delivery(enrollment,'auth-ordinary')));
  for(const c of [legacy,unclaimed,outsider])await assertFails(dbSdk.getDocFromServer(delivery(c,'auth-ordinary')));
  await assertFails(dbSdk.setDoc(delivery(enrollment,'auth-platform'),platform));
  await assertFails(dbSdk.setDoc(dbSdk.doc(enrollment.db,'dfl_financial_cutover','active'),{epoch:1,enabled:true}));
  await db.collection('dfl_financial_cutover').doc('active').set({epoch:1,enabled:true});
  await assertSucceeds(dbSdk.setDoc(delivery(enrollment,'auth-platform'),platform));
  assert.deepEqual((await dbSdk.getDocFromServer(delivery(enrollment,'auth-platform'))).data(),platform);
  for(const c of [legacy,unclaimed,outsider]){
   await assertFails(dbSdk.getDocFromServer(delivery(c,'auth-platform')));
   await assertFails(dbSdk.updateDoc(delivery(c,'auth-platform'),{is_paid:true}));
  }
  await assertFails(dbSdk.updateDoc(delivery(enrollment,'auth-platform'),{is_paid:true}));
  assert.equal((await db.collection('deliveries').doc('auth-platform').get()).data().is_paid,false);
  await db.collection('dfl_financial_cutover').doc('active').set({epoch:1,enabled:false});
  await assertFails(dbSdk.setDoc(delivery(enrollment,'auth-disabled'),platform));
  await assertSucceeds(dbSdk.getDocFromServer(delivery(enrollment,'auth-platform')));
  console.log('FINANCIAL EPOCH1 AUTH SDK: real enrollment handler, concurrent one-use code, same UID, refresh claims, separate named apps, legacy denial, activation and direct Firestore passed. Emulator only; no production signature, IAM, Android persistence or revocation certification.');
 }finally{
  delete process.env.DFL_FINANCIAL_ENROLLMENT_ENABLED;
  await Promise.allSettled(clients.map(async app=>{await dbSdk.terminate(dbSdk.getFirestore(app));await apps.deleteApp(app);}));
  if(env)await env.cleanup();
  await db.terminate();await admin.deleteApp(adminApp);
 }
}
main().catch(error=>{console.error(error);process.exitCode=1});
