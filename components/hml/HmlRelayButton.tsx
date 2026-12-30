'use client';
import { useState } from 'react';
import { Send } from 'lucide-react';
import { auth } from '@/lib/firebase';
import { isHmlOperator } from '@/lib/access/roles';
import { relayNote } from '@/lib/integration/client/relayNote';
import { useAppStore } from '@/store/useAppStore';

/** Visível apenas para a conta de teste na homologação (inerte em produção e no APK). */
export function HmlRelayButton({ uid }: { uid: string | undefined }) {
  const [state, setState] = useState<{ busy: boolean; note: string }>({ busy: false, note: '' });
  if (!uid || !isHmlOperator(uid)) return null;
  const send = async () => {
    setState({ busy: true, note: '' });
    try {
      const token = await auth.currentUser?.getIdToken();
      const response = await fetch('/api/internal/hml-relay', { method: 'POST', headers: { authorization: 'Bearer ' + token }, cache: 'no-store' });
      const body = await response.json().catch(() => null);
      const deliveries = useAppStore.getState().deliveries;
      setState({ busy: false, note: relayNote(body, response.ok, id => deliveries.find(d => d.id === id)?.customer_name || 'um pedido') });
    } catch { setState({ busy: false, note: 'Sem conexão com a homologação.' }); }
  };
  return <section className="space-y-2">
    <button type="button" disabled={state.busy} onClick={() => void send()} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-sky-500/30 px-3 text-xs font-bold text-sky-300 disabled:opacity-50">
      <Send size={14} aria-hidden="true" />{state.busy ? 'Enviando…' : 'Homologação: enviar atualizações ao Site'}
    </button>
    {state.note && <p role="status" className="text-center text-xs text-zinc-400">{state.note}</p>}
  </section>;
}
