'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname,useRouter } from 'next/navigation';
import { FilterSheet } from '@/components/ui/FilterSheet';
import { withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import dynamic from 'next/dynamic';
import { isSuperadminUid } from '@/lib/access/roles';
const OperationalAlertBell=dynamic(()=>import('@/components/operation/OperationalNotifications').then(m=>m.OperationalAlertBell),{ssr:false});
import { useAppStore } from '@/store/useAppStore';
import { PwaInstallPrompt } from '@/components/pwa/PwaInstallPrompt';
import { User, LogOut, RefreshCw, Search } from 'lucide-react';
import { toast } from '@/lib/operational-toast';
import { UserAvatar } from '@/components/UserAvatar';
import { OwnerProfileEditor } from '@/components/OwnerProfileEditor';
import { useOwnerProfile } from '@/store/useOwnerProfile';
import { resolveOwnerPhoto, ownerPhotoCandidates } from '@/lib/operation/owner-profile';
const GlobalAssistantPalette=dynamic(()=>import('@/components/assistant/GlobalAssistantPalette').then(m=>m.GlobalAssistantPalette),{ssr:false});
import { latestSyncDiagnostic, latestSuccessfulSyncDiagnostic, SYNC_DIAGNOSTIC_EVENT } from '@/lib/sync-diagnostics';
import { shouldRefreshOnForeground } from '@/lib/operation/foreground-sync-policy';
import { lastOperationalSyncAttempt } from '@/lib/operation/operational-sync-attempt';
import {syncPresentation} from '@/lib/operation/sync-presentation';
import {useOperationalDialog} from '@/hooks/useOperationalDialog';
import {GLOBAL_SEARCH_REQUEST,isGlobalSearchSurface} from '@/lib/operation/search-surface';
import type {AssistantViewState} from '@/components/assistant/GlobalAssistantPalette';

function getGreeting(): string {
  const hour = Number(new Intl.DateTimeFormat('en-GB',{hour:'2-digit',hourCycle:'h23',timeZone:'America/Sao_Paulo'}).format(new Date()));
  if (hour < 12) return 'Bom dia';
  if (hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

export function Header() {
  const pathname = usePathname();
  const router=useRouter();
  const [syncDetailsOpen,setSyncDetailsOpen]=useState(false);
  const rootPath=pathname.replace(/\/$/,'')||'/';
  const focusedForm = !['/','/loja','/relatorios','/mais'].includes(rootPath);
  const rootTitle:Record<string,string>={'/':'Início','/loja':'Minha Loja','/relatorios':'Relatórios','/mais':'Mais'};
  const isSyncing = useAppStore((state) => state.isSyncing);
  const syncError = useAppStore((state) => state.syncError);
  const user = useAppStore((state) => state.user);
  const ownerProfile=useOwnerProfile(s=>s.profile);
  const loadOwnerProfile=useOwnerProfile(s=>s.load);
  const photoURL=resolveOwnerPhoto(user,ownerProfile);
  useEffect(()=>{void loadOwnerProfile(user?.uid);},[user?.uid,loadOwnerProfile]);
  const logout = useAppStore((state) => state.logout);
  const initData = useAppStore((state) => state.initData);
  const lastForegroundSyncRef = useRef(Date.now());
  const refreshInFlightRef = useRef(false);

  const [greeting, setGreeting] = useState('Boa noite');
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const profileDialog=useRef<HTMLDivElement>(null);
  const profileClose=useRef<HTMLButtonElement>(null);
  useOperationalDialog(profileDialog,()=>setIsProfileOpen(false),{enabled:isProfileOpen&&!focusedForm,priority:50,initialFocus:profileClose});
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantInitial,setAssistantInitial]=useState<AssistantViewState>();
  const searchReturn=useRef<{uid:string;origin:string;destination:string;departed:boolean;state:AssistantViewState}|null>(null);
  const privacy=useAppStore(s=>s.isPrivacyMode);
  const searchAllowed=isSuperadminUid(user?.uid)&&isGlobalSearchSurface(pathname);
  const closeAssistant=()=>{setAssistantOpen(false);setAssistantInitial(undefined);};
  const rememberSearch=(state:AssistantViewState,href:string)=>{
    const destination=new URL(href,window.location.origin).pathname;
    if(user?.uid&&!privacy&&destination!==pathname)searchReturn.current={uid:user.uid,origin:pathname,destination,departed:false,state};
  };
  useEffect(()=>{
    setAssistantOpen(false);setAssistantInitial(undefined);
    const pending=searchReturn.current;
    if(!pending)return;
    if(privacy||pending.uid!==user?.uid){searchReturn.current=null;return;}
    if(pathname===pending.destination){pending.departed=true;return;}
    if(pending.departed&&pathname===pending.origin&&searchAllowed){setAssistantInitial(pending.state);setAssistantOpen(true);searchReturn.current=null;return;}
    if(pathname!==pending.origin)searchReturn.current=null;
  },[pathname,user?.uid,privacy,searchAllowed]);
  const [alertsOpen,setAlertsOpen]=useState(false);
  useEffect(()=>{setAlertsOpen(false);setIsProfileOpen(false);setSyncDetailsOpen(false);},[pathname,user?.uid]);
  useEffect(()=>{if(!isSuperadminUid(user?.uid)||focusedForm)return;const open=()=>{setIsProfileOpen(false);setAssistantOpen(false);setAlertsOpen(true);};window.addEventListener('dfl:open-operational-alerts',open);return()=>window.removeEventListener('dfl:open-operational-alerts',open);},[user?.uid,focusedForm]);
  const syncOwner=user?.uid??null;
  const [lastUpdate, setLastUpdate] = useState<{owner:string|null;finishedAt?:string}>({owner:null});
  const [online, setOnline] = useState(true);
  const [, setClock] = useState(0);
  const syncView=syncPresentation({online,syncing:isSyncing,failed:syncError,lastSuccess:lastUpdate.owner===syncOwner?lastUpdate.finishedAt:undefined,now:Date.now()});

  useEffect(() => {
    setGreeting(getGreeting());
    setOnline(typeof navigator === 'undefined' ? true : navigator.onLine);
  }, []);

  useEffect(() => {
    const update = () => {
      if((useAppStore.getState().user?.uid??null)!==syncOwner)return;
      setLastUpdate({owner:syncOwner,finishedAt:latestSuccessfulSyncDiagnostic(syncOwner)?.finishedAt});
    };
    update();
    let timer = 0;
    const tick = () => {
      timer = window.setTimeout(() => {
        setClock((value) => value + 1);
        setGreeting(getGreeting());
        tick();
      }, 60_000);
    };
    tick();
    window.addEventListener(SYNC_DIAGNOSTIC_EVENT, update);
    return () => { window.clearTimeout(timer); window.removeEventListener(SYNC_DIAGNOSTIC_EVENT, update); };
  }, [syncOwner]);

  const refreshNow = useCallback(async (showFeedback = true) => {
    // Não iniciar leituras antes da autenticação e hidratação local.
    const snapshot = useAppStore.getState();
    if (!snapshot.user || !snapshot.authLoaded || !snapshot.hasHydrated) {
      if (showFeedback) toast.info('Aguarde o carregamento da sessão.');
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      if (showFeedback) toast.info('Sem conexão. Os dados locais continuam disponíveis.');
      return;
    }
    if (refreshInFlightRef.current || snapshot.isSyncing) {
      if (showFeedback) toast.info('A atualização já está em andamento.', { id: 'operation-sync' });
      return;
    }

    refreshInFlightRef.current = true;
    lastForegroundSyncRef.current = Date.now();
    const toastId = showFeedback ? toast.loading('Buscando pedidos novos...', { id: 'operation-sync' }) : undefined;
    const ownerUid = snapshot.user.uid;
    const previousDiagnosticId = latestSyncDiagnostic(ownerUid)?.id;
    const sameSession=()=>useAppStore.getState().user===snapshot.user;
    try {
      await initData();
      if (sameSession()) void loadOwnerProfile(ownerUid);
      const current = useAppStore.getState();
      // Resposta de outra sessão, execução ignorada ou tentativa sem registro
      // não pode produzir o falso feedback de sincronização concluída.
      if (!sameSession()||current.user?.uid!==ownerUid){if(toastId!==undefined)toast.dismiss(toastId);return;}
      const latest = latestSyncDiagnostic(ownerUid);
      const completed = Boolean(latest && latest.id !== previousDiagnosticId);
      const failed = current.syncError || latest?.status === 'error';
      if (showFeedback && toastId !== undefined) {
        if (!completed) toast.warning('Sincronização não iniciada.', { id: toastId });
        else if (failed) toast.error('Não foi possível atualizar agora.', { id: toastId });
        else toast.success('Operação atualizada.', { id: toastId, duration: 1400 });
      }
    } catch (error) {
      console.warn('[DFL SYNC] Atualização interrompida:', error);
      if(showFeedback&&sameSession())toast.error('Falha na atualização. Tente novamente.', { id: 'operation-sync' });
      else if(toastId!==undefined)toast.dismiss(toastId);
    } finally {
      refreshInFlightRef.current = false;
    }
  }, [initData,loadOwnerProfile]);

  useEffect(() => {
    const refreshOnForeground = () => {
      if (document.visibilityState !== 'visible') return;
      // Proteção histórica: o mesmo evento pode chegar pelo WebView e pelo PWA.
      if (Date.now() - lastForegroundSyncRef.current < 120_000) return;
      const state = useAppStore.getState();
      const ownerUid=state.user?.uid??null;
      const latest = latestSyncDiagnostic(ownerUid);
      const eligible = shouldRefreshOnForeground({
        nowMs: Date.now(),
        lastAttemptMs: Math.max(lastForegroundSyncRef.current, lastOperationalSyncAttempt(ownerUid)),
        lastSuccessfulSyncMs: latestSuccessfulSyncDiagnostic(ownerUid)?.finishedAt,
        online: navigator.onLine,
        visible: document.visibilityState === 'visible',
        recovering: state.syncError || latest?.status === 'error',
      });
      if (!eligible || state.isSyncing || !state.user || !state.authLoaded || !state.hasHydrated) return;
      // Reservar o horário antes de iniciar o fetch: dois eventos não podem duplicá-lo.
      lastForegroundSyncRef.current = Date.now();
      void refreshNow(false);
    };
    const onNetworkOnline = () => {
      setOnline(true);
      refreshOnForeground();
    };
    const onNetworkOffline = () => setOnline(false);
    document.addEventListener('visibilitychange', refreshOnForeground);
    window.addEventListener('dfl:app-foreground', refreshOnForeground);
    window.addEventListener('online', onNetworkOnline);
    window.addEventListener('offline', onNetworkOffline);
    return () => {
      document.removeEventListener('visibilitychange', refreshOnForeground);
      window.removeEventListener('dfl:app-foreground', refreshOnForeground);
      window.removeEventListener('online', onNetworkOnline);
      window.removeEventListener('offline', onNetworkOffline);
    };
  }, [refreshNow]);

  // Allowlisted lists only; never stack the search above another modal/editor.
  useEffect(() => {
    if (focusedForm) setIsProfileOpen(false);
    if (!searchAllowed) return;
    const open = () => {
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      setIsProfileOpen(false); setAlertsOpen(false); setAssistantInitial(undefined); searchReturn.current=null; setAssistantOpen(true);
    };
    const onShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); open(); }
    };
    window.addEventListener('keydown', onShortcut);
    window.addEventListener(GLOBAL_SEARCH_REQUEST,open);
    return () => {window.removeEventListener('keydown', onShortcut);window.removeEventListener(GLOBAL_SEARCH_REQUEST,open);};
  }, [focusedForm,searchAllowed]);
  const palette=assistantOpen&&searchAllowed&&<GlobalAssistantPalette initialState={assistantInitial} onNavigateState={rememberSearch} onClose={closeAssistant}/>;
  if (focusedForm) return <><div aria-hidden="true" className="dfl-focused-inset" />{palette}</>;

  const firstName = user?.displayName?.trim().split(/\s+/)[0] || 'Usuário';

  return (
    <>
      <header className="safe-top dfl-root-header sticky top-0 z-40 border-b border-zinc-800/80 bg-zinc-950/90 px-3 sm:px-5 pb-2 backdrop-blur-md">
        <div className="flex items-center justify-between">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {/* Avatar Clicável que abre o modal de perfil */}
            {rootPath==='/'&&<button
              type="button"
              aria-label="Abrir perfil"
              data-home-avatar
              onClick={() => {setAssistantOpen(false);setAlertsOpen(false);setIsProfileOpen(true);}}
              className="relative h-[44px] w-[44px] shrink-0 overflow-hidden rounded-full bg-gradient-to-br from-emerald-500 to-emerald-700 ring-2 ring-zinc-800 active:scale-95 transition-transform"
            >
              <UserAvatar photoURL={photoURL} fallbackPhotoURLs={ownerPhotoCandidates(user,ownerProfile)} name={user?.displayName} fallbackClassName="text-sm" />
            </button>}

            <div className="flex min-w-0 flex-col">
              <h1 className="line-clamp-2 break-words font-heading text-base font-bold leading-tight text-zinc-50 min-[360px]:text-lg">{rootPath==='/'?<><span data-home-greeting>{`${greeting}, ${firstName}`}</span><span data-home-overview className="hidden">Visão geral</span></>:rootTitle[rootPath]}</h1>
              <div className="flex items-center gap-1.5 mt-0.5">

                <span aria-hidden="true" data-dfl-sync-state={syncView.state} className={'relative flex h-2.5 w-2.5 shrink-0 rounded-full '+(syncView.state==='busy'?'bg-sky-500':syncView.state==='failed'||syncView.state==='offline'?'bg-amber-500':syncView.state==='recent'?'bg-emerald-500':'bg-zinc-500')}>
                  {syncView.state==='busy'&&<span className="absolute inline-flex h-full w-full rounded-full bg-sky-500 opacity-75 motion-safe:animate-ping"/>}
                </span>
                {syncView.state==='offline'||syncView.state==='failed'?(
                  <button type="button" onClick={()=>void refreshNow(true)} disabled={!online}
                    aria-label={online?'Falha na atualização; tentar novamente':'Sem conexão; dados locais preservados'}
                    className="min-h-8 rounded-lg border border-amber-500/25 bg-amber-500/[.06] px-2 text-left text-[11px] font-bold text-amber-300">
                    {online?'Falha na atualização · Tentar novamente':'Sem conexão · dados locais'}
                  </button>
                ):<button type="button" onClick={()=>{setIsProfileOpen(false);setAssistantOpen(false);setAlertsOpen(false);setSyncDetailsOpen(true);}} aria-label="Detalhes da sincronização" className="relative after:absolute after:-inset-2.5 after:content-[''] min-w-0 text-left text-[11px] font-medium tracking-wide text-zinc-400"><span aria-live="polite">{syncView.label}</span></button>}

              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {isSuperadminUid(user?.uid)&&<OperationalAlertBell open={alertsOpen} onOpen={()=>{setIsProfileOpen(false);setAssistantOpen(false);setAlertsOpen(true);}} onClose={()=>setAlertsOpen(false)}/>}
            {searchAllowed&&<button type="button" aria-label="Abrir busca do Ligeiro" title="Busca do Ligeiro · Ctrl+K" onClick={() => { setIsProfileOpen(false); setAlertsOpen(false); setAssistantInitial(undefined); searchReturn.current=null; setAssistantOpen(true); }} className="grid h-[40px] w-[40px] place-items-center rounded-xl border border-amber-500/25 bg-amber-500/[.08] text-amber-300 transition active:scale-95 active:bg-amber-500/15">
              <Search size={18} />
            </button>}
            <button
              type="button"
              onClick={() => void refreshNow(true)}
              disabled={isSyncing || !online}
              className="grid h-[40px] w-[40px] place-items-center rounded-xl border border-zinc-800 bg-zinc-900/80 text-zinc-300 transition active:scale-95 disabled:opacity-60"
              aria-label={isSyncing ? 'Atualizando operação' : 'Buscar pedidos novos'}
              title="Buscar pedidos novos"
            >
              <RefreshCw size={17} className={isSyncing ? 'animate-spin text-sky-400' : ''} />
            </button>
            <PwaInstallPrompt />
          </div>
        </div>
      </header>

      {palette}
      {syncDetailsOpen&&<FilterSheet title="Sincronização" closeLabel="Fechar sincronização" onClose={()=>setSyncDetailsOpen(false)}><div className="rounded-xl border border-zinc-800 p-3"><p className="text-sm font-bold text-zinc-100">{syncView.label}</p><p className="mt-1 break-words text-xs text-zinc-400">{lastUpdate.owner===syncOwner&&lastUpdate.finishedAt?'Última atualização concluída: '+new Date(lastUpdate.finishedAt).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}):'Nenhuma atualização concluída registrada nesta sessão.'}</p></div><button type="button" disabled={isSyncing||!online} onClick={()=>void refreshNow(true)} className="min-h-11 w-full rounded-xl bg-emerald-500 text-xs font-black text-zinc-950 disabled:opacity-40">Sincronizar agora</button>{isSuperadminUid(user?.uid)&&<button type="button" onClick={()=>{setSyncDetailsOpen(false);router.push(withCurrentOperationalReturnTo('/mais/saude',true));}} className="min-h-11 w-full rounded-xl border border-zinc-700 text-xs font-bold text-sky-300">Consultar saúde dos serviços</button>}</FilterSheet>}

      {/* Modal de Edição / Visualização de Perfil */}
      {isProfileOpen && (
        <div
          ref={profileDialog}
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto overscroll-contain bg-black/80 px-4 py-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Perfil da conta"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsProfileOpen(false);
          }}
        >
          <div className="my-auto max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto overscroll-contain rounded-[28px] border border-zinc-800 bg-zinc-900 p-5 shadow-2xl sm:p-6">
            <div className="flex flex-col items-center text-center">
              <div className="relative h-20 w-20 overflow-hidden rounded-full ring-4 ring-emerald-500/20">
                <UserAvatar photoURL={photoURL} fallbackPhotoURLs={ownerPhotoCandidates(user,ownerProfile)} name={user?.displayName} fallbackClassName="text-xl" />
              </div>
              <h2 className="mt-4 font-heading text-lg font-bold text-zinc-50">{user?.displayName || 'Usuário DFL'}</h2>
              <p className="text-xs text-zinc-400">{user?.email || 'Conectado via Google'}</p>
            </div>

            <OwnerProfileEditor/>
            <div className="mt-6 flex flex-col gap-3">
              <button
                type="button"
                onClick={() => {
                  logout();
                  setIsProfileOpen(false);
                }}
                className="flex items-center justify-center gap-2 rounded-2xl bg-red-500/10 py-3.5 font-semibold text-red-400 border border-red-500/20 active:scale-95"
              >
                <LogOut size={18} />
                Sair da Conta
              </button>
              <button
                ref={profileClose}
                type="button"
                onClick={() => setIsProfileOpen(false)}
                className="rounded-2xl bg-zinc-800 py-3.5 font-semibold text-zinc-200 active:scale-95"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
