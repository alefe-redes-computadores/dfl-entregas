import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PRODUCTION_SITE_HOSTS = ['dafamilialanches.com.br', 'www.dafamilialanches.com.br', 'dafamilialanches.vercel.app'];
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
    // Isolamento: homologação nunca lê o Site de produção.
    const hml = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID === 'dfl-finance';
    if (hml && PRODUCTION_SITE_HOSTS.includes(target.hostname)) return unavailable();
    // O Site de homologação tem proteção de acesso: o segredo de automação da Vercel só existe no servidor,
    // só sai na homologação e só para um endereço da Vercel; redirecionamento é recusado.
    const bypass = process.env.DFL_SITE_HML_BYPASS_SECRET?.trim();
    const access: Record<string, string> = hml && bypass && target.hostname.endsWith('.vercel.app') ? { 'x-vercel-protection-bypass': bypass } : {};
    const response = await fetch(target, { headers: access, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000) });
    if (!response.ok) return unavailable();
    const body = await response.text();
    if (body.length > 100_000) return unavailable();
    return NextResponse.json(JSON.parse(body), { headers });
  } catch { return unavailable(); }
}
