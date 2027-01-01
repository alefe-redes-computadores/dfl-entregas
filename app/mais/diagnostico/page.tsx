'use client';
import { writeClipboardText } from '@/lib/native/clipboard';
import { LigeiroMark } from '@/components/assistant/LigeiroNote';
import { syncDiagnosisFact } from '@/lib/operation/ligeiro-signals';
import { confirmOperationalAction } from '@/lib/operation/operational-confirmation';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Activity, BellRing, ChevronLeft, ChevronRight, Clipboard, Database, RefreshCw, RotateCcw, Send, ShieldCheck, Trash2 } from 'lucide-react';
import { toast, operationalErrorExplanation } from '@/lib/operational-toast';
import {operationalBackTarget,withCurrentOperationalReturnTo} from '@/lib/native/navigation';
import { useAppStore } from '@/store/useAppStore';
import { restoreWebCopy } from '@/lib/store/operationalPersistStorage';
import { ReportMaintenanceCard } from '@/components/reports/ReportMaintenanceCard';
import {
  clearSyncDiagnostics,
  readSyncDiagnostics,
  syncDiagnosticText,
  summarizeSyncHealth,
  SYNC_DIAGNOSTIC_EVENT,
  type SyncDiagnostic,
} from '@/lib/sync-diagnostics';
import { auth } from '@/lib/firebase';
import { rankSyncCollectionVolumes } from '@/lib/operation/sync-volume-ranking';
import { acknowledgeUnverifiedWrites, readWriteJournal, WRITE_JOURNAL_EVENT, writeJournalSummary, type WriteReceipt } from '@/lib/operation/operational-write-journal';
import { ACTION_LATENCY_EVENT, actionLatencyDiagnosticText, clearActionLatencies, readActionLatencies, summarizeActionLatencies, type ActionLatencySample } from '@/lib/operation/action-latency';
import { MessageTraceCard } from '@/components/diagnostics/MessageTraceCard';
import { RelationalEvidence } from '@/components/diagnostics/RelationalEvidence';
import { PageHeader } from '@/components/layout/PageHeader';
import { DiagnosticRunner } from '@/components/diagnostics/DiagnosticRunner';
import { useLiveHealth } from '@/lib/operation/client/live-health-client';
import { LegacyImportAuditCard } from '@/components/diagnostics/LegacyImportAuditCard'; // DFL_R202_LEGACY_AUDIT

import { isSuperadminUid } from '@/lib/access/roles';
const SERVER_ORIGIN = (process.env.NEXT_PUBLIC_DFL_SERVER_ORIGIN?.trim() || 'https://dfl-entregas.vercel.app').replace(/\/+$/, '');

import {parseRecoveryEvidence, confirmsRecoveryEvent} from '@/lib/operation/recovery-evidence';
import { PremiumEmptyState } from '@/components/ui/premium';
import { clientCredentials } from '@/lib/native/client-credentials';

type RecoveryIssue = {
  eventId: string; eventType: string; entityId: string; routeId: string;
  status: string; attempts: number; occurredAt: string; updatedAt: string;
  nextAttemptAt: string | null; lastError: string | null;
};

const dateTime = (value: string) => {
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) return 'Data indisponível';
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(parsed);
};

export default function OperationalDiagnosticsPage() {
  const router = useRouter();
  const user = useAppStore((state) => state.user);
  const initData = useAppStore((state) => state.initData);
  const isSyncing = useAppStore((state) => state.isSyncing);
  const syncError = useAppStore((state) => state.syncError);
  const [syncChecking, setSyncChecking] = useState(false);
  const syncClickLockRef = useRef(false);
  const recoveryClickLockRef = useRef(false);
  const ownerUid=user?.uid??null;
  const [scopedEntries,setScopedEntries]=useState<{owner:string|null;rows:SyncDiagnostic[]}>({owner:null,rows:[]});
  const entries=useMemo(()=>scopedEntries.owner===ownerUid?scopedEntries.rows:[],[scopedEntries,ownerUid]);
  const setEntries=(rows:SyncDiagnostic[])=>setScopedEntries({owner:ownerUid,rows});
  const [latencies, setLatencies] = useState<ActionLatencySample[]>([]);
  const [writeReceipts, setWriteReceipts] = useState<WriteReceipt[]>([]);
  const [pendingNotifications, setPendingNotifications] = useState<number | null>(null);
  const [pendingPreview, setPendingPreview] = useState<
    Array<{ id: number; title: string; at?: string }>
  >([]);
  const deliveries=useAppStore(s=>s.deliveries);
  const routes=useAppStore(s=>s.routes);
  const deliveryIds=useMemo(()=>new Set(deliveries.map(d=>d.id)),[deliveries]);
  const routeIds=useMemo(()=>new Set(routes.map(r=>r.id)),[routes]);
  const [recoveryEvidence, setRecovery] = useState<{owner:string;observedAt:string;stats:Record<string,number>;issues:RecoveryIssue[]} | null>(null);
  const recovery=recoveryEvidence?.owner===ownerUid?recoveryEvidence:null;
  const [recoveryError,setRecoveryError]=useState(false);
  const [recoveryBusy, setRecoveryBusy] = useState('');
  const isAdmin = isSuperadminUid(user?.uid);
  const serviceHealth=useLiveHealth();
  const [storageEvidence,setStorageEvidence]=useState<{owner:string;at:number;usage:number|null;quota:number|null;persistent:boolean|null}|null>(null);
  const [storageBusy,setStorageBusy]=useState(false);
  const storageCheck=async()=>{
    if(!ownerUid||!isAdmin||storageBusy)return;
    setStorageBusy(true);
    let usage:number|null=null,quota:number|null=null,persistent:boolean|null=null;
    try{if(navigator.storage?.estimate){const estimate=await navigator.storage.estimate();usage=typeof estimate.usage==='number'&&Number.isFinite(estimate.usage)?estimate.usage:null;quota=typeof estimate.quota==='number'&&Number.isFinite(estimate.quota)&&estimate.quota>0?estimate.quota:null;}}catch{/* absence is explicit */}
    try{if(navigator.storage?.persisted)persistent=await navigator.storage.persisted();}catch{/* absence is explicit */}
    if(useAppStore.getState().user?.uid===ownerUid)setStorageEvidence({owner:ownerUid,at:Date.now(),usage,quota,persistent});
    setStorageBusy(false);
  };
  const storage=storageEvidence?.owner===ownerUid?storageEvidence:null;

  useEffect(() => {
    const refresh = () => setWriteReceipts(readWriteJournal(user?.uid));
    refresh();
    window.addEventListener(WRITE_JOURNAL_EVENT, refresh);
    return () => window.removeEventListener(WRITE_JOURNAL_EVENT, refresh);
  }, [user?.uid]);
  const writeHealth = useMemo(() => writeJournalSummary(writeReceipts), [writeReceipts]);

  // Dados do relay são da sessão que os consultou; trocar o Google limpa a prévia.
  useEffect(() => { setRecovery(null);setRecoveryError(false); }, [user?.uid]);

  useEffect(() => {
    if (user && !isAdmin) router.replace('/mais');
  }, [isAdmin, router, user]);

  useEffect(() => {
    setLatencies(readActionLatencies());
    if (!Capacitor.isNativePlatform()) return;
    void LocalNotifications.getPending()
      .then((result) => {
        setPendingNotifications(result.notifications.length);
        setPendingPreview(
          result.notifications.slice(0, 8).map((item) => ({
            id: item.id,
            title: item.title || 'Notificação operacional',
            at: item.schedule?.at
              ? new Date(item.schedule.at).toISOString()
              : undefined,
          })),
        );
      })
      .catch(() => setPendingNotifications(null));
  }, []);

  const summary = useMemo(() => {
    const successes = entries.filter((entry) => entry.status === 'success');
    const total = successes.reduce((sum, entry) => sum + entry.totalDocuments, 0);
    const repeatedHighVolume = successes
      .slice(0, 3)
      .filter((entry) => entry.totalDocuments >= 300).length >= 2;
    return {
      last: entries[0],
      total,
      errors: entries.filter((entry) => entry.status === 'error').length,
      repeatedHighVolume,
    };
  }, [entries]);

  const localHealth = useMemo(() => summarizeSyncHealth(entries), [entries]);
  const syncFact = syncDiagnosisFact({unverified:writeHealth.unverified,pending:writeHealth.pending,failed:Boolean(syncError)||localHealth.latestFailed,lastSuccessAt:localHealth.latestSuccessAt});
  const collectionHotspots = useMemo(() => rankSyncCollectionVolumes(entries), [entries]);
  const actionLatencyGroups = useMemo(() => summarizeActionLatencies(latencies), [latencies]);
  useEffect(() => {
    const refreshLatency = () => setLatencies(readActionLatencies());
    window.addEventListener(ACTION_LATENCY_EVENT, refreshLatency);
    return () => window.removeEventListener(ACTION_LATENCY_EVENT, refreshLatency);
  }, []);

  // A tela aberta acompanha novos diagnósticos sem polling nem fetch adicional.
  useEffect(() => {
    const onRecorded = () => {if((useAppStore.getState().user?.uid??null)===ownerUid)setEntries(readSyncDiagnostics(ownerUid));};
    onRecorded();
    window.addEventListener(SYNC_DIAGNOSTIC_EVENT, onRecorded);
    return () => window.removeEventListener(SYNC_DIAGNOSTIC_EVENT, onRecorded);
  }, [ownerUid]);

  const recoveryUrl = Capacitor.isNativePlatform()
    ? `${SERVER_ORIGIN}/api/integration/diagnostics`
    : '/api/integration/diagnostics';

  const loadRecovery = async (fromRetry = false) => {
    const currentUser = auth.currentUser;
    if (!currentUser||currentUser.uid!==ownerUid||!isSuperadminUid(currentUser.uid)) return;
    if (recoveryClickLockRef.current && !fromRetry) return;
    setRecoveryError(false);
    if (!fromRetry) {
      recoveryClickLockRef.current = true;
      setRecoveryBusy('loading');
    }
    try {
      const token=await currentUser.getIdToken();
      if(auth.currentUser!==currentUser||useAppStore.getState().user?.uid!==currentUser.uid)return;
      const response = await fetch(recoveryUrl, {
        headers: { authorization: `Bearer ${token}` },
        cache: 'no-store', credentials: clientCredentials(), signal: AbortSignal.timeout(20000),
      });
      const payload = await response.json();
      if (!response.ok || payload.ok !== true) throw new Error('Consulta remota não confirmada.');
      // Another Google account may have signed in before the request finished.
      if (auth.currentUser?.uid !== currentUser.uid) return;
      if(auth.currentUser!==currentUser||useAppStore.getState().user?.uid!==currentUser.uid)return;
      const evidence=parseRecoveryEvidence(payload);
      if(!evidence)throw new Error('Resposta da recuperação não reconhecida.');
      setRecovery({owner:currentUser.uid,observedAt:new Date().toISOString(),...evidence});
    } catch (error) {
      if (auth.currentUser?.uid !== currentUser.uid) return;
      if(auth.currentUser!==currentUser||useAppStore.getState().user?.uid!==currentUser.uid)return;
      setRecoveryError(true);
      toast.error('Não foi possível consultar a recuperação.',{description:operationalErrorExplanation(error)});
    } finally {
      if (!fromRetry) {
        setRecoveryBusy('');
        recoveryClickLockRef.current = false;
      }
    }
  };

  const retryEvent = async (eventId: string) => {
    const currentUser = auth.currentUser;
    if (!currentUser||currentUser.uid!==ownerUid||!isSuperadminUid(currentUser.uid)||recoveryBusy||recoveryClickLockRef.current||recoveryError)return;
    if(!recovery?.issues.some(issue=>issue.eventId===eventId))return;
    const sameRecoverySession=()=>auth.currentUser===currentUser&&useAppStore.getState().user?.uid===currentUser.uid;
    recoveryClickLockRef.current = true;
    setRecoveryBusy(eventId);
    toast.loading('Reprocessando somente este evento...', { id: 'recovery-event' });
    try {
      const token=await currentUser.getIdToken();
      if(!sameRecoverySession())return;
      const response = await fetch(recoveryUrl, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ eventId }), cache: 'no-store', credentials: clientCredentials(), signal: AbortSignal.timeout(20000),
      });
      const payload = await response.json();
      if (!sameRecoverySession()) return;
      if (!response.ok || !confirmsRecoveryEvent(payload,eventId)) throw new Error('O serviço não confirmou este evento.');
      toast.success('Site aceitou o evento. WhatsApp não verificado.', { id: 'recovery-event' });
      await loadRecovery(true);
      if (!sameRecoverySession()) return;
      await initData();
      if (auth.currentUser===currentUser&&useAppStore.getState().user?.uid===currentUser.uid&&ownerUid===currentUser.uid) setEntries(readSyncDiagnostics(currentUser.uid));
    } catch (error) {
      if (!sameRecoverySession()) return;
      setRecoveryError(true);
      toast.error('Reprocessamento não confirmado.', { id: 'recovery-event', description: operationalErrorExplanation(error) });
    } finally {
      setRecoveryBusy('');
      recoveryClickLockRef.current = false;
    }
  };

  const copy = async () => {
    try {
      await writeClipboardText(syncDiagnosticText(entries) + '\n\n' + actionLatencyDiagnosticText(latencies));
      toast.success('Diagnóstico copiado.');
    } catch {
      toast.error('Não foi possível copiar o diagnóstico.');
    }
  };

  const clear = async () => {
    if(!(await confirmOperationalAction({title:'Limpar o histórico técnico?',description:'Apaga só os registros de diagnóstico deste aparelho. Lançamentos, operações sem confirmação e dados da loja não são afetados.',confirmLabel:'Limpar histórico',danger:true})))return;
    if(!ownerUid||useAppStore.getState().user?.uid!==ownerUid||!clearSyncDiagnostics(ownerUid)){toast.warning('Não foi possível limpar o histórico desta conta.');return;}
    clearActionLatencies();
    setEntries([]);
    setLatencies([]);
    toast.success('Histórico local apagado.');
  };

  const handleSync = async () => {
    if (syncClickLockRef.current || isSyncing || syncChecking) {
      toast.info('A sincronização já está em andamento.', { id: 'sync-toast' });
      return;
    }
    const currentUser=useAppStore.getState().user;
    if(!currentUser||currentUser.uid!==ownerUid)return;
    const sameSession=()=>useAppStore.getState().user===currentUser;
    syncClickLockRef.current = true;
    setSyncChecking(true);
    const before = readSyncDiagnostics(ownerUid)[0]?.id;
    toast.loading('Sincronizando com a nuvem...', { id: 'sync-toast' });
    try {
      await initData();
      if(!sameSession()){toast.dismiss('sync-toast');return;}
      const updated = readSyncDiagnostics(ownerUid);
      const last = updated[0];
      setEntries(updated);
      // initData returns early without running when hydration has not completed.
      // A skipped run must never be called a successful synchronization.
      if (!last || last.id === before) {
        toast.warning('Sincronização não iniciada.', { id: 'sync-toast', description: 'Confira a inicialização da sessão e tente novamente.' });
      } else if (last.status === 'error' || useAppStore.getState().syncError) {
        toast.error('Falha na sincronização', { id: 'sync-toast', description: 'Confira sua internet e o diagnóstico local.' });
      } else {
        toast.success('Sincronização concluída', { id: 'sync-toast', description: 'Os dados recebidos foram conciliados com a nuvem.' });
      }
    } catch {
      if(sameSession())toast.error('Não foi possível sincronizar', { id: 'sync-toast' });
      else toast.dismiss('sync-toast');
    } finally {
      setSyncChecking(false);
      syncClickLockRef.current = false;
    }
  };

  const prepareRollback=async()=>{
    if(!(await confirmOperationalAction({title:'Preparar retorno?',description:'Guarda neste aparelho uma cópia dos dados atuais no formato antigo. Nada é enviado nem apagado.',confirmLabel:'Guardar cópia'})))return;
    try{
      const name=useAppStore.persist.getOptions().name!;
      const result=await restoreWebCopy(window.localStorage,name);
      if(result==='restored')toast.success('Cópia guardada.',{description:'Instale a versão anterior antes de fazer novas operações.'});
      else toast.warning(result==='full'?'Não há espaço para a cópia antiga.':'Não há cópia local para guardar.',{description:'Volte de versão somente com internet.'});
    }catch{toast.error('Não foi possível guardar a cópia.');}
  };

  if (!user || !isAdmin) return null;

  return (
    <div className="pb-28">
      <PageHeader title="Diagnóstico local" eyebrow="Confiabilidade operacional" subtitle="Evidências, causas e recuperação" to="/mais" tone="sky" onBack={()=>router.replace(operationalBackTarget(window.location.pathname,window.location.search)||'/mais',{scroll:false})}/>
      <section aria-label="Panorama do diagnóstico" className="mb-3 rounded-[24px] border border-sky-500/20 bg-sky-500/[.06] p-4">
        <div className="flex items-center gap-3"><LigeiroMark domain="rotas"/><div><p className="text-[13px] font-semibold text-sky-300">Ligeiro</p><p className="text-xs text-zinc-400">Sincronização e confirmações</p></div></div>
        <h2 data-ligeiro-diagnosis className="mt-3 font-heading text-lg font-black leading-snug text-zinc-50">{syncFact.title}</h2>
        <p className="mt-1 text-xs leading-relaxed text-zinc-400">{syncFact.detail}</p>
        <p className="mt-2 text-[11px] text-zinc-500">{localHealth.latestSuccessAt?'Último sucesso: '+dateTime(localHealth.latestSuccessAt)+' · ':''}Serviços: {serviceHealth.summary.title}</p>
        <button type="button" disabled={syncFact.action==='sync'&&(isSyncing||syncChecking)} onClick={()=>{if(syncFact.action==='sync')void handleSync();else router.push(withCurrentOperationalReturnTo(syncFact.action==='confirm'?'/mais/sincronizacao':'/mais/saude',true));}} className="mt-3 flex min-h-11 w-full items-center justify-between border-t border-white/[.07] pt-2 text-left text-[13px] font-semibold text-sky-300">{syncFact.action==='confirm'?'Conferir operações':syncFact.action==='sync'?'Atualizar agora':'Ver o que foi verificado'}<ChevronRight size={16} aria-hidden="true"/></button>
      </section>
      <DiagnosticRunner />

      <section aria-label="Aparelho e armazenamento" className="mb-3 rounded-2xl border border-zinc-800 bg-zinc-900/45 p-3.5">
        <div className="flex items-start gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-500/10 text-sky-300"><Database size={19}/></span><div className="min-w-0 flex-1"><h2 className="text-sm font-black text-zinc-100">Aparelho e armazenamento</h2><p className="mt-1 text-xs text-zinc-400">{storage?'Observação em '+dateTime(new Date(storage.at).toISOString()):'Capacidade ainda não verificada nesta tela.'}</p></div></div>
        {storage&&<div className="mt-3 space-y-1 text-xs text-zinc-300"><p>Uso estimado: {storage.usage===null?'Não informado':(storage.usage/1048576).toFixed(1)+' MiB'}</p><p>Cota estimada: {storage.quota===null?'Não informada':(storage.quota/1048576).toFixed(1)+' MiB'}</p><p>Persistência: {storage.persistent===null?'Não informada':storage.persistent?'Concedida':'Não concedida pela WebView/navegador'}</p></div>}
        <p className="mt-2 text-[11px] leading-relaxed text-zinc-400">Fonte: estimativa do próprio aparelho. A estimativa não representa todo o aparelho, nem comprova backup ou recuperação. É uma observação pontual.</p>
        <button type="button" disabled={storageBusy} onClick={()=>void storageCheck()} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-sky-500/25 text-xs font-bold text-sky-200 disabled:opacity-50"><RefreshCw size={15}/>{storageBusy?'Verificando…':'Verificar armazenamento'}</button>
        <button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/mais/atualizacoes',true))} className="mt-2 flex min-h-11 w-full items-center justify-between px-2 text-left text-xs font-bold text-zinc-300">Conferir versão e instalação Android <ChevronRight size={15}/></button>
      </section>


      <section aria-label="Estado do aplicativo" className="mb-3 space-y-2 rounded-2xl border border-zinc-800 bg-zinc-900/45 p-3.5">
        <div className="flex items-start gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-500/10 text-sky-300"><Activity size={20}/></span><div className="min-w-0 flex-1"><h2 className="text-sm font-black text-zinc-100">{isSyncing||syncChecking?'Sincronização em andamento':syncError||localHealth.latestFailed?'Sincronização requer atenção':localHealth.latestSuccessAt?'Última atualização registrada':'Atualização a verificar'}</h2><p className="mt-1 text-xs text-zinc-400">{localHealth.latestSuccessAt?'Último sucesso local: '+dateTime(localHealth.latestSuccessAt):'Ainda sem registro de atualização bem-sucedida neste aparelho.'} O histórico local não confirma a saúde de todos os serviços.</p></div></div>
        <button type="button" disabled={isSyncing || syncChecking} onClick={handleSync} className="mt-3 flex h-13 w-full items-center justify-center gap-2 rounded-2xl border border-cyan-500/25 bg-cyan-500/10 px-4 py-3.5 text-sm font-black text-cyan-300 active:scale-[.98] disabled:opacity-50">
        <RefreshCw size={17} className={isSyncing || syncChecking ? 'animate-spin' : ''} />
        {isSyncing || syncChecking ? 'Sincronizando…' : syncError ? 'Tentar sincronizar novamente' : 'Sincronizar agora'}
      </button>
        <button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/mais/saude',true))} className="flex min-h-12 w-full items-center gap-2 rounded-xl border border-zinc-800 px-3 text-left text-xs font-bold text-zinc-200"><ShieldCheck size={18} className="shrink-0 text-sky-300"/><span className="flex-1">Verificar serviços e proteção dos dados<small className="mt-1 block font-normal text-zinc-400">Sessão, WhatsApp, integração e backup</small></span><ChevronRight size={15}/></button>
      </section>
      <section aria-label="Diário de confirmação operacional" className="mb-3 rounded-2xl border border-amber-500/20 bg-zinc-900/60 p-4">
        <h2 className="text-sm font-bold text-zinc-100">Confirmações de operações neste aparelho</h2>
        <dl aria-label="Caminho das alterações" className="mt-3 divide-y divide-zinc-800 rounded-xl border border-zinc-800 bg-zinc-950/60 px-3 text-xs">{([['Aguardando envio',writeHealth.pending,'text-sky-300'],['Sem confirmação do servidor',writeHealth.unverified,'text-amber-300'],['Confirmadas pelo servidor',writeHealth.confirmed,'text-emerald-300'],['Tentativas locais com erro (histórico)',writeHealth.failed,'text-rose-300']] as const).map(([label,value,tone])=><div key={label} className="flex min-h-11 items-center justify-between gap-2"><dt className="text-zinc-300">{label}</dt><dd className={'text-sm font-bold tabular-nums '+(value?tone:'text-zinc-500')}>{value}</dd></div>)}</dl>
        <button type="button" onClick={()=>router.push('/mais/sincronizacao')} className="mt-2 min-h-11 w-full rounded-xl border border-sky-500/25 text-xs font-bold text-sky-300">Ver cada ação na Sincronização</button>
        <p className="mt-2 text-[11px] text-zinc-500">Somente metadados locais: sem cliente, valor ou número de pedido. Não é fila de reenvio. Uma operação sem resposta confirmada precisa ser conferida no histórico antes de repetir. A falta de resposta não prova falha.</p>
        {writeHealth.unverified > 0 && <button type="button" className="mt-3 rounded-lg border border-amber-500/30 px-3 py-2 text-xs font-semibold text-amber-200" onClick={async () => {
          if (!user?.uid || !(await confirmOperationalAction({title:'Reconhecer avisos?',description:'Confirme que já conferiu essas operações no histórico. Este botão apenas reconhece os avisos; não envia nem altera pedidos no servidor.',confirmLabel:'Reconhecer avisos'}))) return;
          acknowledgeUnverifiedWrites(user.uid);
          setWriteReceipts(readWriteJournal(user.uid));
        }}>Já conferi os registros no servidor</button>}
      </section>

      <details className="mt-3 space-y-2 rounded-2xl border border-zinc-800 p-3"><summary className="min-h-11 cursor-pointer text-sm font-bold text-zinc-200">Informações técnicas do aparelho</summary>
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-3">
        <p className="text-xs leading-relaxed text-zinc-400">Se for preciso instalar uma versão anterior, guarde antes uma cópia que ela consiga ler sem internet.</p>
        <button type="button" onClick={()=>void prepareRollback()} className="mt-2 min-h-11 w-full rounded-xl border border-zinc-700 text-xs font-bold text-zinc-200">Preparar retorno à versão anterior</button>
      </div>
      <section className="grid grid-cols-2 gap-2">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
          <Database size={18} className="text-cyan-400" />
          <p className="mt-3 text-2xl font-black text-zinc-100">{summary.total}</p>
          <p className="text-[11px] text-zinc-500">documentos retornados nas sincronizações registradas</p>
        </div>
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
          <BellRing size={18} className="text-amber-400" />
          <p className="mt-3 text-2xl font-black text-zinc-100">{pendingNotifications ?? '—'}</p>
          <p className="text-[11px] text-zinc-500">notificações locais pendentes neste aparelho</p>
        </div>
      </section>

      <section aria-label="Resumo local da sincronização" className="mt-3 rounded-2xl border border-zinc-800 bg-zinc-900/45 p-3">
        <p className="text-xs font-bold text-zinc-200">Confiabilidade · últimas {localHealth.attempts} tentativas</p>
        <div className="mt-2 grid grid-cols-3 gap-2 text-center text-[11px]">
          <div className="rounded-xl bg-zinc-950/70 p-2"><b className="block text-emerald-400">{localHealth.successes}</b><span className="text-zinc-500">Sucessos</span></div>
          <div className="rounded-xl bg-zinc-950/70 p-2"><b className="block text-rose-400">{localHealth.errors}</b><span className="text-zinc-500">Falhas</span></div>
          <div className="rounded-xl bg-zinc-950/70 p-2"><b className="block text-cyan-400">{localHealth.averageReturnedDocuments}</b><span className="text-zinc-500">Docs/média</span></div>
        </div>
        {localHealth.recentHighVolume && <p className="mt-2 text-[11px] text-amber-300">Retornos altos recorrentes. Conferir intervalo e volume de dados; isto não mede a cobrança da nuvem.</p>}
        {localHealth.latestFailed && <p className="mt-2 text-[11px] text-rose-300">Última tentativa falhou. Dados locais podem estar desatualizados.</p>}
        {localHealth.consecutiveFailures > 1 && (
          <p role="status" className="mt-2 text-[11px] text-amber-300">
            {localHealth.consecutiveFailures} falhas consecutivas registradas. Verifique a conexão antes de tentar novamente.
          </p>
        )}
        {localHealth.latestSuccessAt && (
          <p className="mt-2 text-[11px] text-zinc-500">Último sucesso da amostra: {dateTime(localHealth.latestSuccessAt)}.</p>
        )}
        <p className="mt-2 text-[11px] text-zinc-500">Amostra da conta atual neste aparelho; sem novas consultas à nuvem. Histórico legado sem conta identificada preservado separadamente. Detalhes privados são omitidos ao copiar.</p>
      </section>

      {collectionHotspots.length > 0 && <details aria-label="Ranking local de coleções" className="mt-3 rounded-2xl border border-zinc-800 bg-zinc-900/45 p-3">
        <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-xs font-bold text-zinc-200"><Database size={15} className="text-sky-300"/>Diagnóstico técnico · volume de dados</summary>
        <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">Média dos últimos cinco sucessos locais (até cinco coleções). Zero consultas extras.</p>
        <div className="mt-3 space-y-2">{collectionHotspots.map((item) => (
          <div key={item.name} className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-zinc-800/70 bg-zinc-950/40 px-3 py-2">
            <span className="min-w-0 truncate font-mono text-[11px] font-semibold text-zinc-300" title={item.name}>{item.name}</span>
            <span className="shrink-0 text-[11px] font-black tabular-nums text-sky-300">média {item.average} · último {item.latest}</span>
          </div>
        ))}</div>
        <p className="mt-2 text-[11px] text-zinc-600">Documentos retornados não equivalem a leituras faturadas. Examine os picos antes de mudar a configuração da nuvem.</p>
      </details>}

      <details aria-label="Tempos das confirmações operacionais" className="mt-3 rounded-2xl border border-cyan-500/20 bg-zinc-900/45 p-3" data-dfl-action-latency="true">
        <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-xs font-black text-zinc-100"><Activity size={16} className="text-cyan-400"/>Tempo de confirmação · detalhes técnicos</summary>
        <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">Últimas 60 medições neste aparelho. Nenhum nome, ID, valor ou endereço. Os tempos não provam a origem exata da lentidão.</p>
        {actionLatencyGroups.length > 0 ? <div className="mt-3 space-y-2">{actionLatencyGroups.map((item) => <div key={item.kind} className="rounded-xl border border-zinc-800 bg-zinc-950/50 p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2"><b className="text-[11px] text-zinc-200">{item.label}</b><span className="text-[11px] font-black tabular-nums text-cyan-300">{item.confirmed ? <>P50 {((item.p50Ms ?? 0) / 1000).toFixed(2)}s · P90 {(item.p90Ms / 1000).toFixed(2)}s{item.p95Ms !== null && ` · P95 ${(item.p95Ms / 1000).toFixed(2)}s`}</> : 'Sem confirmação medida'}</span></div>
          <p className="mt-1 text-[11px] text-zinc-500">{item.confirmed} {item.confirmed===1?'confirmado':'confirmados'} · {item.failures} falhas/parciais · {item.slow} acima de 4s</p>
        </div>)}</div> : <p className="mt-3 text-[11px] text-zinc-500">Sem medições. Inicie uma rota ou conclua uma entrega para começar.</p>}
      </details>

      </details>
      <details className="mt-3 rounded-2xl border border-zinc-800 p-3"><summary className="min-h-11 cursor-pointer text-xs font-bold text-zinc-200">Manutenção dos relatórios</summary><ReportMaintenanceCard /></details>

      <section className="mt-3 rounded-2xl border border-zinc-800 bg-zinc-900/45 p-4">
        <div className="flex items-center gap-2"><Activity size={17} className="text-emerald-400" /><b className="text-sm text-zinc-100">Última sincronização</b></div>
        <p className="mt-2 text-xs text-zinc-400">
          {summary.last ? `${dateTime(summary.last.finishedAt)} · ${summary.last.status === 'success' ? 'concluída' : 'falhou'} · ${(summary.last.durationMs / 1000).toFixed(1)}s` : 'Ainda não registrada nesta versão.'}
        </p>
        {summary.last?.status === 'success' && <details className="mt-3 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3"><summary className="min-h-11 cursor-pointer text-xs font-bold text-zinc-300">Detalhes da última atualização</summary>
          <p className="text-[11px] font-bold text-zinc-300">Maior retorno por coleção na última sincronização</p>
          <div className="mt-2 space-y-1.5">
            {Object.entries(summary.last.collections).sort((a,b) => b[1] - a[1]).slice(0, 4).map(([name, count]) => (
              <div key={name} className="flex items-center justify-between gap-3 text-[11px]">
                <span className="truncate text-zinc-500">{name.replaceAll('_', ' ')}</span>
                <strong className="tabular-nums text-zinc-200">{count} documentos</strong>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-zinc-600">Documentos retornados não são uma medição exata de leituras faturadas. Sem consulta extra ao banco.</p>
        </details>}
        {summary.errors > 0 && <p className="mt-1 text-[11px] text-red-400">{summary.errors} {summary.errors===1?'falha':'falhas'} no histórico local.</p>}
        {summary.repeatedHighVolume && <p className="mt-2 rounded-xl bg-amber-500/10 p-2 text-[11px] leading-relaxed text-amber-400">Volume alto repetido: duas ou mais sincronizações recentes retornaram pelo menos 300 documentos. Copie o diagnóstico para investigação.</p>}
      </section>

      <div className="mt-3"><RelationalEvidence /></div>
      <details className="mt-3 rounded-2xl border border-zinc-800 p-3"><summary className="min-h-11 cursor-pointer text-sm font-bold text-zinc-200"><span className="min-w-0">Ferramentas avançadas<span className="block text-[11px] font-normal text-zinc-400">Envios ao Site, rastreio do bot e pedidos importados</span></span></summary>
      <section className="mt-3 rounded-2xl border border-zinc-800 bg-zinc-900/45 p-4">
        <div className="flex items-start justify-between gap-3">
          <div><div className="flex items-center gap-2"><Send size={17} className="text-violet-400"/><b className="text-sm text-zinc-100">Recuperação de eventos do Site</b></div><p className="mt-1 text-[11px] leading-relaxed text-zinc-500">Confirma apenas o relay Entregas → Site. Não prova envio de WhatsApp. Consulta sob demanda; sem polling.</p></div>
          <button type="button" disabled={Boolean(recoveryBusy)} onClick={() => void loadRecovery()} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-400 disabled:opacity-50" aria-label="Consultar fila"><RefreshCw size={15} className={recoveryBusy === 'loading' ? 'animate-spin' : ''}/></button>
        </div>
        {recoveryError&&<p role="status" className="mt-3 rounded-xl border border-amber-500/25 p-3 text-xs text-amber-200">A consulta mais recente não foi confirmada. Resultados anteriores, se disponíveis, são históricos.</p>}
        {recovery && <>
          <p className="mt-3 text-[11px] text-zinc-400">Fonte: consulta autenticada da fila reversa. Recebida neste aparelho em {dateTime(recovery.observedAt)}; observação pontual, não monitoramento em tempo real.</p>
          <div className="mt-3 grid grid-cols-4 gap-1.5">{(['pending','processing','failed','dead_letter'] as const).map((status)=><div key={status} className="rounded-xl border border-zinc-800 bg-zinc-950/50 p-2 text-center"><b className="block text-sm text-zinc-100">{Number.isSafeInteger(recovery.stats[status])&&recovery.stats[status]>=0?recovery.stats[status]:'—'}</b><span className="text-[11px] uppercase text-zinc-600">{status === 'dead_letter' ? 'Bloqueados' : status==='pending'?'Pendentes':status==='processing'?'Em andamento':'Com falha'}</span></div>)}</div>
          {Number.isSafeInteger(recovery.stats.reconciled)&&recovery.stats.reconciled>0&&<p className="mt-3 rounded-xl bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">{recovery.stats.reconciled} eventos históricos reconciliados por projeção comprovada. Não representam envios originais.</p>}
          {Number.isSafeInteger(recovery.stats.superseded)&&recovery.stats.superseded>0&&<p className="mt-3 rounded-xl bg-zinc-800/50 px-3 py-2 text-xs text-zinc-300">{recovery.stats.superseded} eventos logísticos históricos superados por estado terminal. Não confirmam envio original nem mensagem.</p>}
          <div className="mt-3 space-y-2">{recovery.issues.map((issue)=>{
            const orderHref=issue.eventType.startsWith('delivery.')&&deliveryIds.has(issue.entityId)?'/entregas/details?id='+encodeURIComponent(issue.entityId):null;
            const routeHref=issue.routeId&&routeIds.has(issue.routeId)?'/rotas/details?id='+encodeURIComponent(issue.routeId):null;
            const statusLabels:Record<string,string>={pending:'Pendente',processing:'Em processamento',failed:'Falha',dead_letter:'Bloqueado'};
            const eventLabels:Record<string,string>={'delivery.completed':'Conclusão do pedido','delivery.out_for_delivery':'Saída para entrega','delivery.next_stop':'Próxima parada','delivery.assigned':'Vínculo de rota'};
            return <article key={issue.eventId} className="rounded-xl border border-zinc-800 bg-black/20 p-3"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><b className="block text-xs text-zinc-100">{eventLabels[issue.eventType]||'Evento de integração'}</b><span className="mt-1 block text-[11px] text-zinc-400">Tentativas: {Number.isSafeInteger(issue.attempts)&&issue.attempts>=0?issue.attempts:'Não informado'}</span></div><span className={'shrink-0 rounded-md px-2 py-1 text-[11px] font-bold '+(issue.status==='failed'||issue.status==='dead_letter'?'bg-rose-500/10 text-rose-300':'bg-amber-500/10 text-amber-300')}>{statusLabels[issue.status]||'Estado não verificado'}</span></div>
            <p className="mt-2 text-[11px] text-zinc-400">Atualização do evento: {dateTime(issue.updatedAt||issue.occurredAt)}</p>
            {issue.lastError&&<p className="mt-2 text-xs text-amber-200">Falha registrada. Confira a entidade antes de reprocessar.</p>}
            {orderHref&&<button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo(orderHref,true))} className="mt-2 flex min-h-11 w-full items-center justify-between rounded-xl border border-zinc-800 px-3 text-left text-xs font-bold text-sky-200">Conferir pedido <ChevronRight size={15}/></button>}
            {routeHref&&<button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo(routeHref,true))} className="mt-2 flex min-h-11 w-full items-center justify-between rounded-xl border border-zinc-800 px-3 text-left text-xs font-bold text-sky-200">Conferir rota <ChevronRight size={15}/></button>}
            {!orderHref&&!routeHref&&<p className="mt-2 text-[11px] text-zinc-400">Entidade não localizada nos dados carregados. Nenhum vínculo foi inferido.</p>}
            <button type="button" disabled={Boolean(recoveryBusy)||recoveryError} onClick={()=>void retryEvent(issue.eventId)} className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-violet-500/20 bg-violet-500/[.07] text-xs font-bold text-violet-300 disabled:opacity-50"><RotateCcw size={15} className={recoveryBusy===issue.eventId?'animate-spin':''}/>{recoveryBusy===issue.eventId?'Reprocessando…':'Reprocessar este evento'}</button></article>;
          })}</div>
          {!recovery.issues.length&&<PremiumEmptyState compact title="Nenhuma pendência retornada nesta amostra de envios ao Site. WhatsApp não verificado."/>}
        </>}
      </section>

      <MessageTraceCard />
      <details className="mt-3 rounded-2xl border border-zinc-800 p-3"><summary className="min-h-11 cursor-pointer text-xs font-bold text-zinc-200">Integridade dos pedidos importados</summary><LegacyImportAuditCard /></details>

      </details>

      {pendingPreview.length > 0 && (
        <section className="mt-3 rounded-2xl border border-zinc-800 bg-zinc-900/35 p-4">
          <b className="text-xs text-zinc-200">Próximas notificações neste aparelho</b>
          <div className="mt-2 space-y-2">
            {pendingPreview.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 text-[11px]">
                <span className="min-w-0 truncate text-zinc-400">{item.title}</span>
                <span className="shrink-0 text-zinc-600">{item.at ? dateTime(item.at) : 'sem horário'}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <details className="mt-4 space-y-2 rounded-2xl border border-zinc-800 p-3"><summary className="min-h-11 cursor-pointer text-xs font-bold">Histórico técnico de sincronização · {entries.length}</summary>
        {entries.map((entry) => (
          <article key={entry.id} className="rounded-2xl border border-zinc-800 bg-zinc-900/35 p-3">
            <div className="flex items-center justify-between gap-2">
              <b className={entry.status === 'success' ? 'text-xs text-emerald-400' : 'text-xs text-red-400'}>{entry.status === 'success' ? 'Sincronização concluída' : 'Falha de sincronização'}</b>
              <span className="text-[11px] text-zinc-600">{dateTime(entry.finishedAt)}</span>
            </div>
            <p className="mt-1 text-[11px] text-zinc-500">{entry.totalDocuments} documentos · {(entry.durationMs / 1000).toFixed(1)}s</p>
            <p className="mt-2 break-words text-[11px] leading-relaxed text-zinc-600">
              {Object.entries(entry.collections).map(([name, count]) => `${name}: ${count}`).join(' · ') || entry.message || 'Sem contagem disponível.'}
            </p>
          </article>
        ))}
        {!entries.length && <PremiumEmptyState compact title="Sincronize o aplicativo para iniciar o histórico."/>}
      </details>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button type="button" onClick={copy} className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-zinc-700 text-xs font-bold text-zinc-200"><Clipboard size={15} />Copiar diagnóstico</button>
        <button type="button" onClick={()=>void clear()} className="flex min-h-11 items-center justify-center gap-2 rounded-xl text-xs font-bold text-zinc-400"><Trash2 size={15} />Limpar histórico</button>
      </div>
    </div>
  );
}
