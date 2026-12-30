import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/integration/server/admin';
import { assertSignedIntegrationRequest } from '@/lib/integration/server/signature';
import { buildSiteSummary, summaryRange } from '@/lib/reports/siteSummary';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const LIMIT = 4000;
const noStore = { 'cache-control': 'private, no-store' };

/** Leitura assinada pelo Site: totais operacionais do período. Não grava nada. */
export async function POST(request: NextRequest) {
  const body = await request.text();
  try {
    if (body.length > 512) throw new Error('corpo grande demais');
    assertSignedIntegrationRequest({ body, timestamp: request.headers.get('x-dfl-timestamp'),
      signature: request.headers.get('x-dfl-signature'), eventId: 'site-summary', expectedEventId: 'site-summary' });
  } catch {
    return NextResponse.json({ ok: false, error: 'UNAUTHORIZED' }, { status: 401, headers: noStore });
  }
  let range: ReturnType<typeof summaryRange> = null;
  try { range = summaryRange(JSON.parse(body)); } catch { range = null; }
  if (!range) return NextResponse.json({ ok: false, error: 'INVALID_RANGE' }, { status: 400, headers: noStore });
  const names = ['deliveries', 'routes', 'customers', 'motoboys', 'operational_expenses'] as const;
  const snaps = await Promise.all(names.map(name => adminDb.collection(name).limit(LIMIT + 1).get()));
  // Recorte truncado viraria total parcial: melhor não publicar.
  if (snaps.some(snap => snap.size > LIMIT)) return NextResponse.json({ ok: false, error: 'TOO_LARGE' }, { status: 503, headers: noStore });
  const [deliveries, routes, customers, motoboys, expenses] = snaps.map(snap => snap.docs.map(doc => ({ ...doc.data(), id: doc.id }))) as any[];
  return NextResponse.json({ ok: true, generatedAt: new Date().toISOString(),
    ...buildSiteSummary({ ...range, deliveries, routes, customers, motoboys, expenses }) }, { headers: noStore });
}
