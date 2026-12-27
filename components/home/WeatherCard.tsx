'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Capacitor } from '@capacitor/core';
import { ChevronRight, Clock3, CloudDrizzle, CloudRain, CloudSun, Route, Users, Zap } from 'lucide-react';
import { auth } from '@/lib/firebase';
import { useAppStore } from '@/store/useAppStore';
import { operationRegion } from '@/lib/operation-region';
import { withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import { nextHours, rainOutlook, WEATHER_REFRESH_MS, type WeatherResponse } from '@/lib/weather/contract';

const origin = (process.env.NEXT_PUBLIC_DFL_SERVER_ORIGIN?.trim() || 'https://dfl-entregas.vercel.app').replace(/\/+$/, '');
const hour = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', timeZone: 'America/Sao_Paulo' });

function useWeather(enabled: boolean): WeatherResponse | null {
  const [data, setData] = useState<WeatherResponse | null>(null);
  useEffect(() => {
    if (!enabled) { setData(null); return; }
    let alive = true;
    const load = async () => {
      if (document.visibilityState === 'hidden') return;
      try {
        const token = await auth.currentUser?.getIdToken();
        if (!token) return;
        const { city, uf } = operationRegion();
        const response = await fetch(`${Capacitor.isNativePlatform() ? origin : ''}/api/weather?city=${encodeURIComponent(city)}&uf=${uf}`, { headers: { authorization: `Bearer ${token}` }, cache: 'no-store' });
        const body = await response.json();
        if (alive && response.ok && typeof body?.status === 'string') setData(body as WeatherResponse);
      } catch { /* sem rede: mantém o que já estava na tela, com o horário da leitura */ }
    };
    void load();
    const timer = window.setInterval(load, WEATHER_REFRESH_MS);
    document.addEventListener('visibilitychange', load);
    return () => { alive = false; window.clearInterval(timer); document.removeEventListener('visibilitychange', load); };
  }, [enabled]);
  return data;
}

/** Desenho 10: previsão e preparação. Sem chave, desligada ou sem leitura confiável, nada aparece. */
export function WeatherCard() {
  const router = useRouter();
  const enabled = useAppStore(state => state.storeSettings.weatherEnabled !== false);
  const data = useWeather(enabled);
  if (!enabled || data?.status !== 'ok') return null;
  const { report, stale } = data;
  const hours = nextHours(report);
  const outlook = rainOutlook(report);
  const Icon = outlook ? CloudRain : CloudSun;
  const go = (href: string) => router.push(withCurrentOperationalReturnTo(href, true));
  return (
    <section data-weather-card aria-label="Previsão do tempo" className="rounded-3xl bg-sky-500/[.08] p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-zinc-400">{report.city}</p>
          <p className="mt-1 text-3xl font-black tabular-nums text-zinc-50">{Math.round(report.tempC)}°C</p>
          <p className="mt-1 text-xs text-sky-200">{report.condition}</p>
        </div>
        <Icon size={46} strokeWidth={1.6} className="shrink-0 text-sky-300" aria-hidden="true" />
      </div>
      {hours.length > 0 && (
        <ul className="mt-3 grid grid-cols-4 gap-1 text-center">
          {hours.map(item => <li key={item.at}><p className="text-[11px] text-zinc-400">{hour.format(item.at).replace(/\D/g, '')}h</p><CloudDrizzle size={19} className="mx-auto my-1 text-sky-300" aria-hidden="true" /><p className="text-xs font-bold tabular-nums text-sky-200" aria-label={`${item.rainChance}% de chance de chuva`}>{item.rainChance}%</p></li>)}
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
      <p className="mt-2 text-[11px] text-zinc-500">{stale ? `Sem atualização agora · leitura das ${new Date(report.fetchedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}. ` : ''}Previsão sujeita a alterações · <a href="https://www.weatherapi.com/" target="_blank" rel="noreferrer" className="underline">Dados: {report.source}</a></p>
    </section>
  );
}
