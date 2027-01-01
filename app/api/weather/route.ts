import { NextRequest, NextResponse } from 'next/server';
import { isSuperadminUid } from '@/lib/access/roles';
import { adminApp, adminAuth, adminDb } from '@/lib/integration/server/admin';
import { adminProjectIdFrom, hmlAccess } from '@/lib/tracking/hml/policy';
import type { WeatherResponse } from '@/lib/weather/contract';
import { cleanCity, cleanUf, sharedWeather } from '@/lib/weather/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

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

/** Só na homologação: a conta de teste autorizada (mesma regra do acesso HML, com revogação) pode ler a previsão.
 * Em produção hmlAccess recusa (HML_OFF) e continua valendo apenas a conta do proprietário. */
async function hmlWeatherReader(uid: string): Promise<boolean> {
  const env = process.env as Record<string, string | undefined>;
  const project = adminProjectIdFrom(env.FIREBASE_SERVICE_ACCOUNT_JSON) || (typeof adminApp?.options?.projectId === 'string' ? adminApp.options.projectId : null);
  if (!hmlAccess(env, uid, project).allowed) return false;
  return !(await adminDb.collection('hml_revoked_uids').doc(uid).get()).exists;
}

export async function GET(req: NextRequest) {
  const answer = (body: WeatherResponse | { error: string }, status = 200) => NextResponse.json(body, { status, headers: headers(req) });
  try {
    const bearer = req.headers.get('authorization') || '';
    const decoded = bearer.startsWith('Bearer ') ? await adminAuth.verifyIdToken(bearer.slice(7), true) : null;
    if (!decoded || !(isSuperadminUid(decoded.uid) || await hmlWeatherReader(decoded.uid))) return answer({ error: 'Não autorizado.' }, 401);
  } catch {
    return answer({ error: 'Não autorizado.' }, 401);
  }
  const key = process.env.WEATHER_API_KEY?.trim();
  if (!key) return answer({ status: 'not_configured' });
  // Só cidade e estado da loja: nenhum dado de cliente sai para o fornecedor.
  const city = cleanCity(req.nextUrl.searchParams.get('city'));
  const uf = cleanUf(req.nextUrl.searchParams.get('uf'));
  if (!city || !uf) return answer({ status: 'unavailable' });
  try {
    return answer(await sharedWeather(key, city, uf));
  } catch (error) {
    // Só o código do erro: sem chave, endereço consultado ou dado de cliente.
    console.warn('weather: leitura indisponível', (error as { code?: string; name?: string })?.code || (error as { name?: string })?.name || 'erro');
    return answer({ status: 'unavailable' });
  }
}
