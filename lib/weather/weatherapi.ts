/**
 * Adaptador WeatherAPI.com (somente servidor). Usa apenas o que o plano gratuito oferece:
 * forecast.json, até 3 dias, sem alertas, histórico ou recursos de avaliação.
 */
import type { WeatherReport } from './contract';

export const WEATHERAPI_SOURCE = 'WeatherAPI.com';

const num = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/** Resposta incompleta não vira previsão: devolve null em vez de completar com zero. */
export function parseWeatherApi(data: any, fetchedAt: number): WeatherReport | null {
  const temp = num(data?.current?.temp_c);
  const city = String(data?.location?.name || '').trim();
  if (temp === null || !city) return null;
  const days: any[] = Array.isArray(data?.forecast?.forecastday) ? data.forecast.forecastday : [];
  const hours = days.slice(0, 2).flatMap(day => (Array.isArray(day?.hour) ? day.hour : [])).flatMap((hour: any) => {
    const at = num(hour?.time_epoch), rain = num(hour?.chance_of_rain ?? Number(hour?.chance_of_rain)), tempC = num(hour?.temp_c);
    return at === null || rain === null || tempC === null ? [] : [{ at: at * 1000, rainChance: Math.round(rain), tempC }];
  });
  return {
    city, fetchedAt, tempC: temp, condition: String(data.current.condition?.text || '').trim(),
    raining: (num(data.current.precip_mm) ?? 0) > 0, maxC: num(days[0]?.day?.maxtemp_c), minC: num(days[0]?.day?.mintemp_c),
    hours, source: WEATHERAPI_SOURCE,
  };
}

export async function fetchWeatherApi(key: string, place: string, now = Date.now()): Promise<WeatherReport | null> {
  const query = new URLSearchParams({ key, q: place, days: '3', lang: 'pt', aqi: 'no', alerts: 'no' });
  const response = await fetch(`https://api.weatherapi.com/v1/forecast.json?${query}`, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
  if (!response.ok) return null;
  return parseWeatherApi(await response.json(), now);
}
