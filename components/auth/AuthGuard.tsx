'use client';

import { useEffect, useRef, useState } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { auth } from '@/lib/firebase';
import { onIdTokenChanged, type User } from 'firebase/auth';
import {compatibleFinancialClaims,financialEpochBuild,LegacyCutoverPendingError} from '@/lib/operation/financial-epoch';
import {enrollFinancialSession} from '@/lib/operation/financial-epoch-client';
import {archiveDraftsAndCarryAttempts} from '@/lib/operation/financial-cutover-recovery';
import { LogIn, LockKeyhole, LogOut } from 'lucide-react';
import { DFL_SUPERADMIN_UID, isSuperadminUid } from '@/lib/access/roles';
import { StaffPortal } from '@/components/access/StaffPortal';
import { StaffLinkRequest } from '@/components/access/StaffLinkRequest';
import { isIsolatedStaffOrigin } from '@/lib/access/staffOrigin';
import { Capacitor } from '@capacitor/core';
import { HmlTesterGate, hmlClientBuild } from '@/components/hml/HmlTesterGate';

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const user = useAppStore((state) => state.user);
  const authLoaded = useAppStore((state) => state.authLoaded);
  const hasHydrated = useAppStore((state) => state.hasHydrated);
  const login = useAppStore((state) => state.loginWithGoogle);
  const logout = useAppStore((state) => state.logout);

  const [enrollmentUser,setEnrollmentUser]=useState<User|null>(null);
  const [hmlOperator,setHmlOperator]=useState<string|null>(null);
  const hasInitializedRef = useRef(false);
  const initializedUidRef = useRef<string | null>(null);

  // Só cuida do login/logout do Firebase. NÃO dispara initData aqui —
  // isso fica por conta do efeito abaixo, que espera a hidratação local terminar.
  useEffect(() => {
    let active=true,sequence=0;
    const unsubscribe=onIdTokenChanged(auth,currentUser=>{
      const current=++sequence;
      const apply=(allowed:boolean)=>{
        if(!active||current!==sequence||auth.currentUser!==currentUser)return;
        const operationalUser=allowed?currentUser:null;
        // Reset before publishing a different principal or an unauthorized session.
        if (!operationalUser || initializedUidRef.current !== operationalUser.uid) {
          hasInitializedRef.current = false;
          initializedUidRef.current = operationalUser?.uid || null;
        }
        setEnrollmentUser(!allowed?currentUser:null);
        useAppStore.setState({user:operationalUser,authLoaded:true});
      };
      if(financialEpochBuild&&currentUser&&currentUser.uid===DFL_SUPERADMIN_UID){
        // Never leave a previous account operational while checking a new UID.
        const previous=useAppStore.getState().user;
        if(previous&&previous.uid!==currentUser.uid){
          hasInitializedRef.current = false;
          initializedUidRef.current=null;
          useAppStore.setState({user:null,authLoaded:false});
        }
        void currentUser.getIdTokenResult().then(result=>apply(compatibleFinancialClaims(result.claims)),()=>apply(false));
      }else apply(true);
    });
    return ()=>{active=false;unsubscribe();};
  }, []);

  // Só sincroniza com a nuvem quando: usuário logado + storage local já hidratado.
  // Isso evita o initData rodar em cima de um estado local ainda vazio (rehidratação
  // do zustand-persist ainda não terminou) e sobrescrever/apagar dados criados offline
  // que ainda não tinham subido pro Firebase.
  useEffect(() => {
    if (authLoaded && user && isSuperadminUid(user.uid) && hasHydrated && !hasInitializedRef.current && (typeof window === 'undefined' || !isIsolatedStaffOrigin(window.location.origin))) {
      // Permite ao shell autorizado pintar antes de iniciar as consultas.
      // Não altera a barreira de autenticação/hidratação nem impõe espera artificial.
      let timer: ReturnType<typeof setTimeout> | undefined;
      const frame = window.requestAnimationFrame(() => {
        timer = setTimeout(() => {
          const latest = useAppStore.getState();
          if (latest.user?.uid !== user.uid || !latest.authLoaded || !latest.hasHydrated || hasInitializedRef.current) return;
          hasInitializedRef.current = true;
          latest.initData();
        }, 0);
      });
      return () => { window.cancelAnimationFrame(frame); if(timer!==undefined)clearTimeout(timer); };
    }
  }, [user, authLoaded, hasHydrated, hmlOperator]);

  if (!authLoaded || !hasHydrated) return <StartupScreen authLoaded={authLoaded} hasHydrated={hasHydrated}/>;


  if(financialEpochBuild&&enrollmentUser)return <FinancialEnrollment key={enrollmentUser.uid} uid={enrollmentUser.uid} logout={logout}/>;

  if (!user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 p-6">
        <div className="mb-7">
          <img
            src="/brand/dfl-entregas-dark.png?v=3"
            alt="DFL Entregas"
            width={128}
            height={128}
            className="h-28 w-28 object-contain"
          />
        </div>
        <h1 className="mb-2 font-heading text-3xl font-bold text-zinc-50">DFL Entregas</h1>
        <p className="mb-12 text-center text-zinc-400">
          Acesso restrito à logística da Da Família Lanches.
        </p>

        <button
          onClick={login}
          className="flex w-full max-w-sm items-center justify-center gap-3 rounded-2xl bg-zinc-100 py-4 font-bold text-zinc-900 transition-transform active:scale-95"
        >
          <LogIn size={20} />
          Entrar com o Google
        </button>
      </div>
    );
  }

  // R21: outros usuarios nao inicializam o store global ou rotinas operacionais.
  // Regras do Firebase continuam restritas ao UID do superadministrador.
  // Mesmo o owner nao pode abrir dados administrativos no dominio reservado
  // a funcionarios: reduz o risco de IndexedDB e cache cruzados.
  if (isSuperadminUid(user.uid) && typeof window !== 'undefined' && isIsolatedStaffOrigin(window.location.origin)) {
    return <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 p-6 text-center text-zinc-100"><h1 className="text-xl font-bold">Area exclusiva da equipe</h1><p className="mt-3 text-sm text-zinc-400">Para gerenciar o aplicativo, acesse o endereco administrativo.</p><button type="button" onClick={() => void logout()} className="mt-6 rounded-xl border border-zinc-700 px-6 py-3">Sair da conta</button></div>;
  }

  // Comparação literal: a concessão HML nunca pula a consulta ao servidor nem desmonta o gate.
  if (user.uid !== DFL_SUPERADMIN_UID) {
    // Trava dupla: o Portal so monta com flag EXPLICITA no build.
    // Sem rules homologadas, nenhuma conta le staff_accounts.
    if (process.env.NEXT_PUBLIC_DFL_STAFF_PORTAL_ENABLED === 'true'
        && typeof window !== 'undefined'
        && isIsolatedStaffOrigin(window.location.origin)
        && !Capacitor.isNativePlatform()) {
      return <StaffPortal uid={user.uid} />;
    }
    const denied = (
      <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 px-7 text-center text-zinc-100">
        <div className="mb-5 grid h-16 w-16 place-items-center rounded-3xl border border-amber-500/25 bg-amber-500/10 text-amber-400"><LockKeyhole size={29} /></div>
        <h1 className="font-heading text-2xl font-black">Acesso nao liberado</h1>
        <p className="mt-3 max-w-sm text-sm leading-relaxed text-zinc-400">Esta conta ainda nao tem permissao para consultar dados do DFL Entregas. Solicite liberacao ao administrador.</p>
        <p className="mt-4 text-xs text-amber-300">Os acessos de funcionarios ainda estao em preparacao.</p>
        {process.env.NEXT_PUBLIC_DFL_STAFF_LINK_REQUEST_ENABLED === 'true' &&
          typeof window !== 'undefined' && isIsolatedStaffOrigin(window.location.origin) &&
          !Capacitor.isNativePlatform() && <StaffLinkRequest />}
        <button type="button" onClick={() => void logout()} className="mt-7 flex h-12 items-center gap-2 rounded-2xl border border-zinc-700 bg-zinc-900 px-6 text-sm font-bold text-zinc-100"><LogOut size={16}/> Sair da conta</button>
      </div>
    );
    // Conta de teste HML: decisão do servidor (hmlAccess); em produção o build nem consulta (fallback imediato).
    return hmlClientBuild() ? <HmlTesterGate key={user.uid} uid={user.uid} fallback={denied} logout={logout} onGranted={setHmlOperator}>{children}</HmlTesterGate> : denied;
  }

  return <>{children}</>;
}

/** Actual readiness flags, never simulated sync or a forced loading delay. */
function StartupScreen({authLoaded,hasHydrated}:{authLoaded:boolean;hasHydrated:boolean}){
 const stage=authLoaded?'hydrate':'auth';
 const message=authLoaded?'Organizando sua operação':'Verificando acesso';
 const detail=authLoaded?'Aguardando os dados salvos neste dispositivo.':'Aguardando a confirmação da sessão.';
 return <div role="status" aria-live="polite" aria-busy={!authLoaded||!hasHydrated} className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 bg-zinc-950 px-6 text-center text-zinc-100">
  <img src="/brand/dfl-entregas-dark.png?v=3" alt="DFL Entregas" width={112} height={112} className="h-28 w-28 object-contain"/>
  <h1 className="font-heading text-2xl font-black tracking-tight">DFL Entregas</h1>
  <div data-startup-stage={stage} className="min-h-[48px]"><p className="text-sm font-black">{message}</p><p className="mt-1 text-xs text-zinc-400">{detail}</p></div>
  <div aria-hidden="true" className="h-1 w-28 overflow-hidden rounded-full bg-zinc-800"><div className="dfl-splash-progress h-full w-1/3 rounded-full bg-emerald-400"/></div>
 </div>;
}

function FinancialEnrollment({uid,logout}:{uid:string;logout:()=>Promise<void>}){
 const [code,setCode]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [pending,setPending]=useState(false),[review,setReview]=useState(false),[notice,setNotice]=useState('');
 const lock=useRef(false);
 const submit=async()=>{
  if(lock.current)return;
  lock.current=true;setBusy(true);setError('');setPending(false);setReview(false);
  try{await enrollFinancialSession(code.trim());setCode('');}
  catch(error){setPending(error instanceof LegacyCutoverPendingError);setError(error instanceof LegacyCutoverPendingError?error.message:'Autorização não confirmada. Confira o código e, se necessário, entre com o Google novamente.');}
  finally{lock.current=false;setBusy(false);}
 };
 const recover=()=>{
  if(lock.current||!review||auth.currentUser?.uid!==uid||!isSuperadminUid(uid))return;
  lock.current=true;setBusy(true);
  try{
   const result=archiveDraftsAndCarryAttempts(window.localStorage,window.sessionStorage,uid,crypto.randomUUID());
   setNotice(result.drafts+' '+(result.drafts===1?'rascunho arquivado':'rascunhos arquivados')+'. '+result.attempts+' '+(result.attempts===1?'tentativa preservada':'tentativas preservadas')+' para conferência na nova versão. Nenhum pedido foi registrado.');
   setPending(false);setReview(false);setError('');
  }catch(e){setError(e instanceof Error?e.message:'Não foi possível concluir a recuperação. Preserve os dados deste aparelho.');}
  finally{lock.current=false;setBusy(false);}
 };
 return <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-zinc-950 px-6 py-8 text-zinc-100">
  <LockKeyhole size={32} className="mb-4 text-emerald-400"/>
  <h1 className="text-xl font-black">Autorizar este aparelho</h1>
  <p className="my-4 max-w-sm text-center text-sm text-zinc-400">O novo contrato financeiro exige uma autorização exclusiva. Seus dados anteriores permanecem preservados.</p>
  <form className="w-full max-w-sm space-y-3" onSubmit={event=>{event.preventDefault();void submit();}}>
   <input aria-label="Código de autorização" type="password" autoComplete="off" value={code} maxLength={64} onChange={e=>setCode(e.target.value)} className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-3" required/>
   <button disabled={busy||review||code.trim().length!==64} className="w-full rounded-xl bg-emerald-500 p-3 font-bold text-zinc-950 disabled:opacity-40">{busy?'Verificando autorização…':'Autorizar'}</button>
   {error&&<p role="alert" className="text-sm text-rose-300">{error}</p>}
   {pending&&<div className="space-y-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
    {!review?<button type="button" disabled={busy} onClick={()=>setReview(true)} className="min-h-11 w-full rounded-xl border border-amber-500/40 text-xs font-bold text-amber-200">Revisar e arquivar rascunhos antigos</button>:<>
     <p className="text-xs leading-relaxed text-zinc-300">Os rascunhos de pedidos e compras/coletas sairão da lista ativa, com cópia local preservada. Tentativas de pedido serão transferidas com os mesmos identificadores para conferência. Nenhum pedido, compra ou mensagem será criado.</p>
     <button type="button" disabled={busy} onClick={recover} className="min-h-11 w-full rounded-xl bg-amber-400 text-xs font-black text-zinc-950">Confirmar arquivamento e preservação</button>
     <button type="button" disabled={busy} onClick={()=>setReview(false)} className="min-h-11 w-full rounded-xl border border-zinc-700 text-xs text-zinc-300">Cancelar</button>
    </>}
   </div>}
   {notice&&<p role="status" className="text-xs leading-relaxed text-emerald-200">{notice}</p>}
  </form>
  <button disabled={busy} className="mt-5 text-sm text-zinc-400" onClick={()=>void logout()}>Sair da conta</button>
 </div>;
}
