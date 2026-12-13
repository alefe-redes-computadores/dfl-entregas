import 'server-only';
import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import {isSuperadminUid} from '@/lib/access/roles';
import {compatibleFinancialClaims} from '@/lib/operation/financial-epoch';

function credential() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return applicationDefault();

  let parsed: { project_id?: string; client_email?: string; private_key?: string };
  try {
    parsed = JSON.parse(raw) as typeof parsed;
  } catch {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON contém JSON inválido.');
  }

  if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON incompleto.');
  }

  return cert({
    projectId: parsed.project_id,
    clientEmail: parsed.client_email,
    privateKey: parsed.private_key.replace(/\\n/g, '\n'),
  });
}

export const adminApp = getApps()[0] || initializeApp({ credential: credential() });
export const adminDb = getFirestore(adminApp);
const rawAuth=getAuth(adminApp);
// Only the separately guarded enrollment endpoint may verify a legacy owner token.
export const adminAuth=new Proxy(rawAuth,{get(target,property){
 if(property==='verifyIdToken')return async(token:string,checkRevoked?:boolean)=>{
  const required=process.env.DFL_FINANCIAL_EPOCH_REQUIRED==='true';
  const actor=await target.verifyIdToken(token,required||checkRevoked);
  if(required&&isSuperadminUid(actor.uid)&&!compatibleFinancialClaims(actor))throw Error('FINANCIAL_SESSION_REQUIRED');
  return actor;
 };
 const value=Reflect.get(target,property,target);
 return typeof value==='function'?value.bind(target):value;
}});
