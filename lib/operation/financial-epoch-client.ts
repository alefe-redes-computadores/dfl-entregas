import {auth,db} from '@/lib/firebase';
import {getIdTokenResult,signInWithCustomToken} from 'firebase/auth';
import {doc,getDocFromServer} from 'firebase/firestore';
import {Capacitor} from '@capacitor/core';
import {isHmlOperator} from '@/lib/access/roles';
import {compatibleFinancialClaims,enrollmentCodeValid,financialEpochBuild,inventoryLegacyCutover,legacyCutoverPending,legacyCutoverSummary,LegacyCutoverPendingError} from './financial-epoch';
export async function assertNewFinancialEncodingAuthorized():Promise<void>{
 const user=auth.currentUser;
 // HML (dfl-finance): a conta de teste admitida opera o contrato novo sobre dados sintéticos; inerte em produção.
 if(financialEpochBuild&&user&&isHmlOperator(user.uid))return;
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

/** Explicit issuance from an already admitted owner; never persist the code. */
export async function issueFinancialEnrollment():Promise<{code:string;expiresAt:number}>{
 const user=auth.currentUser;
 if(!financialEpochBuild||!user||!compatibleFinancialClaims((await user.getIdTokenResult()).claims)||auth.currentUser!==user)throw Error('Use uma sessão já autorizada.');
 const native=Capacitor.isNativePlatform();
 const base=(process.env.NEXT_PUBLIC_DFL_SERVER_ORIGIN?.trim()||'https://dfl-entregas.vercel.app').replace(/\/+$/,'');
 const url=native?base+'/api/system/financial-enrollment':'/api/system/financial-enrollment';
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
 try{
  const response=await fetch(url,{method:'POST',headers:{authorization:'Bearer '+await user.getIdToken(true),'content-type':'application/json'},body:JSON.stringify({issue:true}),cache:'no-store',credentials:native?'omit':'same-origin',signal:controller.signal});
  const payload=await response.json().catch(()=>null);
  if(auth.currentUser!==user)throw Error('A conta mudou. Nenhuma autorização exibida.');
  if(response.status===429)throw Error('Um código foi gerado recentemente. Aguarde um minuto antes de solicitar outro.');
  if(!response.ok||payload?.ok!==true||!enrollmentCodeValid(payload.code)||!Number.isSafeInteger(payload.expiresAt)||payload.expiresAt<=Date.now()||payload.expiresAt>Date.now()+6*60000)throw Error('Não foi possível gerar a autorização. Confira a sessão e a conexão.');
  return {code:payload.code,expiresAt:payload.expiresAt};
 }finally{clearTimeout(timer);}
}
