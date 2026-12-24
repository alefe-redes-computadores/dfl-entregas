'use client';

import { Capacitor } from '@capacitor/core';
import { Zap } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { compareStoreKnowledge, parseSiteStoreFacts, pendingDivergence, type SiteStoreFacts, type StoreDivergence } from '@/lib/operation/store-knowledge';
import { useAppStore } from '@/store/useAppStore';
import { isHmlVariant } from '@/lib/app-variant';

const CACHE_KEY = 'dfl-site-store-facts';
const TTL = 10 * 60_000;

function readCache(): { at: number; raw: unknown } | null {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch { return null; }
}

/** Autoridade é o Site; o aparelho guarda só a última leitura para continuar sem rede. */
function useSiteStoreFacts(): SiteStoreFacts | null {
  const [facts, setFacts] = useState<SiteStoreFacts | null>(null);
  useEffect(() => {
    let active = true;
    const cached = readCache();
    if (cached) setFacts(parseSiteStoreFacts(cached.raw));
    if (cached && Date.now() - cached.at < TTL) return;
    const configured = process.env.NEXT_PUBLIC_DFL_SERVER_ORIGIN?.trim();
    // APK de homologação sem servidor próprio não consulta a produção.
    if (Capacitor.isNativePlatform() && isHmlVariant && !configured) return;
    const origin = (configured || 'https://dfl-entregas.vercel.app').replace(/\/+$/, '');
    const url = Capacitor.isNativePlatform() ? `${origin}/api/integration/site-store` : '/api/integration/site-store';
    void fetch(url, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(10_000) })
      .then(response => response.ok ? response.json() : null)
      .then(raw => {
        const next = parseSiteStoreFacts(raw);
        if (!next) return;
        try { localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), raw })); } catch { /* armazenamento cheio: segue só em memória */ }
        if (active) setFacts(next);
      })
      .catch(() => { /* Site sem resposta: nenhuma sugestão é inventada */ });
    return () => { active = false; };
  }, []);
  return facts;
}

export function SiteKnowledgeCard({ onReview }: { onReview: (domain: StoreDivergence['domain']) => void }) {
  const facts = useSiteStoreFacts();
  const settings = useAppStore(state => state.storeSettings);
  const deliveries = useAppStore(state => state.deliveries);
  const save = useAppStore(state => state.updateStoreSettings);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const item = useMemo(() => {
    if (!facts) return null;
    const since = Date.now() - 30 * 86_400_000;
    const recentOrigins = deliveries.filter(delivery => delivery.origin && Date.parse(delivery.created_at || '') >= since).map(delivery => delivery.origin as string);
    return pendingDivergence(compareStoreKnowledge(facts, { schedule: settings.schedule, storeAddress: settings.storeAddress, recentOrigins }), settings.siteKnowledgeKept);
  }, [facts, deliveries, settings.schedule, settings.storeAddress, settings.siteKnowledgeKept]);
  if (!item) return null;

  const keep = async () => {
    setBusy(true); setError('');
    try { await save({ siteKnowledgeKept: { ...settings.siteKnowledgeKept, [item.key]: item.signature } }); }
    catch { setError('Não foi possível salvar a decisão. Tente novamente.'); }
    finally { setBusy(false); }
  };
  const stacked = item.domain !== 'platform';

  return (
    <section aria-label="Ligeiro · integração com a loja" className="rounded-[20px] bg-zinc-900/70 p-4">
      <p className="flex items-center gap-2 text-xs font-semibold text-sky-300"><Zap size={16} aria-hidden="true" />Ligeiro<span className="font-normal text-zinc-500">· Integração com a loja</span></p>
      <h3 className="mt-3 text-[15px] font-semibold leading-snug text-zinc-50">{item.title}</h3>
      <p className="mt-1 text-xs leading-relaxed text-zinc-400">{item.detail}</p>
      <dl className="mt-3 space-y-2 rounded-xl bg-black/25 p-3 text-xs">
        {[['Site', item.site, 'text-amber-300'], ['Entregas', item.local, 'text-emerald-300']].map(([label, value, tone]) => (
          <div key={label} className={stacked ? '' : 'flex items-center justify-between gap-3'}><dt className="text-zinc-400">{label}</dt><dd className={`${tone} ${stacked ? 'mt-0.5' : 'text-right'}`}>{value}</dd></div>
        ))}
      </dl>
      <button type="button" onClick={() => onReview(item.domain)} className="mt-3 min-h-11 w-full rounded-xl bg-sky-500/15 text-[13px] font-semibold text-sky-200">{item.action}</button>
      <button type="button" onClick={() => void keep()} disabled={busy} aria-busy={busy} className="mt-1 min-h-11 w-full text-[13px] text-zinc-400 disabled:opacity-50">{busy ? 'Salvando…' : 'Manter como está'}</button>
      {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
      {item.domain === 'platform' && <p className="text-[11px] text-zinc-500">Os pedidos anteriores e seus registros são preservados.</p>}
    </section>
  );
}
