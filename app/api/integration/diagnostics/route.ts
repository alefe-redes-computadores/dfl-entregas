import { NextRequest, NextResponse } from 'next/server';
import { isSuperadminUid } from '@/lib/access/roles';
import { adminAuth } from '@/lib/integration/server/admin';
import { drainReverseIntegrationEventIds } from '@/lib/integration/server/reverseRelay';
import { recentReverseOutboxIssues, reverseOutboxStats, reconciledAnalyticsCount, supersededCommercialCount } from '@/lib/integration/server/reverseOutboxRepository';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const NATIVE_ORIGINS=new Set(['https://localhost','http://localhost','capacitor://localhost']);
function headers(req:NextRequest):Record<string,string>{
 const origin=req.headers.get('origin')||'';
 return {'cache-control':'private, no-store, max-age=0',vary:'Origin',...(NATIVE_ORIGINS.has(origin)?{
  'access-control-allow-origin':origin,
  'access-control-allow-methods':'GET, POST, OPTIONS',
  'access-control-allow-headers':'authorization, content-type',
 }: {})};
}
const answer=(req:NextRequest,body:unknown,init?:{status?:number})=>NextResponse.json(body,{...init,headers:headers(req)});
export async function OPTIONS(req:NextRequest){
 return NATIVE_ORIGINS.has(req.headers.get('origin')||'')?new NextResponse(null,{status:204,headers:headers(req)}):new NextResponse(null,{status:403,headers:headers(req)});
}


const OWNER_EMAIL = 'alefejohsefe@gmail.com';

async function authorize(req: NextRequest) {
  const header = req.headers.get('authorization') || '';
  if (!header.startsWith('Bearer ')) throw new Error('UNAUTHORIZED');
  const decoded = await adminAuth.verifyIdToken(header.slice(7));
  if (!isSuperadminUid(decoded.uid)) throw new Error('UNAUTHORIZED');
  const email = String(decoded.email || '').trim().toLowerCase();
  const configured = (process.env.DFL_ADMIN_EMAILS || OWNER_EMAIL)
    .split(',').map((item) => item.trim().toLowerCase()).filter(Boolean);
  if (!email || !configured.includes(email)) throw new Error('UNAUTHORIZED');
}

function failure(req:NextRequest,error: unknown) {
  const unauthorized = error instanceof Error && error.message === 'UNAUTHORIZED';
  return answer(req,
    { ok: false, error: unauthorized ? 'Nao autorizado.' : 'Nao foi possivel consultar a recuperacao.' },
    { status: unauthorized ? 401 : 500 },
  );
}

export async function GET(req: NextRequest) {
  try {
    await authorize(req);
    const [stats, issues, archived, superseded] = await Promise.all([reverseOutboxStats(), recentReverseOutboxIssues(), reconciledAnalyticsCount(), supersededCommercialCount()]);
    return answer(req,{ ok: true, stats: {...stats,reconciled:archived,superseded}, issues });
  } catch (error) {
    return failure(req,error);
  }
}

export async function POST(req: NextRequest) {
  try {
    await authorize(req);
    const body = await req.json().catch(() => ({})) as { eventId?: unknown };
    const eventId = String(body.eventId || '').trim();
    if (!eventId || eventId.length > 240) {
      return answer(req,{ ok: false, error: 'Evento invalido.' }, { status: 400 });
    }
    const relay = await drainReverseIntegrationEventIds([eventId], { allowDeadLetter: true });
    return answer(req,{ ok: relay.ok, relay }, { status: relay.ok ? 200 : 409 });
  } catch (error) {
    return failure(req,error);
  }
}
