'use client';
import { writeClipboardText } from '@/lib/native/clipboard';
import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, type User } from 'firebase/auth';
import { auth, googleProvider } from '@/lib/firebase';
import { confirmOperationalAction } from '@/lib/operation/operational-confirmation';
import { STAGE_LABEL, type Stage } from '@/lib/tracking/hml/policy';

type Status = { ok: boolean; reusableLink?: boolean; ready?: boolean; reason?: string; version?: { sha: string; adminProject: string | null; clientProject: string | null };
  flags?: { code: boolean; customer: boolean; s2s: boolean }; capabilities?: { mode: string; kill_switch: boolean; public: boolean; issue: boolean } | null;
  canIssue?: boolean; stages?: Record<string, Stage>; blocker?: string | null; synthetic?: number; scenarios?: { id: string; label: string; note: string }[]; siteHost?: string; messaging?: string };
const yes = (v?: boolean) => (v ? 'Sim' : 'Não');
export function HmlTrackingCenter() {
  const [user, setUser] = useState<User | null>(null);
  const [st, setSt] = useState<Status | null>(null);
  const [msg, setMsg] = useState('');
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => onAuthStateChanged(auth, setUser), []);
  const call = useCallback(async (action: string, scenario?: string) => {
    if (!user) return null;
    setBusy(true);
    try {
      const token = await user.getIdToken();
      const r = await fetch('/api/internal/hml-tracking', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ action, scenario }) });
      return { status: r.status, data: await r.json().catch(() => ({})) };
    } finally { setBusy(false); }
  }, [user]);
  const refresh = useCallback(async () => {
    const r = await call('status');
    if (r?.status === 401) setMsg('Esta conta não está autorizada como dona de teste da homologação.');
    else if (r) { setSt(r.data as Status); setMsg(''); }
  }, [call]);
  useEffect(() => { if (user) void refresh(); }, [user, refresh]);
  const run = async (action: string, scenario?: string) => {
    if (action === 'reset' && !(await confirmOperationalAction({title:'Apagar pedidos fictícios?',description:'Remove somente os pedidos de teste do acompanhamento.',confirmLabel:'Apagar'}))) return;
    if (action === 'd05_on' && !(await confirmOperationalAction({title:'Ligar o ensaio do link reutilizável?',description:'Só nesta homologação, com pedidos de teste e sem mensagem real. Avise o Site antes e desligue ao terminar.',confirmLabel:'Ligar ensaio'}))) return;
    const r = await call(action, scenario);
    if (!r) return;
    if (action === 'd05_off') setLink('');
    const d = r.data as { ok?: boolean; link?: string; reason?: string; code?: string; prepared?: number; removed?: number };
    if (d.link) setLink(d.link);
    setMsg(d.ok ? (action === 'prepare' || action === 'restore' ? `Cenários restaurados: ${d.prepared}.` : action === 'reset' ? `Removidos: ${d.removed}.` : action === 'advance' ? 'Estado avançado (eventos novos registrados).' : action === 'd05_on' ? 'Ensaio ligado. O próximo link abre mais de uma vez.' : action === 'd05_off' ? 'Ensaio desligado. Os links reutilizáveis foram revogados.' : 'Link gerado abaixo (aparece só uma vez).') : `Não foi possível: ${d.reason || d.code || r.status}`);
    void refresh();
  };
  const card = 'rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4';
  const btn = 'min-h-11 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 text-sm font-bold text-emerald-200 disabled:opacity-50';
  return (
    <main className="mx-auto max-w-2xl space-y-4 p-4 text-zinc-100">
      <h1 className="text-xl font-black">Homologação · Acompanhamento do pedido</h1>
      <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-100">Ambiente de teste. Pedidos fictícios, nenhuma mensagem real e nenhum dado de cliente.</p>
      {!user ? <button className={btn} onClick={() => void signInWithPopup(auth, googleProvider)}>Entrar com a conta de administrador de teste</button> : (
        <>
          <div className={card}>
            <p className="text-sm font-bold">Estado</p>
            {!st ? <p className="mt-2 text-sm text-zinc-400">Carregando…</p> : !st.ready ? <p className="mt-2 text-sm text-amber-200">Bloqueada: {st.reason}</p> : (
              <ul className="mt-2 space-y-1 text-sm text-zinc-300">
                <li>Versão: {st.version?.sha} · Firebase do servidor: {st.version?.adminProject} · do navegador: {st.version?.clientProject}</li>
                <li>Núcleo ligado: {yes(st.flags?.code)} · Acesso do cliente certificado: {yes(st.flags?.customer)} · Chaves Site↔Entregas: {yes(st.flags?.s2s)}</li>
                <li>Modo: {st.capabilities?.mode ?? 'não preparado'} · Emissão liberada: {yes(st.canIssue)} · Pedidos fictícios: {st.synthetic}</li>
                {st.blocker && <li className="text-amber-200">{st.blocker}</li>}
                <li>{st.messaging}</li>
              </ul>)}
          </div>
          <div className="flex flex-wrap gap-2">
            <button className={btn} disabled={busy || !st?.ready} onClick={() => void run('restore')}>Preparar / restaurar cenários</button>
            <button className={btn} disabled={busy || !st?.ready} onClick={() => void run('reset')}>Reset seguro</button>
          </div>
          {st?.ready && (
            <div className={card}>
              <p className="text-sm font-bold">Gerar link de acompanhamento fictício</p>
              <div className="mt-3 space-y-2">
                {st.scenarios?.map(s => { const stage = st.stages?.[s.id]; const closed = stage === 'entregue'; return (
                  <div key={s.id} className="flex items-center justify-between gap-3">
                    <div><p className="text-sm font-semibold">{s.label}</p><p className="text-xs text-zinc-400">{s.note}</p>
                      {stage && <p className={`text-xs ${closed ? 'text-amber-200' : 'text-zinc-300'}`}>Agora: {STAGE_LABEL[stage]}{closed ? '. Não recebe link novo; restaure os cenários.' : ''}</p>}</div>
                    <div className="flex gap-2">
                      <button className={btn} disabled={busy || !st.canIssue || closed} onClick={() => void run('advance', s.id)}>Avançar estado</button>
                      <button className={btn} disabled={busy || !st.canIssue || closed} onClick={() => void run('issue', s.id)}>Gerar link</button>
                    </div>
                  </div>); })}
              </div>
              {!st.canIssue && <p className="mt-2 text-xs text-zinc-400">{st.blocker}</p>}
            </div>)}
          {st?.ready && (
            <div className={card}>
              <p className="text-sm font-bold">Link que abre mais de uma vez</p>
              <p className="mt-1 text-xs text-zinc-400">{st.reusableLink ? 'Ensaio ligado. Ao desligar, os links emitidos param de abrir.' : 'Desligado: cada link abre uma única vez.'}</p>
              <button className={`${btn} mt-2`} disabled={busy || !st.canIssue} onClick={() => void run(st.reusableLink ? 'd05_off' : 'd05_on')}>{st.reusableLink ? 'Desligar ensaio' : 'Ligar ensaio'}</button>
            </div>)}
          {link && <div className={card}><p className="text-sm font-bold">{st?.reusableLink ? 'Link de teste reutilizável' : 'Link (uso único, expira em 2 horas)'}</p><p className="mt-2 break-all text-xs text-zinc-300">{link}</p>
            <button className={`${btn} mt-2`} onClick={() => void writeClipboardText(link)}>Copiar</button></div>}
          {msg && <p role="status" className="text-sm text-zinc-200">{msg}</p>}
        </>)}
    </main>
  );
}
