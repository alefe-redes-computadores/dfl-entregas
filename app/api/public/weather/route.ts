import { NextRequest, NextResponse } from 'next/server';
import { cachedWeather, cleanCity, cleanUf } from '@/lib/weather/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Para o Site e o Bão: a previsão da cidade já guardada pela loja. Sem chave, sem cliente e sem nova consulta ao fornecedor. */
export async function GET(req: NextRequest) {
  const city = cleanCity(req.nextUrl.searchParams.get('city')), uf = cleanUf(req.nextUrl.searchParams.get('uf'));
  const headers = { 'cache-control': 'public, max-age=0, s-maxage=600', 'access-control-allow-origin': '*' };
  if (!city || !uf) return NextResponse.json({ status: 'unavailable' }, { headers });
  try { return NextResponse.json(await cachedWeather(city, uf), { headers }); }
  catch { return NextResponse.json({ status: 'unavailable' }, { status: 503 }); }
}
