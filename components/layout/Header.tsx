'use client';

import { Capacitor } from '@capacitor/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useAppStore } from '@/store/useAppStore';
import { PwaInstallPrompt } from '@/components/pwa/PwaInstallPrompt';
import { User, LogOut, RefreshCw, Search } from 'lucide-react';
import { toast } from '@/lib/operational-toast';
import { UserAvatar } from '@/components/UserAvatar';
import { OwnerProfileEditor } from '@/components/OwnerProfileEditor';
import { useOwnerProfile } from '@/store/useOwnerProfile';
import { resolveOwnerPhoto } from '@/lib/operation/owner-profile';
import { GlobalAssistantPalette } from '@/components/assistant/GlobalAssistantPalette';
import { latestSyncDiagnostic, latestSuccessfulSyncDiagnostic, SYNC_DIAGNOSTIC_EVENT } from '@/lib/sync-diagnostics';
import { shouldRefreshOnForeground } from '@/lib/operation/foreground-sync-policy';

function relativeUpdate(value?: string) {
  if (!value) return 'Ainda não atualizado';
  const seconds = Math.max(0, Math.floor((Date.now() - Date.parse(value)) / 1000));
  if (seconds < 45) return 'Atualizado agora';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `Atualizado há ${minutes} min`;
  return `Atualizado às ${new Date(value).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Bom dia';
  if (hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

export function Header() {
  const pathname = usePathname();
  const focusedForm = pathname === '/entregas/nova' || pathname === '/entregas/editar';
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
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<string | undefined>();
  const [online, setOnline] = useState(true);
  const [, setClock] = useState(0);
  const pullStart=useRef<{x:number;y:number}|null>(null);
  const [pullDistance,setPullDistance]=useState(0);

  useEffect(() => {
    setGreeting(getGreeting());
    setLastUpdate(latestSuccessfulSyncDiagnostic()?.finishedAt);
    setOnline(typeof navigator === 'undefined' ? true : navigator.onLine);
  }, []);

  useEffect(() => {
    const update = (event: Event) => {
      const diagnostic = (event as CustomEvent<{ finishedAt?: string; status?: string }>).detail;
      if (diagnostic?.status === 'success') setLastUpdate(diagnostic.finishedAt);
    };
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
  }, []);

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
    const previousDiagnosticId = latestSyncDiagnostic()?.id;
    const ownerUid = snapshot.user.uid;
    try {
      await initData();
      if (useAppStore.getState().user?.uid === ownerUid) void loadOwnerProfile(ownerUid);
      const current = useAppStore.getState();
      // Resposta de outra sessão, execução ignorada ou tentativa sem registro
      // não pode produzir o falso feedback de sincronização concluída.
      if (current.user?.uid !== ownerUid) return;
      const latest = latestSyncDiagnostic();
      const completed = Boolean(latest && latest.id !== previousDiagnosticId);
      const failed = current.syncError || latest?.status === 'error';
      if (showFeedback && toastId !== undefined) {
        if (!completed) toast.warning('Sincronização não iniciada.', { id: toastId });
        else if (failed) toast.error('Não foi possível atualizar agora.', { id: toastId });
        else toast.success('Operação atualizada.', { id: toastId, duration: 1400 });
      }
    } catch (error) {
      console.warn('[DFL SYNC] Atualização interrompida:', error);
      if (showFeedback) toast.error('Falha na atualização. Tente novamente.', { id: 'operation-sync' });
    } finally {
      refreshInFlightRef.current = false;
    }
  }, [initData,loadOwnerProfile]);

  // Pull-to-refresh only on the operational Home, never while editing or
  // scrolling a list. Keep the native manual button as accessible fallback.
  useEffect(()=>{
    // P0 Android: native pull gesture is suspended during incident containment.
    // The explicit refresh button and foreground sync remain available.
    if(pathname!=='/'||Capacitor.isNativePlatform())return;
    document.documentElement.dataset.dflPullHome='true';
    const start=(e:TouchEvent)=>{if(window.scrollY>2||e.touches.length!==1||!(e.target instanceof HTMLElement)||e.target.closest('button,input,textarea,select,a,[role=dialog]')){pullStart.current=null;return;}const t=e.touches[0];pullStart.current={x:t.clientX,y:t.clientY};};
    const move=(e:TouchEvent)=>{const initial=pullStart.current;if(!initial||e.touches.length!==1)return;const t=e.touches[0],dy=t.clientY-initial.y;if(Math.abs(t.clientX-initial.x)>40||dy<0||window.scrollY>2){pullStart.current=null;setPullDistance(0);return;}setPullDistance(Math.min(90,dy/1.6));};
    const end=(e:TouchEvent)=>{const initial=pullStart.current,t=e.changedTouches[0];pullStart.current=null;setPullDistance(0);if(e.type==='touchend'&&initial&&t&&t.clientY-initial.y>=112&&Math.abs(t.clientX-initial.x)<40&&window.scrollY<=2)void refreshNow(true);};
    window.addEventListener('touchstart',start,{passive:true});window.addEventListener('touchmove',move,{passive:true});window.addEventListener('touchend',end,{passive:true});window.addEventListener('touchcancel',end,{passive:true});
    return()=>{window.removeEventListener('touchstart',start);window.removeEventListener('touchmove',move);window.removeEventListener('touchend',end);window.removeEventListener('touchcancel',end);pullStart.current=null;setPullDistance(0);delete document.documentElement.dataset.dflPullHome;};
  },[pathname,refreshNow]);
  useEffect(() => {
    const refreshOnForeground = () => {
      if (document.visibilityState !== 'visible') return;
      // Proteção histórica: o mesmo evento pode chegar pelo WebView e pelo PWA.
      if (Date.now() - lastForegroundSyncRef.current < 120_000) return;
      const state = useAppStore.getState();
      const latest = latestSyncDiagnostic();
      const eligible = shouldRefreshOnForeground({
        nowMs: Date.now(),
        lastAttemptMs: lastForegroundSyncRef.current,
        lastSuccessfulSyncMs: latestSuccessfulSyncDiagnostic()?.finishedAt,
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

  useEffect(() => {
    if (!isProfileOpen) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsProfileOpen(false);
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [isProfileOpen]);

  // Cadastro e edição possuem cabeçalho próprio: impedir saída acidental via busca.
  useEffect(() => {
    if (focusedForm) {
      setAssistantOpen(false);
      setIsProfileOpen(false);
      return;
    }
    const onShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setIsProfileOpen(false);
        setAssistantOpen(true);
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, [focusedForm]);

  if (focusedForm) return <div aria-hidden="true" style={{ height: 'max(var(--dfl-safe-top), var(--dfl-native-statusbar-fallback))' }} />;

  const firstName = user?.displayName?.trim().split(/\s+/)[0] || 'Usuário';

  return (
    <>
      <header className="safe-top sticky top-0 z-40 border-b border-zinc-800/80 bg-zinc-950/90 px-5 pb-4 pt-4 backdrop-blur-md">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {/* Avatar Clicável que abre o modal de perfil */}
            <button
              type="button"
              aria-label="Abrir perfil"
              onClick={() => setIsProfileOpen(true)}
              className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full bg-gradient-to-br from-emerald-500 to-emerald-700 ring-2 ring-zinc-800 active:scale-95 transition-transform"
            >
              <UserAvatar photoURL={photoURL} name={user?.displayName} fallbackClassName="text-sm" />
            </button>

            <div className="flex flex-col">
              <span className="font-heading text-lg font-bold leading-tight text-zinc-50">
                {greeting}, {firstName}
              </span>
              <div className="flex items-center gap-1.5 mt-0.5">
                
                {/* A Mágica da Bolinha Pulsante (Radar Inteligente) */}
                <span className="relative flex h-2.5 w-2.5">
                  {isSyncing ? (
                    <>
                      <span className="absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping bg-sky-500" />
                      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-sky-500" />
                    </>
                  ) : (syncError || !online) ? (
                    <>
                      <span className="absolute inline-flex h-full w-full rounded-full opacity-75 animate-pulse bg-red-500" />
                      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500" />
                    </>
                  ) : (
                    <>
                      <span className="absolute inline-flex h-full w-full rounded-full opacity-75 animate-pulse bg-emerald-500" />
                      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
                    </>
                  )}
                </span>
                
                {(syncError || !online) && !isSyncing ? (
                  <button
                    type="button"
                    onClick={() => void refreshNow(true)}
                    disabled={!online}
                    aria-label={online ? 'Falha na atualização; tentar novamente' : 'Sem conexão; dados locais preservados'}
                    className="min-h-8 rounded-lg border border-red-500/25 bg-red-500/[.06] px-2 text-left text-[10px] font-bold text-red-300 active:bg-red-500/15"
                  >
                    {online ? 'Falha na atualização · Tentar novamente' : 'Sem conexão · dados locais'}
                  </button>
                ) : (
                  <span aria-live="polite" className="text-[11px] font-medium tracking-wide text-zinc-400">
                    {isSyncing ? 'Sincronizando...' : relativeUpdate(lastUpdate)}
                  </span>
                )}

              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button type="button" aria-label="Abrir Busca 360" title="Busca 360 · Ctrl+K" onClick={() => { setIsProfileOpen(false); setAssistantOpen(true); }} className="grid h-10 w-10 place-items-center rounded-xl border border-amber-500/25 bg-amber-500/[.08] text-amber-300 transition active:scale-95 active:bg-amber-500/15">
              <Search size={18} />
            </button>
            <button
              type="button"
              onClick={() => void refreshNow(true)}
              disabled={isSyncing || !online}
              className="grid h-10 w-10 place-items-center rounded-xl border border-zinc-800 bg-zinc-900/80 text-zinc-300 transition active:scale-95 disabled:opacity-60"
              aria-label={isSyncing ? 'Atualizando operação' : 'Buscar pedidos novos'}
              title="Buscar pedidos novos"
            >
              <RefreshCw size={17} className={isSyncing ? 'animate-spin text-sky-400' : ''} />
            </button>
            <PwaInstallPrompt />
          </div>
        </div>
      </header>
      {pathname==='/'&&pullDistance>8&&<div aria-hidden="true" className="pointer-events-none fixed left-1/2 top-[calc(var(--dfl-safe-top)+85px)] z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-emerald-500/25 bg-zinc-900 px-3 py-2 text-[11px] font-bold text-emerald-300 shadow-lg" style={{opacity:Math.min(1,pullDistance/45),transform:'translate(-50%,'+Math.round(pullDistance/3)+'px)'}}><RefreshCw size={15} style={{transform:'rotate('+Math.round(pullDistance*3)+'deg)'}}/>{pullDistance>=70?'Solte para atualizar':'Puxe para atualizar'}</div>}

      {assistantOpen && <GlobalAssistantPalette onClose={() => setAssistantOpen(false)} />}

      {/* Modal de Edição / Visualização de Perfil */}
      {isProfileOpen && (
        <div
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
                <UserAvatar photoURL={photoURL} name={user?.displayName} fallbackClassName="text-xl" />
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
