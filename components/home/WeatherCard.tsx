'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Capacitor } from '@capacitor/core';
import { isIsolatedEnvironment } from '@/lib/environment-isolation';
import { ChevronRight, Clock3, CloudDrizzle, CloudRain, CloudSun, Route, Users, Zap } from 'lucide-react';
import { auth } from '@/lib/firebase';
import { useAppStore } from '@/store/useAppStore';
import { operationRegion } from '@/lib/operation-region';
import { withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import { nextHours, rainOutlook, weatherFreshness, WEATHER_REFRESH_MS, type WeatherResponse } from '@/lib/weather/contract';

const LAST_READING = 'dfl-weather-last';
const origin = (process.env.NEXT_PUBLIC_DFL_SERVER_ORIGIN?.trim() || 'https://dfl-entregas.vercel.app').replace(/\/+$/, '');
const hour = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', timeZone: 'America/Sao_Paulo' });

export function useWeather(enabled: boolean): { data: WeatherResponse | null; now: number; denied: boolean; missing: boolean } {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 60_000); return () => window.clearInterval(timer); }, []);
  const [data, setData] = useState<WeatherResponse | null>(null);
  const [denied, setDenied] = useState(false);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    if (!enabled) { setData(null); return; }
    let alive = true;
    // Última leitura válida sobrevive ao fechar o app; a idade decide se ainda orienta.
    try { const saved = JSON.parse(window.localStorage.getItem(LAST_READING) || 'null'); if (saved?.status === 'ok') setData(previous => previous ?? { ...saved, stale: true }); } catch { /* sem cache */ }
    const load = async () => {
      if (document.visibilityState === 'hidden') return;
      try {
        const token = await auth.currentUser?.getIdToken();
        if (!token) return;
        const { city, uf } = operationRegion();
        const response = await fetch(`${Capacitor.isNativePlatform() ? origin : ''}/api/weather?city=${encodeURIComponent(city)}&uf=${uf}`, { headers: { authorization: `Bearer ${token}` }, cache: 'no-store' });
        // Recusa de acesso não é falha do fornecedor: dizer isso, sem insistir como se fosse queda.
        if (alive) setDenied(response.status === 401);
        if (response.status === 404) { if (alive) setMissing(true); return; }
        const body = await response.json();
        if (!alive) return;
        setNow(Date.now());
        if (!response.ok || typeof body?.status !== 'string') throw new Error('sem leitura');
        setMissing(false);
        if (body.status === 'ok') try { window.localStorage.setItem(LAST_READING, JSON.stringify(body)); } catch { /* sem espaço */ }
        // Uma falha não apaga a última leitura: ela passa a valer como desatualizada, até expirar.
        setData(previous => body.status === 'unavailable' && previous?.status === 'ok' ? { ...previous, stale: true } : body as WeatherResponse);
      } catch { if (alive) setData(previous => previous?.status === 'ok' ? { ...previous, stale: true } : { status: 'unavailable' }); }
    };
    void load();
    const timer = window.setInterval(load, WEATHER_REFRESH_MS);
    document.addEventListener('visibilitychange', load);
    window.addEventListener('online', load);
    return () => { alive = false; window.clearInterval(timer); document.removeEventListener('visibilitychange', load); window.removeEventListener('online', load); };
  }, [enabled]);
  return { data, now, denied, missing };
}

/** Desenho 10: previsão e preparação. Sem chave, desligada ou sem leitura confiável, nada aparece. */
export function WeatherCard() {
  const router = useRouter();
  const enabled = useAppStore(state => state.storeSettings.weatherEnabled !== false);
  const { data, now, denied, missing } = useWeather(enabled);
  if (enabled && missing) return <p data-weather-card="missing" role="status" className="px-2 text-xs text-zinc-500">Previsão do tempo ainda não ativada no servidor da loja.</p>;
  if (!enabled || !data || data.status === 'not_configured') return null;
  if (denied) return <p data-weather-card="denied" role="status" className="px-2 text-xs text-zinc-500">{isIsolatedEnvironment
    ? 'Previsão não liberada para a conta de teste da homologação.' : 'Previsão indisponível: saia e entre de novo na sua conta.'}</p>;
  if (data.status !== 'ok') return <p data-weather-card="unavailable" role="status" className="px-2 text-xs text-zinc-500">Previsão do tempo indisponível agora.</p>;
  const { report } = data;
  const freshness = weatherFreshness(report, data.stale, now);
  const readAt = new Date(report.fetchedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
  if (freshness === 'expired') return <p data-weather-card="expired" role="status" className="px-2 text-xs text-zinc-500">Previsão expirada: a última leitura é das {readAt}. Sem orientação até atualizar.</p>;
  const hours = nextHours(report, now);
  // "Está chovendo agora" só com leitura atual.
  const outlook = rainOutlook(freshness === 'current' ? report : { ...report, raining: false }, now);
  const Icon = outlook ? CloudRain : CloudSun;
  const go = (href: string) => router.push(withCurrentOperationalReturnTo(href, true));
  return (
    <section data-weather-card={freshness} aria-label="Previsão do tempo" className="rounded-3xl bg-sky-500/[.08] p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-zinc-400">{report.city}</p>
          <p className="mt-1 text-3xl font-bold tabular-nums text-zinc-50">{Math.round(report.tempC)}°C</p>
          <p className="mt-1 text-xs text-sky-200">{report.condition}</p>
        </div>
        <Icon size={46} strokeWidth={1.6} className="shrink-0 text-sky-300" aria-hidden="true" />
      </div>
      {hours.length > 0 && (
        <ul className="mt-3 grid grid-cols-4 gap-1 text-center">
          {hours.map(item => <li key={item.at}><p className="text-xs text-zinc-400">{hour.format(item.at).replace(/\D/g, '')}h</p><CloudDrizzle size={19} className="mx-auto my-1 text-sky-300" aria-hidden="true" /><p className="text-xs font-bold tabular-nums text-sky-200" aria-label={`${item.rainChance}% de chance de chuva`}>{item.rainChance}%</p></li>)}
        </ul>
      )}
      {outlook && (
        <div className="mt-3 border-t border-white/10 pt-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300"><Zap size={15} aria-hidden="true" />Ligeiro</p>
          <p className="mt-2 text-base font-bold text-zinc-50">{outlook.headline}</p>
          <p className="mt-1 text-xs leading-relaxed text-zinc-300">{outlook.peak > 0 ? `A previsão chega a ${outlook.peak}% de chance de chuva nas próximas horas.` : 'A leitura atual indica chuva na cidade.'}</p>
          {([['Revisar previsão de entrega', '/loja', Clock3], ['Conferir disponibilidade da equipe', '/motoboys', Users], ['Reavaliar planejamento das rotas', '/rotas', Route]] as const).map(([label, href, RowIcon]) => (
            <button key={href} type="button" onClick={() => go(href)} className="flex min-h-11 w-full items-center gap-2.5 text-left text-xs font-semibold text-zinc-200"><RowIcon size={16} className="text-sky-300" aria-hidden="true" /><span className="flex-1">{label}</span><ChevronRight size={14} className="text-zinc-500" aria-hidden="true" /></button>
          ))}
        </div>
      )}
      <p className="mt-2 text-xs text-zinc-500">{freshness === 'outdated' ? <span className="text-amber-300">Desatualizada · leitura das {readAt}. </span> : null}Previsão sujeita a alterações · <a href="https://www.weatherapi.com/" target="_blank" rel="noreferrer" className="underline">Dados: {report.source}</a></p>
    </section>
  );
}
