'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  Activity, BellRing, ChevronDown, ChevronRight, LogOut, MessageSquareText,
  RefreshCw, ShieldCheck, SlidersHorizontal, Sparkles, UserRound,
  UsersRound, WalletCards, Heart, Palette, type LucideIcon,
} from 'lucide-react';
import { toast } from '@/lib/operational-toast';
import { useAppStore } from '@/store/useAppStore';
import { UserAvatar } from '@/components/UserAvatar';
import { OwnerProfileEditor } from '@/components/OwnerProfileEditor';
import { useOwnerProfile } from '@/store/useOwnerProfile';
import { resolveOwnerPhoto, ownerPhotoCandidates } from '@/lib/operation/owner-profile';
import { isSuperadminUid } from '@/lib/access/roles';
import {useLiveHealth} from '@/lib/operation/client/live-health-client';
import {withCurrentOperationalReturnTo} from '@/lib/native/navigation';
import {financialEpochBuild} from '@/lib/operation/financial-epoch';
import {issueFinancialEnrollment} from '@/lib/operation/financial-epoch-client';

type Tone = 'emerald' | 'amber' | 'sky' | 'violet' | 'neutral';
const tones: Record<Tone, { icon: string; frame: string; arrow: string }> = {
  emerald: { icon: 'bg-emerald-400/10 text-emerald-300', frame: 'border-emerald-500/20', arrow: 'text-emerald-300' },
  amber: { icon: 'bg-amber-400/10 text-amber-300', frame: 'border-amber-500/20', arrow: 'text-amber-300' },
  sky: { icon: 'bg-sky-400/10 text-sky-300', frame: 'border-sky-500/20', arrow: 'text-sky-300' },
  violet: { icon: 'bg-violet-400/10 text-violet-300', frame: 'border-violet-500/20', arrow: 'text-violet-300' },
  neutral: { icon: 'bg-zinc-800 text-zinc-300', frame: 'border-zinc-800', arrow: 'text-zinc-500' },
};

function SectionHeading({ eyebrow, title, count }: { eyebrow: string; title: string; count?: string }) {
  return <div className="flex items-end justify-between gap-3 px-1">
    <div>
      <p className="text-[9px] font-black uppercase tracking-[0.2em] text-zinc-500">{eyebrow}</p>
      <h2 className="mt-1 font-heading text-[15px] font-black text-zinc-100">{title}</h2>
    </div>
    {count && <span className="text-[10px] font-bold text-zinc-600">{count}</span>}
  </div>;
}

function Destination({ icon: Icon, title, description, tone = 'neutral', onClick, first = false }: {
  icon: LucideIcon; title: string; description: string; tone?: Tone; onClick: () => void; first?: boolean;
}) {
  const style = tones[tone];
  return <button type="button" onClick={onClick}
    className={`group flex min-h-[58px] w-full items-center gap-3 px-3.5 py-3 text-left transition-colors active:bg-white/[.04] focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400 ${first ? '' : 'border-t border-zinc-800/75'}`}>
    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-[13px] ${style.icon}`}><Icon size={19} strokeWidth={2}/></span>
    <span className="min-w-0 flex-1">
      <strong className="block text-[13px] font-black text-zinc-100">{title}</strong>
      <span className="mt-0.5 block text-[11px] leading-[1.45] text-zinc-400">{description}</span>
    </span>
    <ChevronRight size={16} className={`shrink-0 transition-transform group-active:translate-x-0.5 ${style.arrow}`} />
  </button>;
}

function FinancialDeviceAuthorization(){
 const [issued,setIssued]=useState<{code:string;expiresAt:number}|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const pending=useRef(false);
 const generation=useRef(0);
 useEffect(()=>()=>{generation.current++;},[]);
 useEffect(()=>{
  if(!issued)return;
  const timer=setTimeout(()=>setIssued(null),Math.max(0,issued.expiresAt-Date.now()));
  return ()=>clearTimeout(timer);
 },[issued]);
 const hide=()=>{generation.current++;setIssued(null);setError('');};
 const issue=async()=>{
  if(pending.current)return;
  pending.current=true;setBusy(true);setIssued(null);setError('');
  const current=++generation.current;
  try{const code=await issueFinancialEnrollment();if(current===generation.current)setIssued(code);}
  catch(e){if(current===generation.current)setError(e instanceof Error?e.message:'Não foi possível autorizar outro aparelho.');}
  finally{pending.current=false;setBusy(false);}
 };
 const copy=async()=>{
  if(!issued||issued.expiresAt<=Date.now()){hide();return;}
  try{await navigator.clipboard.writeText(issued.code);toast.success('Código copiado. Use apenas no aparelho que deseja autorizar.');}
  catch{setError('Selecione o código e copie manualmente.');}
 };
 return <details className="mx-3 my-2 rounded-xl border border-zinc-800 bg-zinc-950/40" onToggle={event=>{if(!event.currentTarget.open)hide();}}>
  <summary className="min-h-11 cursor-pointer px-3 py-3 text-xs font-black text-zinc-200">Autorizar outro aparelho</summary>
  <div className="space-y-2 border-t border-zinc-800 p-3">
   <p className="text-xs leading-relaxed text-zinc-400">Use esta sessão para autorizar um novo aparelho. O código vale por cinco minutos, é de uso único e não é necessário ao abrir o aplicativo normalmente.</p>
   {issued?<><div className="select-all break-all rounded-lg bg-zinc-900 p-3 font-mono text-xs text-zinc-100" aria-label="Código temporário">{issued.code}</div><p className="text-[11px] text-zinc-400">Válido até {new Date(issued.expiresAt).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}. Não compartilhe com outras pessoas.</p><div className="grid grid-cols-2 gap-2"><button type="button" className="min-h-11 rounded-xl bg-emerald-500 text-xs font-black text-zinc-950" onClick={()=>void copy()}>Copiar código</button><button type="button" className="min-h-11 rounded-xl border border-zinc-700 text-xs text-zinc-300" onClick={hide}>Ocultar</button></div></>:<button type="button" disabled={busy} className="min-h-11 w-full rounded-xl border border-emerald-500/30 text-xs font-black text-emerald-300 disabled:opacity-50" onClick={()=>void issue()}>{busy?'Preparando…':'Gerar código de autorização'}</button>}
   {error&&<p role="alert" className="text-xs text-amber-200">{error}</p>}
  </div>
 </details>;
}
export default function MaisPage() {
  const router = useRouter();
  const user = useAppStore(state => state.user);
  const profile=useOwnerProfile(s=>s.profile);
  const logout = useAppStore(state => state.logout);
  const isDiagnosticsAdmin = isSuperadminUid(user?.uid);
  const health=useLiveHealth();
  const [leaving, setLeaving] = useState(false);

  const syncing=useAppStore(s=>s.isSyncing);const syncError=useAppStore(s=>s.syncError);
  const handleLogout = async () => {
    if (leaving) return;
    setLeaving(true);
    try { await logout(); toast.success('Sessão encerrada.'); }
    catch { toast.error('Não foi possível sair da conta.'); }
    finally { setLeaving(false); }
  };

  return <main className="dfl-page mx-auto max-w-3xl gap-4 animate-in fade-in duration-300">
    <section aria-label="Minha conta" className="space-y-2">
      <SectionHeading eyebrow="Conta" title="Minha conta"/>
      <details className="group overflow-hidden rounded-[18px] border border-zinc-800 bg-zinc-900/30">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-3.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400">
          <span className="grid h-9 w-9 shrink-0 overflow-hidden rounded-xl bg-zinc-800 text-zinc-300"><UserAvatar photoURL={resolveOwnerPhoto(user,profile)} fallbackPhotoURLs={ownerPhotoCandidates(user,profile)} name={user?.displayName} className="h-9 w-9" fallbackClassName="text-xs"/></span>
          <span className="min-w-0 flex-1"><strong className="block truncate text-xs font-bold text-zinc-100">Conta conectada</strong><small className="block truncate text-[10px] text-zinc-500">{user?.displayName?.trim() || 'Usuário DFL'}</small></span>
          <ChevronDown size={16} className="text-zinc-500 transition-transform group-open:rotate-180"/>
        </summary>
        <div className="break-all border-t border-zinc-800 px-4 py-3 text-[11px] leading-relaxed text-zinc-400">{user?.email || 'Conta operacional'}<p className="mt-1 text-zinc-500">Acesso protegido pelas permissões da operação.</p></div>
        <div className="px-3 pb-3"><OwnerProfileEditor/></div>
      </details>

    </section>
    <section aria-label="Experiência do aplicativo" className="space-y-2">
      <SectionHeading eyebrow="Aplicativo" title="Experiência do aplicativo"/>
      <div className="overflow-hidden rounded-[18px] border border-zinc-800 bg-zinc-900/35">
        <div className="flex min-h-14 items-center gap-3 px-3.5 text-sm font-bold"><Palette size={19} className="shrink-0 text-violet-300"/><span className="flex-1">Aparência</span><span className="rounded-lg bg-violet-500/10 px-2 py-1 text-xs text-violet-200">Escuro</span></div>
        <Destination tone="sky" icon={BellRing} title="Notificações e ações" description="Central, preferências e permissões" onClick={()=>router.push('/mais/notificacoes')}/>
        {isDiagnosticsAdmin&&<Destination tone="emerald" icon={MessageSquareText} title="Comunicação com clientes" description="Canais, histórico e acompanhamento" onClick={()=>router.push('/mais/comunicacao')}/>}
      </div>
    </section>
    {isDiagnosticsAdmin && <section aria-label="Inteligência e integridade" className="space-y-2">
      <SectionHeading eyebrow="Operação" title="Inteligência e integridade"/>
      <div className="overflow-hidden rounded-[18px] border border-zinc-800 bg-zinc-900/35">
        <Destination first tone="sky" icon={ShieldCheck} title="Diagnóstico local" description={syncError?'Atenção: confira a sincronização':'Evidências, confirmações e armazenamento'} onClick={()=>router.push(withCurrentOperationalReturnTo('/mais/diagnostico',true))}/>
        <Destination tone={health.summary.tone==='amber'?'amber':health.summary.tone==='green'?'emerald':'neutral'} icon={Activity} title="Saúde dos serviços" description={health.summary.title} onClick={()=>router.push(withCurrentOperationalReturnTo('/mais/saude',true))}/>
        <Destination tone="sky" icon={RefreshCw} title="Sincronização" description={syncing?'Atualização em andamento':syncError?'Confira a falha e tente novamente':'Diagnóstico e atualização da nuvem'} onClick={()=>router.push('/mais/diagnostico')}/>
        <Destination tone="violet" icon={Sparkles} title="Inteligência de clientes" description="DFL Intelligence · relacionamento, dados e operação" onClick={()=>router.push(withCurrentOperationalReturnTo('/mais/inteligencia',true))}/>
      </div>
    </section>}
    {isDiagnosticsAdmin&&<section aria-label="Dados e recuperação" className="space-y-2"><SectionHeading eyebrow="Dados" title="Dados e recuperação"/><div className="overflow-hidden rounded-[18px] border border-zinc-800 bg-zinc-900/35"><Destination first tone="sky" icon={RefreshCw} title="Recuperação de eventos e dados" description="Consultar eventos do Site, confirmação e diagnóstico" onClick={()=>router.push(withCurrentOperationalReturnTo('/mais/diagnostico',true))}/><Destination tone="violet" icon={ShieldCheck} title="Auditoria e integridade" description="Evidências e verificações operacionais" onClick={()=>router.push(withCurrentOperationalReturnTo('/mais/acompanhamento/auditoria',true))}/></div></section>}
    <section aria-label="Aplicativo e segurança" className="space-y-2">
      <SectionHeading eyebrow="Proteção" title="Aplicativo e segurança"/>
      <div className="overflow-hidden rounded-[18px] border border-zinc-800 bg-zinc-900/35">
        {isDiagnosticsAdmin&&<Destination first tone="violet" icon={UsersRound} title="Segurança e privacidade" description="Acessos, permissões e proteção da equipe" onClick={()=>router.push('/mais/acessos')}/>}
        {isDiagnosticsAdmin&&financialEpochBuild&&user&&<FinancialDeviceAuthorization key={user.uid}/>}
        <Destination first={!isDiagnosticsAdmin} tone="emerald" icon={RefreshCw} title="Versão e atualizações" description="APK, instalação e segurança" onClick={()=>router.push('/mais/atualizacoes')}/>
        <Destination tone="neutral" icon={SlidersHorizontal} title="Preferências da operação" description="Rotas, Site e configurações existentes" onClick={()=>router.push('/mais/preferencias')}/>
      </div>
      <button type="button" disabled={leaving} onClick={() => void handleLogout()}
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-[15px] border border-rose-500/15 text-xs font-bold text-rose-300 transition active:bg-rose-500/5 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose-400"><LogOut size={16}/>{leaving ? 'Encerrando sessão…' : 'Sair da conta'}</button>

    </section>
    <details className="rounded-2xl border border-zinc-800 bg-zinc-900/35 p-3"><summary className="min-h-11 cursor-pointer text-xs font-bold text-zinc-200">Sobre e suporte</summary><p className="mb-2 text-xs text-zinc-400">DFL Entregas · Gestão operacional do ecossistema Da Família Lanches.</p><Destination tone="emerald" icon={RefreshCw} title="Versão do aplicativo" description="Consultar atualização e informações da instalação" onClick={()=>router.push(withCurrentOperationalReturnTo('/mais/atualizacoes',true))}/>{isDiagnosticsAdmin&&<Destination tone="sky" icon={ShieldCheck} title="Diagnóstico para suporte" description="Consultar e copiar informações técnicas do aparelho" onClick={()=>router.push(withCurrentOperationalReturnTo('/mais/diagnostico',true))}/>}</details>
    <p className="flex items-center justify-center gap-1.5 text-[10px] text-zinc-500">Desenvolvido com <Heart size={12} className="text-rose-400"/> por Álefe Jôhsefe</p>
    <p className="px-3 text-center text-[10px] leading-relaxed text-zinc-600"><WalletCards size={12} className="mr-1 inline-block align-[-2px]"/>Pedidos, pessoas, compras, estoque e despesas estão reunidos na Loja.</p>
  </main>;
}
