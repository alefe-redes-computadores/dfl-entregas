'use client';
import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { toast } from '@/lib/operational-toast';
import { auth } from '@/lib/firebase';
import { grantHmlOperator, revokeHmlOperator } from '@/lib/access/roles';
import { HML_FIREBASE_PROJECT_ID } from '@/lib/tracking/hml/policy';
import { LogOut } from 'lucide-react';

type Info = { role: string; tenant: string; candidate: string };
/** Só existe em build HML (projeto Firebase do navegador = dfl-finance). Em produção não consulta nada e devolve o fallback.
 * A decisão vem do servidor (mesma função hmlAccess da API). Aprovada, a conta de teste usa o app REAL, com os dados
 * fictícios do dfl-finance; quem protege os dados são as regras do Firestore e o servidor, nunca esta tela. */
export function hmlClientBuild(projectId: string | undefined = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID) {
  return projectId === HML_FIREBASE_PROJECT_ID;
}
const MESSAGING = /^(https?:\/\/(wa\.me|api\.whatsapp\.com|web\.whatsapp\.com)\/|whatsapp:|sms:|tel:)/i;
/** HML não alcança mensageria real: a prévia continua visível, a abertura do WhatsApp/telefone é bloqueada. */
function blockExternalMessaging() {
  const open = window.open.bind(window);
  const warn = () => toast.info('Homologação: envio real bloqueado. A prévia acima é o conteúdo que seria enviado.');
  window.open = ((url?: string | URL, target?: string, features?: string) => {
    if (MESSAGING.test(String(url ?? ''))) { warn(); return null; }
    return open(url, target, features);
  }) as typeof window.open;
  const click = (event: MouseEvent) => {
    const link = (event.target as HTMLElement | null)?.closest?.('a[href]');
    if (link && MESSAGING.test(link.getAttribute('href') || '')) { event.preventDefault(); event.stopPropagation(); warn(); }
  };
  document.addEventListener('click', click, true);
  return () => { window.open = open; document.removeEventListener('click', click, true); };
}
export function HmlTesterGate({ uid, fallback, logout, onGranted, children }: { uid: string; fallback: ReactNode; logout: () => Promise<void>; onGranted: (uid: string | null) => void; children: ReactNode }) {
  const enabled = hmlClientBuild();
  const [state, setState] = useState<'checking' | 'allowed' | 'denied'>(enabled ? 'checking' : 'denied');
  const [info, setInfo] = useState<Info | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const unblock = blockExternalMessaging();
    (async () => {
      try {
        const token = await auth.currentUser?.getIdToken();
        if (!token) throw new Error('sem sessão');
        const response = await fetch('/api/internal/hml-access', { method: 'POST', headers: { authorization: `Bearer ${token}` } });
        const body = await response.json().catch(() => ({}));
        if (!active) return;
        if (response.ok && body?.ok === true) { grantHmlOperator(uid); onGranted(uid); setInfo(body as Info); setState('allowed'); } else setState('denied');
      } catch { if (active) setState('denied'); }
    })();
    return () => { active = false; unblock(); revokeHmlOperator(); onGranted(null); };
  }, [enabled, uid, onGranted]);
  const scenarios = async (action: 'seed_operation' | 'reset_operation') => {
    if (busy) return;
    setBusy(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      const response = await fetch('/api/internal/hml-tracking', { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ action }) });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || body?.ok !== true) throw new Error(body?.reason || body?.code || 'Falha na homologação');
      window.location.reload();
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Falha na homologação'); setBusy(false); }
  };
  if (state === 'denied') return <>{fallback}</>;
  if (state === 'checking') return <div role="status" className="grid min-h-screen place-items-center bg-zinc-950 text-sm text-zinc-400">Verificando acesso de homologação…</div>;
  return (
    <>
      <details role="region" aria-label="Homologação" className="group border-b border-amber-500/25 bg-zinc-950 px-4 text-xs text-zinc-300">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2">
          <span className="min-w-0 flex-1 truncate"><span className="font-bold text-amber-200">Homologação</span><span className="text-zinc-500"> · dados fictícios · {info?.candidate}</span></span>
          <span className="shrink-0 font-semibold text-zinc-400 group-open:text-amber-200">Opções</span>
        </summary>
        <p className="pb-2 text-zinc-500">Envio real bloqueado. Os cenários são fictícios e podem ser alterados à vontade.</p>
        <div className="flex flex-wrap gap-2 pb-3">
          <button type="button" disabled={busy} onClick={() => void scenarios('seed_operation')} className="min-h-11 rounded-xl bg-amber-400 px-3 font-semibold text-zinc-950 disabled:opacity-50">{busy ? 'Aguarde…' : 'Carregar cenários'}</button>
          <button type="button" disabled={busy} onClick={() => void scenarios('reset_operation')} className="min-h-11 rounded-xl border border-zinc-800 px-3">Remover cenários</button>
          <Link href="/hml" className="inline-flex min-h-11 items-center rounded-xl border border-zinc-800 px-3">Acompanhamento</Link>
          <button type="button" onClick={() => void logout()} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-zinc-800 px-3"><LogOut size={14} /> Sair da conta</button>
        </div>
      </details>
      {children}
    </>
  );
}
