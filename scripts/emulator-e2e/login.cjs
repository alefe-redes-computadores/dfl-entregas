const {chromium}=require('playwright');
const SP=process.env.E2E_OUT||require('os').tmpdir();
async function session(vp={width:390,height:844}){
  const r=await fetch('http://127.0.0.1:9098/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=AIzaFake',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'dono@teste.local',password:'teste1234',returnSecureToken:true})}).then(r=>r.json());
  const user={uid:r.localId,email:'dono@teste.local',emailVerified:true,displayName:'Dono Teste',isAnonymous:false,providerData:[],apiKey:'AIzaFake',appName:'[DEFAULT]',authDomain:'x.firebaseapp.com',stsTokenManager:{refreshToken:r.refreshToken,accessToken:r.idToken,expirationTime:Date.now()+3500000},createdAt:String(Date.now()),lastLoginAt:String(Date.now())};
  const b=await chromium.launch();const ctx=await b.newContext({viewport:vp,deviceScaleFactor:1});
  await ctx.addInitScript(u=>{const o=indexedDB.open('firebaseLocalStorageDb',1);o.onupgradeneeded=()=>o.result.createObjectStore('firebaseLocalStorage',{keyPath:'fbase_key'});o.onsuccess=()=>{const tx=o.result.transaction('firebaseLocalStorage','readwrite');tx.objectStore('firebaseLocalStorage').put({fbase_key:'firebase:authUser:AIzaFake:[DEFAULT]',value:u});};},user);
  return {b,ctx};
}
module.exports={session,SP};
if(require.main===module)(async()=>{const {b,ctx}=await session();const p=await ctx.newPage();await p.goto('http://localhost:3111/',{waitUntil:'domcontentloaded',timeout:120000});await p.waitForTimeout(9000);await p.screenshot({path:SP+'/home.png'});console.log((await p.innerText('body')).slice(0,300));await b.close()})();
