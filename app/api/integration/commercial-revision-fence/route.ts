import { NextRequest, NextResponse } from 'next/server';
import { assertSignedIntegrationRequest } from '@/lib/integration/server/signature';
import { applyRevisionFence,parseRevisionFence } from '@/lib/integration/server/commercialRevisionFence';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function POST(req:NextRequest){
 try{
  const raw=await req.text();
  if(raw.length>4096)return NextResponse.json({ok:false,error:'REVISION_INVALID'},{status:400});
  const input=parseRevisionFence(JSON.parse(raw));
  assertSignedIntegrationRequest({body:raw,timestamp:req.headers.get('x-dfl-timestamp'),signature:req.headers.get('x-dfl-signature'),eventId:req.headers.get('x-dfl-event-id'),expectedEventId:input.eventId});
  const result=await applyRevisionFence(input);
  return NextResponse.json({ok:true,...result},{headers:{'cache-control':'no-store','x-dfl-event-id':input.eventId}});
 }catch(e){
  const code=e instanceof Error?e.message:'';
  return NextResponse.json({ok:false,error:/^REVISION_[A-Z_]+$/.test(code)?code:'REVISION_UNAVAILABLE'},{status:/assinatura|timestamp|SIGNING_SECRET/i.test(code)?401:/^REVISION_[A-Z_]+$/.test(code)?409:503});
 }
}
