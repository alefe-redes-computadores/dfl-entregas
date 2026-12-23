import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const headers = { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' };
const unavailable = () => NextResponse.json({ ok: false, error: 'SITE_STORE_UNAVAILABLE' }, { status: 503, headers });

/**
 * Ponte somente leitura para os fatos públicos da loja no Site do mesmo ambiente
 * (o destino vem da configuração do servidor, nunca do aparelho: HML lê HML).
 */
export async function GET() {
  const configured = process.env.DFL_SITE_INTEGRATION_URL?.trim();
  if (!configured) return unavailable();
  try {
    const target = new URL('/api/public/store', new URL(configured).origin);
    if (target.protocol !== 'https:') return unavailable();
    const response = await fetch(target, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000) });
    if (!response.ok) return unavailable();
    const body = await response.text();
    if (body.length > 100_000) return unavailable();
    return NextResponse.json(JSON.parse(body), { headers });
  } catch { return unavailable(); }
}
