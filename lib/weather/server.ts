/** Leitura compartilhada da previsão: um só consumo do fornecedor para app, agendador e Site. Só servidor. */
import { adminDb } from '@/lib/integration/server/admin';
import { WEATHER_REFRESH_MS, WEATHER_STALE_LIMIT_MS, type WeatherReport, type WeatherResponse } from '@/lib/weather/contract';
import { normalizeRegion } from '@/lib/operation-region';
import { fetchWeatherApi } from '@/lib/weather/weatherapi';

/** Teto mensal bem abaixo do plano gratuito (100 mil): protege contra laço ou uso indevido. */
const MONTHLY_CEILING = 20_000;
const LEASE_MS = 30_000;
const RETRY_AFTER_MS = 2 * 60_000;

export const cleanCity = (value: unknown) => String(value || '').replace(/[^\p{L} .'-]/gu, '').trim().slice(0, 60);
export const cleanUf = (value: unknown) => String(value || '').replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase();
const cacheId = (city: string, uf: string) => `${city}_${uf}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, '-');

/** Só o que já está guardado: nunca consulta o fornecedor. */
export async function cachedWeather(city: string, uf: string, now = Date.now()): Promise<WeatherResponse> {
  const report = (await adminDb.collection('system_weather_cache').doc(cacheId(city, uf)).get()).data()?.report as WeatherReport | undefined;
  return report && now - report.fetchedAt < WEATHER_STALE_LIMIT_MS ? { status: 'ok', report, stale: now - report.fetchedAt >= WEATHER_REFRESH_MS * 2 } : { status: 'unavailable' };
}

export async function sharedWeather(key: string, city: string, uf: string): Promise<WeatherResponse> {
  const id = `${city}_${uf}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, '-');
  try {
    // Cache compartilhado entre aparelhos e instâncias.
    const ref = adminDb.collection('system_weather_cache').doc(id);
    const usageRef = adminDb.collection('system_weather_cache').doc('usage');
    const now = Date.now(), month = new Date(now).toISOString().slice(0, 7);
    // Leitura, reserva da consulta e consumo na mesma transação: só um aparelho ou instância consulta por vez.
    const { usable, allowed } = await adminDb.runTransaction(async tx => {
      const stored = (await tx.get(ref)).data() as { report?: WeatherReport; busyUntil?: number } | undefined;
      const cached = stored?.report;
      const usable = cached && now - cached.fetchedAt < WEATHER_STALE_LIMIT_MS ? cached : null;
      if ((usable && now - usable.fetchedAt < WEATHER_REFRESH_MS) || Number(stored?.busyUntil) > now) return { usable, allowed: false };
      const usage = (await tx.get(usageRef)).data();
      const calls = usage?.month === month ? Number(usage.calls) || 0 : 0;
      if (calls >= MONTHLY_CEILING) return { usable, allowed: false };
      tx.set(usageRef, { month, calls: calls + 1 });
      tx.set(ref, { busyUntil: now + LEASE_MS }, { merge: true });
      return { usable, allowed: true };
    });
    if (!allowed && usable && now - usable.fetchedAt < WEATHER_REFRESH_MS) return ({ status: 'ok', report: usable, stale: false });
    const report = allowed ? await fetchWeatherApi(key, `${city}, ${uf}, Brazil`, now).catch(error => { console.warn('weather: fornecedor falhou', (error as { name?: string })?.name || 'erro'); return null; }) : null;
    if (!report) {
      // Falha do fornecedor: espera antes de tentar de novo, sem gastar a franquia a cada tela aberta.
      if (allowed) await ref.set({ busyUntil: now + RETRY_AFTER_MS }, { merge: true });
      return (usable ? { status: 'ok', report: usable, stale: true } : { status: 'unavailable' });
    }
    await ref.set({ report });
    // Histórico operacional fica desligado até a licença de guarda ser conferida pelo proprietário.
    if (process.env.WEATHER_HISTORY_ENABLED === '1') {
      await adminDb.collection('system_weather_history').doc(`${id}_${new Date(now).toISOString().slice(0, 13)}`)
        .set({ at: now, tempC: report.tempC, raining: report.raining, condition: report.condition, source: report.source });
    }
    return ({ status: 'ok', report, stale: false });
  } catch (error) {
    // Só o código do erro: sem chave, endereço consultado ou dado de cliente.
    console.warn('weather: leitura indisponível', (error as { code?: string; name?: string })?.code || (error as { name?: string })?.name || 'erro');
    return ({ status: 'unavailable' });
  }
}

/** Cidade configurada da loja (mesma regra do app); sem chave ou com a previsão desligada, não consulta nada. */
export async function collectStoreWeather(): Promise<{ status: string }> {
  const key = process.env.WEATHER_API_KEY?.trim();
  if (!key) return { status: 'not_configured' };
  const settings = (await adminDb.collection('store').doc('store_settings').get()).data() || {};
  const region = normalizeRegion(settings.operationCity, settings.operationUf);
  const city = cleanCity(region.city), uf = cleanUf(region.uf);
  if (!city || !uf || settings.weatherEnabled === false) return { status: 'off' };
  return { status: (await sharedWeather(key, city, uf)).status };
}
