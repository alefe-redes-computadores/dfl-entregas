import {NextRequest,NextResponse} from 'next/server';
import {adminAuth,adminDb} from '@/lib/integration/server/admin';
import {isSuperadminUid} from '@/lib/access/roles';
import {mergeCustomerIdentity,undoCustomerIdentity,customerIdentityHistory,saveIdentityDecisions,checkCustomerIdentity} from '@/lib/integration/server/customerIdentity360';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const native=new Set(['https://localhost','http://localhost','capacitor://localhost']);
const headers=(r:NextRequest):Record<string,string>=>native.has(r.headers.get('origin')||'')?{'access-control-allow-origin':r.headers.get('origin')!,'access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'authorization, content-type','vary':'Origin'}:{};
const reply=(r:NextRequest,v:unknown,status=200)=>NextResponse.json(v,{status,headers:{...headers(r),'cache-control':'private, no-store'}});
export function OPTIONS(r:NextRequest){return new NextResponse(null,{status:native.has(r.headers.get('origin')||'')?204:403,headers:headers(r)});}
export async function POST(r:NextRequest){
 const bearer=r.headers.get('authorization')||'';if(!bearer.startsWith('Bearer '))return reply(r,{ok:false},401);
 let uid:string;try{const actor=await adminAuth.verifyIdToken(bearer.slice(7),true);if(!isSuperadminUid(actor.uid))return reply(r,{ok:false},403);uid=actor.uid;}catch{return reply(r,{ok:false},401);}
 try{const raw=await r.text();if(raw.length>200000)return reply(r,{ok:false},422);const p=JSON.parse(raw);
 if(p.action==='history')return reply(r,{ok:true,...await customerIdentityHistory(adminDb,uid)});
 if(p.action==='check')return reply(r,{ok:true,...await checkCustomerIdentity(adminDb,p.sourceId,p.targetId)});
 if(p.action==='dismiss'){await saveIdentityDecisions(adminDb,uid,p.keys);return reply(r,{ok:true});}
 if(p.action==='merge'&&typeof p.automatic==='boolean')return reply(r,{ok:true,...await mergeCustomerIdentity(adminDb,uid,p.sourceId,p.targetId,p.automatic)});
 if(p.action==='undo')return reply(r,{ok:true,...await undoCustomerIdentity(adminDb,uid,p.id)});
 return reply(r,{ok:false},422);
 }catch(error){return reply(r,{ok:false,message:error instanceof Error&&/^(Cadastro|Não há|Há pedidos|Histórico|O cadastro|Pedidos alterados|Unificação|Revisão|Limite)/.test(error.message)?error.message:'Não foi possível confirmar a operação.'},409);}
}
