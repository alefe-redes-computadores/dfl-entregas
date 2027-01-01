'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CloudOff, RotateCw } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { acknowledgeUnverifiedWrites, readWriteJournal, WRITE_JOURNAL_EVENT, writeJournalSummary, type WriteKind, type WriteReceipt } from '@/lib/operation/operational-write-journal';
import { mayReconcileAfterReconnect, RECONNECT_DELAY_MS } from '@/lib/operation/reconnect-policy';
import { useServerQueuePending } from '@/hooks/useServerQueuePending';
import { LOCAL_SNAPSHOT_EVENT, localSnapshotProblem, type LocalSnapshotProblem } from '@/lib/store/operationalPersistStorage';
import { toast } from '@/lib/operational-toast';
import { supersededRecovery } from '@/lib/operation/operational-sync-attempt';
import { waitForPendingWrites } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { serverQueueDrained } from '@/lib/operation/server-queue';

const KIND_LABEL:Record<WriteKind,string>={delivery:'Pedido',route_order:'Ordem da rota',route_change:'Mudança na rota',purchase:'Compra',stock_movement:'Movimentação de estoque',stock_integration:'Baixa de estoque',route_departure:'Saída de rota',delivery_completion:'Conclusão de entrega'};
const clock=(at:string)=>new Date(at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});

/** Nenhum listener Firestore nem polling. Banner não afirma que dados foram enviados. */
export function ConnectivityRecovery() {
  const owner = useAppStore((state) => state.user?.uid);
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);
  const [unverified, setUnverified] = useState(0);
  const [open, setOpen] = useState<WriteReceipt[]>([]);
  const serverQueue = useServerQueuePending(owner);
  const [snapshotProblem, setSnapshotProblem] = useState<LocalSnapshotProblem>(null);
  useEffect(() => {
    const refresh = () => setSnapshotProblem(localSnapshotProblem());
    refresh();
    window.addEventListener(LOCAL_SNAPSHOT_EVENT, refresh);
    return () => window.removeEventListener(LOCAL_SNAPSHOT_EVENT, refresh);
  }, []);
  const [reviewing, setReviewing] = useState(false);
  const offlineSeen = useRef(false);
  const lastAttempt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    offlineSeen.current=false;lastAttempt.current=0;
    const refresh = () => {
      const isOnline = navigator.onLine !== false;
      setOnline(isOnline);
      if (!isOnline) offlineSeen.current = true;
      const journal = readWriteJournal(owner);
      const summary = writeJournalSummary(journal);
      setOpen(journal.filter(entry => entry.status === 'pending' || entry.status === 'unverified'));
      setPending(summary.pending);
      setUnverified(summary.unverified);
      return summary;
    };
    const onOnline = () => {
      // Se o app reiniciou com escrita incerta, a retomada em primeiro plano
      // também pode solicitar UMA leitura de reconciliação (sem replay).
      const hasUnverified = refresh().unverified > 0;
      const wasOffline = offlineSeen.current || hasUnverified;
      const snapshot = useAppStore.getState();
      if (!mayReconcileAfterReconnect({
        wasOffline, online: navigator.onLine !== false,
        authenticated: Boolean(owner && snapshot.user?.uid === owner && snapshot.authLoaded),
        hydrated: snapshot.hasHydrated, syncing: snapshot.isSyncing,
        elapsedSinceLastAttemptMs: Date.now() - lastAttempt.current,
        hasSyncError: snapshot.syncError,
        hasUnverifiedWrite: hasUnverified,
      })) return;
      if (timer.current) return;
      const requestedAt = Date.now();
      timer.current = setTimeout(() => {
        timer.current=null;
        const current = useAppStore.getState();
        if (supersededRecovery(owner, requestedAt)) return;
        const stillUnverified = readWriteJournal(owner).some(x => x.status === 'unverified');
        if(document.visibilityState==='hidden'||!mayReconcileAfterReconnect({wasOffline:offlineSeen.current||stillUnverified,online:navigator.onLine!==false,authenticated:Boolean(owner&&current.user?.uid===owner&&current.authLoaded),hydrated:current.hasHydrated,syncing:current.isSyncing,elapsedSinceLastAttemptMs:Date.now()-lastAttempt.current,hasSyncError:current.syncError,hasUnverifiedWrite:stillUnverified}))return;
        // Só consumir cooldown após realmente disparar a leitura.
        lastAttempt.current = Date.now();
        offlineSeen.current = false;
        // Leitura de reconciliação, NÃO replay nem confirmação de escrita.
        void current.initData();
      }, RECONNECT_DELAY_MS);
    };
    const onForeground = () => {
      if (document.visibilityState !== 'hidden') onOnline();
    };
    refresh();
    window.addEventListener('focus', onForeground);
    window.addEventListener('dfl:app-foreground', onForeground);
    document.addEventListener('visibilitychange', onForeground);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', refresh);
    window.addEventListener(WRITE_JOURNAL_EVENT, refresh);
    return () => {
      window.removeEventListener('focus', onForeground);
      window.removeEventListener('dfl:app-foreground', onForeground);
      document.removeEventListener('visibilitychange', onForeground);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', refresh);
      window.removeEventListener(WRITE_JOURNAL_EVENT, refresh);
      if (timer.current) clearTimeout(timer.current);
      timer.current=null;
    };
  }, [owner]);

  const fullNotice = snapshotProblem ? <div role="status" data-storage-problem={snapshotProblem} className="mx-3 mt-2 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/[.08] px-3 py-2 text-xs text-amber-100"><AlertTriangle size={17} className="mt-0.5 shrink-0"/><div><span className="font-semibold">{snapshotProblem==='full'?'Armazenamento do app cheio neste aparelho':snapshotProblem==='lost'?'A cópia local foi apagada pelo aparelho':'Cópia local não pôde ser aberta'}</span><p className="mt-0.5 text-[11px] leading-relaxed text-amber-200/85">{snapshotProblem==='full'?'A cópia para uso sem internet parou de ser atualizada. Mantenha a internet ligada.':snapshotProblem==='lost'?'Mantenha a internet ligada até os dados serem recarregados do servidor.':'Os dados guardados foram preservados. Mantenha a internet ligada e reabra o app.'}</p></div></div> : null;
  if (!owner || (online && !unverified && !pending && !serverQueue)) return owner ? fullNotice : null;
  return (<>
    {fullNotice}
    <div role="status" aria-live="polite" className="mx-3 mt-2 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/[.08] px-3 py-2 text-xs text-amber-100">
      {!online ? <CloudOff size={17} className="mt-0.5 shrink-0" /> : unverified ? <AlertTriangle size={17} className="mt-0.5 shrink-0" /> : <RotateCw size={17} className="mt-0.5 shrink-0 animate-spin" />}
      <div>
        <span className="font-semibold">{!online ? 'Sem conexão detectada' : unverified ? 'Operações anteriores precisam de conferência' : 'Aguardando confirmação do servidor'}</span>{serverQueue&&<p data-server-queue className="mt-0.5 text-[11px] font-semibold text-amber-100">Há alterações guardadas neste aparelho que o servidor ainda não recebeu.</p>}
        <p className="mt-0.5 text-[11px] leading-relaxed text-amber-200/85">
          {!online ? 'Dados locais podem estar desatualizados; gravações críticas não devem ser consideradas confirmadas.' :
           unverified ? `${unverified} ${unverified===1?'operação':'operações'} sem confirmação conhecida após reinício. Confira o histórico antes de repetir.` :
           pending ? `${pending} ${pending===1?'gravação':'gravações'} aguardando resposta. A posição visual não é prova de sincronização.` :
           'O envio segue automaticamente. Não apague os dados do app antes disso.'}
        </p>
        {!online&&<div className="mt-2 grid grid-cols-2 gap-2 text-[11px] leading-relaxed">
          <p className="rounded-lg bg-zinc-950/40 p-2"><strong className="block text-emerald-300">No aparelho</strong>Consultar o que já carregou e manter rascunhos.</p>
          <p className="rounded-lg bg-zinc-950/40 p-2"><strong className="block text-amber-200">Espera a internet</strong>Confirmar gravações, Site e mensagens.</p>
        </div>}
        {!online&&<button type="button" onClick={()=>{if(navigator.onLine===false)toast.error('Ainda sem conexão.');else window.dispatchEvent(new Event('online'));}} className="mt-1 min-h-11 text-[11px] font-bold text-amber-100 underline underline-offset-2">Tentar novamente</button>}
        {online&&unverified>0&&<button type="button" data-review-writes disabled={reviewing} onClick={async()=>{setReviewing(true);try{await useAppStore.getState().initData();const now=useAppStore.getState();if(now.syncError||now.isSyncing)toast.error('Ainda não consegui atualizar. Tente novamente.');else if(!await serverQueueDrained(()=>waitForPendingWrites(db)))toast.error('Ainda há alterações esperando o servidor. Deixe o app aberto com internet e toque de novo.');else{acknowledgeUnverifiedWrites(owner);toast.success('Dados atualizados com o servidor. Confira a rota ou o pedido.');}}finally{setReviewing(false);}}} className="mt-1 min-h-11 text-[11px] font-bold text-amber-100 underline underline-offset-2 disabled:opacity-50">{reviewing?'Atualizando…':'Atualizar e encerrar o aviso'}</button>}
        {open.length>0&&<details data-ligeiro-sync className="mt-1"><summary className="flex min-h-11 cursor-pointer items-center text-[11px] font-bold text-amber-100">Ver o que falta confirmar</summary>
          <ul className="space-y-1 pb-1">{open.slice(-6).map(entry=><li key={entry.token} className="flex justify-between gap-3 text-[11px] text-amber-200/90"><span className="min-w-0">{KIND_LABEL[entry.kind]} · {clock(entry.at)}</span><span className="shrink-0 font-semibold">{entry.status==='pending'?'Aguardando':'Conferir'}</span></li>)}</ul>
        </details>}
      </div>
    </div>
  </>);
}
