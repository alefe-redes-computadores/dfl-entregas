'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { auth } from '@/lib/firebase';
import { HmlTrackingCenter } from '@/components/hml/HmlTrackingCenter';
import { HML_FIREBASE_PROJECT_ID } from '@/lib/tracking/hml/policy';
import { ShieldCheck, LogOut } from 'lucide-react';

type Info = { role: string; tenant: string; candidate: string };
/** Só existe em build HML (projeto Firebase do navegador = dfl-finance). Em produção não consulta nada e devolve o fallback.
 * A decisão vem do servidor (mesma função hmlAccess da API): a interface nunca é o mecanismo de segurança. */
export function hmlClientBuild(projectId: string | undefined = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID) {
  return projectId === HML_FIREBASE_PROJECT_ID;
}
export function HmlTesterGate({ fallback, logout }: { fallback: ReactNode; logout: () => Promise<void> }) {
  const enabled = hmlClientBuild();
  const [state, setState] = useState<'checking' | 'allowed' | 'denied'>(enabled ? 'checking' : 'denied');
  const [info, setInfo] = useState<Info | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    (async () => {
      try {
        const token = await auth.currentUser?.getIdToken();
        if (!token) throw new Error('sem sessão');
        const response = await fetch('/api/internal/hml-access', { method: 'POST', headers: { authorization: `Bearer ${token}` } });
        const body = await response.json().catch(() => ({}));
        if (!active) return;
        if (response.ok && body?.ok === true) { setInfo(body as Info); setState('allowed'); } else setState('denied');
      } catch { if (active) setState('denied'); }
    })();
    return () => { active = false; };
  }, [enabled]);
  if (state === 'denied') return <>{fallback}</>;
  if (state === 'checking') return <div role="status" className="grid min-h-screen place-items-center bg-zinc-950 text-sm text-zinc-400">Verificando acesso de homologação…</div>;
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="sticky top-0 z-10 flex items-center gap-2 border-b border-amber-500/25 bg-zinc-950/95 px-4 py-2.5 backdrop-blur">
        <ShieldCheck size={18} className="shrink-0 text-amber-300" />
        <p className="min-w-0 flex-1 text-xs leading-snug"><span className="font-black text-amber-200">HOMOLOGAÇÃO · dados fictícios</span><span className="block truncate text-zinc-400">Candidata {info?.candidate} · {info?.tenant} · mensageria real bloqueada</span></p>
        <button type="button" onClick={() => void logout()} aria-label="Sair da conta" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-300"><LogOut size={16} /></button>
      </header>
      <HmlTrackingCenter />
    </div>
  );
}
