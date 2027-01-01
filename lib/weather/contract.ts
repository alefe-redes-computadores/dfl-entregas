/** LI02: contrato independente de fornecedor. A tela e o Ligeiro só conhecem estes formatos. */
export type WeatherHour = { at: number; rainChance: number; tempC: number };
export type WeatherReport = {
  city: string; fetchedAt: number; tempC: number; condition: string; raining: boolean;
  maxC: number | null; minC: number | null; hours: WeatherHour[]; source: string;
};
export type WeatherResponse =
  | { status: 'ok'; report: WeatherReport; stale: boolean }
  | { status: 'not_configured' | 'unavailable' };

export const WEATHER_REFRESH_MS = 20 * 60_000;
/** Depois disso a leitura antiga deixa de servir para orientar a operação. */
export const WEATHER_STALE_LIMIT_MS = 3 * 60 * 60_000;
export const RAIN_ALERT_CHANCE = 60;

export const nextHours = (report: WeatherReport, now = Date.now(), count = 4) =>
  report.hours.filter(hour => hour.at + 60 * 60_000 > now).slice(0, count);

export type WeatherFreshness = 'current' | 'outdated' | 'expired';
/** Vale o tempo decorrido desde a leitura, não o último estado recebido do servidor. */
export function weatherFreshness(report: WeatherReport, serverStale: boolean, now = Date.now()): WeatherFreshness {
  const age = now - report.fetchedAt;
  if (age >= WEATHER_STALE_LIMIT_MS) return 'expired';
  return serverStale || age >= WEATHER_REFRESH_MS * 2 ? 'outdated' : 'current';
}

/** Só orienta quando há chance relevante nas próximas horas. Nunca altera prazo, equipe ou rota. */
export function rainOutlook(report: WeatherReport, now = Date.now()): { peak: number; headline: string } | null {
  const peak = Math.max(0, ...nextHours(report, now, 5).map(hour => hour.rainChance));
  if (report.raining) return { peak, headline: 'Está chovendo agora' };
  return peak >= RAIN_ALERT_CHANCE ? { peak, headline: 'Prepare sua operação para a chuva' } : null;
}

/** Maior chance de chuva dentro do próximo expediente, só com leitura atual e acima do limite de alerta. */
export function shiftRainChance(report: WeatherReport, serverStale: boolean, from: number, to: number, now = Date.now()): number | null {
  if (weatherFreshness(report, serverStale, now) === 'expired') return null;
  const chances = report.hours.filter(hour => hour.at + 60 * 60_000 > from && hour.at < to).map(hour => hour.rainChance);
  const peak = chances.length ? Math.max(...chances) : 0;
  return peak >= RAIN_ALERT_CHANCE ? peak : null;
}
