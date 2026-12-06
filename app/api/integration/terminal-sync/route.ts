import {NextRequest,NextResponse} from 'next/server';
import {adminAuth} from '@/lib/integration/server/admin';
import {isSuperadminUid} from '@/lib/access/roles';
import {resolveTerminalSync} from '@/lib/integration/server/terminalSyncResolution';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const nativeOrigins=new Set(['https://localhost','http://localhost','capacitor://localhost']);
function cors(req:NextRequest):Record<string,string>{const origin=req.headers.get('origin')||'';return nativeOrigins.has(origin)?{'access-control-allow-origin':origin,'access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'authorization, content-type','vary':'Origin'}:{};}
const json=(req:NextRequest,body:unknown,status=200)=>NextResponse.json(body,{status,headers:cors(req)});
export async function OPTIONS(req:NextRequest){return new NextResponse(null,{status:nativeOrigins.has(req.headers.get('origin')||'')?204:403,headers:cors(req)});}
export async function POST(req:NextRequest){
 const token=req.headers.get('authorization')||'';
 try{if(!token.startsWith('Bearer '))return json(req,{error:'Sessão necessária'},401);
 const decoded=await adminAuth.verifyIdToken(token.slice(7));if(!isSuperadminUid(decoded.uid))return json(req,{error:'Acesso restrito'},403);
 }catch{return json(req,{error:'Sessão inválida'},401);}
 const body=await req.json().catch(()=>null);
 if(!body||typeof body.id!=='string'||!body.id||body.id.length>240||body.id.includes('/')||typeof body.completedAt!=='string'||!Number.isFinite(Date.parse(body.completedAt)))return json(req,{error:'Identidade da baixa inválida'},400);
 try{return json(req,await resolveTerminalSync(body.id,body.completedAt));}
 catch{console.error('[terminal-sync] falha de reconciliação dirigida');return json(req,{error:'Não foi possível confirmar a integração. A baixa permanece registrada.'},503);}
}
