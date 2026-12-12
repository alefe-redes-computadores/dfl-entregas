import {NextRequest,NextResponse} from 'next/server';
import {createHash} from 'node:crypto';
import {getAuth} from 'firebase-admin/auth';
import {adminApp,adminDb} from '@/lib/integration/server/admin';
import {isSuperadminUid} from '@/lib/access/roles';
import {enrollmentCodeValid,enrollmentEligible,FINANCIAL_EPOCH} from '@/lib/operation/financial-epoch';
export const runtime='nodejs';export const dynamic='force-dynamic';
const native=new Set(['https://localhost','http://localhost','capacitor://localhost']);
const headers=(r:NextRequest):Record<string,string>=>({
 'cache-control':'private, no-store','x-content-type-options':'nosniff',
 ...(native.has(r.headers.get('origin')||'')?{'access-control-allow-origin':r.headers.get('origin')!,'access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'authorization, content-type','vary':'Origin'}:{})
});
const reply=(r:NextRequest,data:unknown,status=200)=>NextResponse.json(data,{status,headers:headers(r)});
export function OPTIONS(r:NextRequest){return new NextResponse(null,{status:native.has(r.headers.get('origin')||'')?204:403,headers:headers(r)});}
export async function POST(r:NextRequest){
 if(process.env.DFL_FINANCIAL_ENROLLMENT_ENABLED!=='true')return reply(r,{ok:false},503);
 const bearer=r.headers.get('authorization')||'';
 if(!bearer.startsWith('Bearer ')||bearer.length>8192)return reply(r,{ok:false},401);
 const rawAuth=getAuth(adminApp);
 try{
  const actor=await rawAuth.verifyIdToken(bearer.slice(7),true);
  if(!isSuperadminUid(actor.uid)||actor.firebase.sign_in_provider!=='google.com'||Date.now()/1000-actor.auth_time>300||actor.auth_time>Date.now()/1000+30)return reply(r,{ok:false},403);
  const raw=await r.text();if(raw.length>128)return reply(r,{ok:false},400);
  const p=JSON.parse(raw);if(!p||Object.keys(p).length!==1||!enrollmentCodeValid(p.code))return reply(r,{ok:false},400);
  const hash=createHash('sha256').update(p.code).digest('hex');
  const ref=adminDb.collection('dfl_financial_cutover').doc('enroll-'+hash);
  const snap=await ref.get();
  if(!enrollmentEligible(snap.data(),actor.uid,Date.now()))return reply(r,{ok:false},403);
  // Mint before CAS, but never return a token unless the single-use reservation commits.
  const customToken=await rawAuth.createCustomToken(actor.uid,{dfl_finance_epoch:FINANCIAL_EPOCH});
  const accepted=await adminDb.runTransaction(async tx=>{
   const current=await tx.get(ref);
   if(!enrollmentEligible(current.data(),actor.uid,Date.now()))return false;
   tx.update(ref,{used_at:new Date().toISOString()});return true;
  });
  return accepted?reply(r,{ok:true,customToken}):reply(r,{ok:false},403);
 }catch{return reply(r,{ok:false},403);}
}
