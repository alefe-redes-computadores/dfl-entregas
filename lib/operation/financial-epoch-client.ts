import {auth,db} from '@/lib/firebase';
import {getIdTokenResult,signInWithCustomToken} from 'firebase/auth';
import {doc,getDocFromServer} from 'firebase/firestore';
import {Capacitor} from '@capacitor/core';
import {compatibleFinancialClaims,enrollmentCodeValid,financialEpochBuild,inventoryLegacyCutover,legacyCutoverPending,legacyCutoverSummary,LegacyCutoverPendingError} from './financial-epoch';
export async function assertNewFinancialEncodingAuthorized():Promise<void>{
 const user=auth.currentUser;
 if(!financialEpochBuild||!user||!compatibleFinancialClaims((await getIdTokenResult(user)).claims))throw Error('Novo contrato financeiro ainda não autorizado neste aparelho.');
 const control=await getDocFromServer(doc(db,'dfl_financial_cutover','active'));
 if(auth.currentUser!==user||!control.exists()||control.data().epoch!==1||control.data().enabled!==true||control.metadata.fromCache||control.metadata.hasPendingWrites)throw Error('Novo contrato financeiro ainda não liberado pelo servidor.');
}
export async function enrollFinancialSession(code:string):Promise<void>{
 const user=auth.currentUser;
 if(!financialEpochBuild||!user||!enrollmentCodeValid(code))throw Error('Informe o código de autorização válido.');
 // Do not consume the one-use enrollment code while known legacy work is unresolved.
 try{
  const local=inventoryLegacyCutover(window.localStorage),session=inventoryLegacyCutover(window.sessionStorage);
  if(legacyCutoverPending(local)+legacyCutoverPending(session)>0)throw new LegacyCutoverPendingError(legacyCutoverSummary(local,session));
 }catch(error){if(error instanceof LegacyCutoverPendingError)throw error;throw new LegacyCutoverPendingError();}
 const base=(process.env.NEXT_PUBLIC_DFL_SERVER_ORIGIN?.trim()||'https://dfl-entregas.vercel.app').replace(/\/+$/,'');
 const native=Capacitor.isNativePlatform();
 const url=native?base+'/api/system/financial-enrollment':'/api/system/financial-enrollment';
 // Same-origin Web requests retain the hosting authentication cookie.
 // Native requests remain bearer-only; never send cross-origin cookies.
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
 try{
  const res=await fetch(url,{method:'POST',headers:{authorization:'Bearer '+await user.getIdToken(true),'content-type':'application/json'},body:JSON.stringify({code}),cache:'no-store',credentials:native?'omit':'same-origin',signal:controller.signal});
  const payload=await res.json().catch(()=>null);
  if(!res.ok||typeof payload?.customToken!=='string'||auth.currentUser!==user)throw Error('Autorização não confirmada. Confira a sessão e o código.');
  const result=await signInWithCustomToken(auth,payload.customToken);
  if(result.user.uid!==user.uid||!compatibleFinancialClaims((await result.user.getIdTokenResult()).claims)){
   await auth.signOut();throw Error('Sessão financeira não confirmada.');
  }
 }finally{clearTimeout(timer);}
}
