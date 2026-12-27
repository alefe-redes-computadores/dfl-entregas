import { NextRequest, NextResponse } from 'next/server';
import { isSuperadminUid } from '@/lib/access/roles';
import { adminAuth, adminDb } from '@/lib/integration/server/admin';
import { WEATHER_REFRESH_MS, WEATHER_STALE_LIMIT_MS, type WeatherReport, type WeatherResponse } from '@/lib/weather/contract';
import { fetchWeatherApi } from '@/lib/weather/weatherapi';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Teto mensal bem abaixo do plano gratuito (100 mil): protege contra laço ou uso indevido. */
const MONTHLY_CEILING = 20_000;
const NATIVE_ORIGINS = new Set(['https://localhost', 'http://localhost', 'capacitor://localhost']);
function headers(req: NextRequest): Record<string, string> {
  const origin = req.headers.get('origin') || '';
  return { 'cache-control': 'private, no-store, max-age=0', vary: 'Origin', ...(NATIVE_ORIGINS.has(origin) ? {
    'access-control-allow-origin': origin, 'access-control-allow-methods': 'GET, OPTIONS', 'access-control-allow-headers': 'authorization',
  } : {}) };
}
export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: NATIVE_ORIGINS.has(req.headers.get('origin') || '') ? 204 : 403, headers: headers(req) });
}

export async function GET(req: NextRequest) {
  const answer = (body: WeatherResponse | { error: string }, status = 200) => NextResponse.json(body, { status, headers: headers(req) });
  try {
    const bearer = req.headers.get('authorization') || '';
    const decoded = bearer.startsWith('Bearer ') ? await adminAuth.verifyIdToken(bearer.slice(7), true) : null;
    if (!decoded || !isSuperadminUid(decoded.uid)) return answer({ error: 'Não autorizado.' }, 401);
  } catch {
    return answer({ error: 'Não autorizado.' }, 401);
  }
  const key = process.env.WEATHER_API_KEY?.trim();
  if (!key) return answer({ status: 'not_configured' });
  // Só cidade e estado da loja: nenhum dado de cliente sai para o fornecedor.
  const city = String(req.nextUrl.searchParams.get('city') || '').replace(/[^\p{L} .'-]/gu, '').trim().slice(0, 60);
  const uf = String(req.nextUrl.searchParams.get('uf') || '').replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase();
  if (!city || !uf) return answer({ status: 'unavailable' });
  const id = `${city}_${uf}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, '-');
  try {
    // Cache compartilhado entre aparelhos e instâncias.
    const ref = adminDb.collection('system_weather_cache').doc(id);
    const usageRef = adminDb.collection('system_weather_cache').doc('usage');
    const now = Date.now(), month = new Date(now).toISOString().slice(0, 7);
    const cached = (await ref.get()).data()?.report as WeatherReport | undefined;
    const usable = cached && now - cached.fetchedAt < WEATHER_STALE_LIMIT_MS ? cached : null;
    if (usable && now - usable.fetchedAt < WEATHER_REFRESH_MS) return answer({ status: 'ok', report: usable, stale: false });
    const allowed = await adminDb.runTransaction(async tx => {
      const usage = (await tx.get(usageRef)).data();
      const calls = usage?.month === month ? Number(usage.calls) || 0 : 0;
      if (calls >= MONTHLY_CEILING) return false;
      tx.set(usageRef, { month, calls: calls + 1 });
      return true;
    });
    const report = allowed ? await fetchWeatherApi(key, `${city}, ${uf}, Brazil`, now).catch(() => null) : null;
    if (!report) return answer(usable ? { status: 'ok', report: usable, stale: true } : { status: 'unavailable' });
    await ref.set({ report });
    // Histórico operacional fica desligado até a licença de guarda ser conferida pelo proprietário.
    if (process.env.WEATHER_HISTORY_ENABLED === '1') {
      await adminDb.collection('system_weather_history').doc(`${id}_${new Date(now).toISOString().slice(0, 13)}`)
        .set({ at: now, tempC: report.tempC, raining: report.raining, condition: report.condition, source: report.source });
    }
    return answer({ status: 'ok', report, stale: false });
  } catch {
    return answer({ status: 'unavailable' });
  }
}
