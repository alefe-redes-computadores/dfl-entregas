'use client';
import { writeClipboardText } from '@/lib/native/clipboard';
import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { toast } from '@/lib/operational-toast';
import { auth } from '@/lib/firebase';
import { grantHmlOperator, revokeHmlOperator } from '@/lib/access/roles';
import { HML_FIREBASE_PROJECT_ID } from '@/lib/tracking/hml/policy';
import { LogOut } from 'lucide-react';

type Info = { role: string; tenant: string; candidate: string };
type Denial = { reason: string; detail?: string; candidate?: string };
const DENIAL_TEXT: Record<string, string> = {
  NOT_ALLOWLISTED: 'O código desta conta não está na lista de contas de teste do servidor.',
  REVOKED: 'O acesso desta conta foi revogado.',
  OPT_IN_OFF: 'A homologação está desligada no servidor (opt-in).',
  UID_INVALID: 'O código desta conta não foi aceito pelo servidor.',
  GATE: 'O servidor recusou a configuração deste ambiente.',
  TOKEN: 'O servidor não conseguiu confirmar esta sessão.',
  SERVER: 'O servidor não conseguiu consultar a homologação.',
  OFFLINE: 'Sem resposta do servidor de homologação.',
};
/** Só existe em build HML (projeto Firebase do navegador = dfl-finance). Em produção não consulta nada e devolve o fallback.
 * A decisão vem do servidor (mesma função hmlAccess da API). Aprovada, a conta de teste usa o app REAL, com os dados
 * fictícios do dfl-finance; quem protege os dados são as regras do Firestore e o servidor, nunca esta tela. */
export function hmlClientBuild(projectId: string | undefined = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID) {
  return projectId === HML_FIREBASE_PROJECT_ID;
}
const MESSAGING = /^(https?:\/\/(wa\.me|api\.whatsapp\.com|web\.whatsapp\.com)\/|whatsapp:|sms:|tel:|mailto:)/i;
const PRODUCTION = /^https?:\/\/([a-z0-9-]+\.)*(dafamilialanches\.com\.br|dfl-entregas\.vercel\.app)([\/?#:]|$)/i;
/** HML não alcança mensageria real nem a produção: a prévia continua visível, WhatsApp, telefone, compartilhamento
 * do sistema e links produtivos são bloqueados. Imagens geradas são baixadas para conferência em vez de enviadas. */
function blockExternalMessaging() {
  const open = window.open.bind(window);
  const share = typeof navigator.share === 'function' ? navigator.share : null;
  const warn = () => toast.info('Homologação: envio real bloqueado. A prévia acima é o conteúdo que seria enviado.');
  const blocked = (url: string) => {
    if (MESSAGING.test(url)) { warn(); return true; }
    if (PRODUCTION.test(url)) { toast.info('Homologação: link da produção bloqueado.'); return true; }
    return false;
  };
  window.open = ((url?: string | URL, target?: string, features?: string) =>
    blocked(String(url ?? '')) ? null : open(url, target, features)) as typeof window.open;
  const click = (event: MouseEvent) => {
    const link = (event.target as HTMLElement | null)?.closest?.('a[href]');
    if (link && blocked(link.getAttribute('href') || '')) { event.preventDefault(); event.stopPropagation(); }
  };
  document.addEventListener('click', click, true);
  if (share) Object.defineProperty(navigator, 'share', { configurable: true, value: async (data?: ShareData) => {
    for (const file of data?.files ?? []) {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(file); link.download = file.name; link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    }
    toast.info(data?.files?.length ? 'Homologação: compartilhamento bloqueado. O arquivo foi baixado para conferência.' : 'Homologação: envio real bloqueado. A prévia acima é o conteúdo que seria enviado.');
  } });
  return () => {
    window.open = open; document.removeEventListener('click', click, true);
    if (share) delete (navigator as { share?: unknown }).share;
  };
}
export function HmlTesterGate({ uid, fallback, logout, onGranted, children }: { uid: string; fallback: ReactNode; logout: () => Promise<void>; onGranted: (uid: string | null) => void; children: ReactNode }) {
  const enabled = hmlClientBuild();
  const [state, setState] = useState<'checking' | 'allowed' | 'denied'>(enabled ? 'checking' : 'denied');
  const [info, setInfo] = useState<Info | null>(null);
  const [busy, setBusy] = useState(false);
  const [denial, setDenial] = useState<Denial | null>(null);
  const [attempt, setAttempt] = useState(0);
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
        if (response.ok && body?.ok === true) { grantHmlOperator(uid); onGranted(uid); setInfo(body as Info); setState('allowed'); }
        else { setDenial({ reason: String(body?.reason || body?.code || response.status), detail: body?.detail, candidate: body?.candidate }); setState('denied'); }
      } catch { if (active) { setDenial({ reason: 'OFFLINE' }); setState('denied'); } }
    })();
    return () => { active = false; unblock(); revokeHmlOperator(); onGranted(null); };
  }, [enabled, uid, onGranted, attempt]);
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
  if (state === 'denied') return (
    <>
      {enabled && denial && (
        <section aria-label="Motivo da recusa" className="border-b border-amber-500/25 bg-zinc-950 px-5 py-4 text-sm text-zinc-300">
          <p className="font-bold text-amber-200">Homologação · {DENIAL_TEXT[denial.reason] || 'Acesso recusado pelo servidor.'}</p>
          <p className="mt-1 break-all text-xs text-zinc-500">{denial.reason}{denial.detail ? ` · ${denial.detail}` : ''}{denial.candidate ? ` · versão ${denial.candidate}` : ''}</p>
          <p className="mt-2 text-xs text-zinc-500">Código desta conta</p>
          <p className="select-all break-all font-mono text-xs text-zinc-100">{uid}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => { void writeClipboardText(uid).then(() => toast.success('Código copiado.')); }} className="min-h-11 rounded-xl bg-amber-400 px-3 font-semibold text-zinc-950">Copiar código</button>
            <button type="button" onClick={() => { setState('checking'); void auth.currentUser?.getIdToken(true).finally(() => setAttempt((value) => value + 1)); }} className="min-h-11 rounded-xl border border-zinc-800 px-3">Tentar novamente</button>
          </div>
        </section>
      )}
      {fallback}
    </>
  );
  if (state === 'checking') return <div role="status" className="grid min-h-screen place-items-center bg-zinc-950 text-sm text-zinc-400">Verificando acesso de homologação…</div>;
  return (
    <>
      <details role="region" aria-label="Homologação" className="group border-b border-amber-500/25 bg-zinc-950 px-4 text-xs text-zinc-300">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2">
          <span className="min-w-0 flex-1 truncate"><span className="font-bold text-amber-200">Homologação</span><span className="text-zinc-500"> · dados fictícios{info?.candidate ? ` · compilação ${info.candidate}` : ''}</span></span>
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
      {/* Marca permanente: acompanha rolagem, detalhes e modais sem receber toque nem ocupar espaço de controle. */}
      <div data-hml-mark aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-[2147483000] flex flex-col items-center" style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}>
        <span className="h-[2px] w-full bg-amber-400" />
        <span className="rounded-b-md bg-amber-400 px-2 text-[11px] font-black leading-[12px] text-zinc-950">HOMOLOGAÇÃO</span>
      </div>
    </>
  );
}
