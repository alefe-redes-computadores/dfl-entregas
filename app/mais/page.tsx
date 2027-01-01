'use client';

import { writeClipboardText } from '@/lib/native/clipboard';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { readAccordionFlag, writeAccordionFlag } from '@/lib/operation/visual-session';
import {
  Activity, BellRing, Blocks, ChevronDown, ChevronRight, LogOut,
  RefreshCw, ShieldCheck, SlidersHorizontal, UserRound,
  Heart, Palette, RotateCcw, Zap, Lock, FileCheck2, HardDrive, MessageCircle, type LucideIcon,
} from 'lucide-react';
import { toast } from '@/lib/operational-toast';
import { useAppStore } from '@/store/useAppStore';
import { needsRedeliveryDecision } from '@/lib/operation/redelivery-closure';
import { UserAvatar } from '@/components/UserAvatar';
import { OwnerProfileEditor } from '@/components/OwnerProfileEditor';
import { useOwnerProfile } from '@/store/useOwnerProfile';
import { resolveOwnerPhoto, ownerPhotoCandidates } from '@/lib/operation/owner-profile';
import { isSuperadminUid } from '@/lib/access/roles';
import {useLiveHealth} from '@/lib/operation/client/live-health-client';
import {withCurrentOperationalReturnTo} from '@/lib/native/navigation';
import {financialEpochBuild} from '@/lib/operation/financial-epoch';
import {issueFinancialEnrollment} from '@/lib/operation/financial-epoch-client';
import {useOperationalAlerts} from '@/components/operation/OperationalNotifications';

type Tone = 'emerald' | 'amber' | 'sky' | 'violet' | 'neutral';
const tones: Record<Tone, string> = { emerald: 'text-emerald-300', amber: 'text-amber-300', sky: 'text-sky-300', violet: 'text-violet-300', neutral: 'text-zinc-400' };
const tiles: Record<Tone, string> = { emerald: 'bg-emerald-500/10', amber: 'bg-amber-500/10', sky: 'bg-sky-500/10', violet: 'bg-violet-500/10', neutral: 'bg-zinc-800' };

/** GOLD 190: categoria recolhível; a escolha do operador é lembrada ao voltar. */
function Category({ id, title, initiallyOpen = true, children }: { id: string; title: string; initiallyOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(initiallyOpen);
  useEffect(() => { setOpen(readAccordionFlag(`mais:${id}`) ?? initiallyOpen); }, [id, initiallyOpen]);
  const toggle = () => setOpen(value => { writeAccordionFlag(`mais:${id}`, !value); return !value; });
  return <section aria-label={title} className="border-b border-zinc-800 pb-1">
    <h2><button type="button" aria-expanded={open} onClick={toggle} className="flex min-h-12 w-full items-center justify-between px-1 text-left text-sm font-bold text-zinc-400">{title}<ChevronDown size={16} aria-hidden="true" className={open ? 'rotate-180' : ''} /></button></h2>
    {open && <div>{children}</div>}
  </section>;
}

/** Destino: ícone semântico em bloco, nome, o que há ali e, quando houver, o estado real. */
function Destination({ icon: Icon, title, description, status, tone = 'neutral', onClick }: {
  icon: LucideIcon; title: string; description: string; status?: string; tone?: Tone; onClick: () => void;
}) {
  return <button type="button" onClick={onClick}
    className="flex min-h-16 w-full items-center gap-3.5 px-1 text-left active:bg-white/[.04] focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400">
    <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${tiles[tone]}`}><Icon size={20} strokeWidth={1.9} className={tones[tone]} aria-hidden="true"/></span>
    <span className="min-w-0 flex-1">
      <span className="block text-sm font-bold text-zinc-100">{title}</span>
      <span className={`block text-[11px] leading-snug ${status ? tones[tone] : 'text-zinc-500'}`}>{status || description}</span>
    </span>
    <ChevronRight size={16} className="shrink-0 text-zinc-600" aria-hidden="true"/>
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
  try{await writeClipboardText(issued.code);toast.success('Código copiado. Use apenas no aparelho que deseja autorizar.');}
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
  const returns=useAppStore(state=>state.deliveries.filter(needsRedeliveryDecision).length);
  const health=useLiveHealth();
  // Superior ao piso R2: cada linha diz o estado real quando há o que dizer, sem caixas novas.
  const {actionCount}=useOperationalAlerts();
  const revision=(process.env.NEXT_PUBLIC_DFL_RELEASE_SHA||'').replace('unknown','').slice(0,8);
  const [leaving, setLeaving] = useState(false);

  const syncing=useAppStore(s=>s.isSyncing);const syncError=useAppStore(s=>s.syncError);
  const handleLogout = async () => {
    if (leaving) return;
    setLeaving(true);
    try { await logout(); toast.success('Sessão encerrada.'); }
    catch { toast.error('Não foi possível sair da conta.'); }
    finally { setLeaving(false); }
  };

  return <main className="dfl-page mx-auto max-w-3xl gap-3 animate-in fade-in duration-300">
    <section aria-label="Minha conta">
      <details className="group overflow-hidden rounded-[20px] bg-zinc-900/60">
        <summary className="flex min-h-[72px] cursor-pointer list-none items-center gap-3.5 px-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400">
          <span className="grid h-11 w-11 shrink-0 overflow-hidden rounded-full bg-emerald-400/10 text-emerald-300"><UserAvatar photoURL={resolveOwnerPhoto(user,profile)} fallbackPhotoURLs={ownerPhotoCandidates(user,profile)} name={user?.displayName} className="h-11 w-11" fallbackClassName="text-sm"/></span>
          <span className="min-w-0 flex-1"><strong className="block truncate text-[15px] font-semibold text-zinc-100">Minha conta</strong><small className="block truncate text-xs text-zinc-400">{user?.displayName?.trim() ? `Perfil e acesso · ${user.displayName.trim()}` : 'Perfil e acesso'}</small></span>
          <ChevronDown size={16} className="text-zinc-500 transition-transform group-open:rotate-180"/>
        </summary>
        <div className="break-all border-t border-zinc-800 px-4 py-3 text-xs leading-relaxed text-zinc-400">{user?.email || 'Conta operacional'}</div>
        <div className="px-3 pb-3"><OwnerProfileEditor/></div>
      </details>
    </section>
    {/* Cartão só para o que pede ação agora; some quando o fato deixa de existir. */}
    {isDiagnosticsAdmin&&syncError&&<button type="button" data-more-attention onClick={()=>router.push('/mais/diagnostico')} className="flex w-full items-center gap-3 rounded-[20px] border border-amber-500/25 bg-amber-500/[.07] p-4 text-left">
      <Activity size={20} className="shrink-0 text-amber-300" aria-hidden="true"/>
      <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-amber-100">Sincronização pede atenção</span><span className="block text-[11px] text-zinc-400">Conferir no diagnóstico</span></span>
      <ChevronRight size={16} className="shrink-0 text-amber-300" aria-hidden="true"/>
    </button>}
    {isDiagnosticsAdmin&&<Category id="operacao" title="Operação">
      <Destination tone="amber" icon={RotateCcw} title="Retornos à loja" description="Entregas e recuperação" status={returns?`${returns} ${returns===1?'pedido aguarda':'pedidos aguardam'} decisão`:undefined} onClick={()=>router.push(withCurrentOperationalReturnTo('/entregas/retornos',true))}/>
      <Destination tone="emerald" icon={MessageCircle} title="Comunicação com clientes" description="Histórico e acompanhamento" onClick={()=>router.push('/mais/comunicacao')}/>
    </Category>}
    <Category id="experiencia" title="Experiência">
      <div className="flex min-h-16 items-center gap-3.5 px-1"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-violet-500/10"><Palette size={20} strokeWidth={1.9} className="text-violet-300" aria-hidden="true"/></span><span className="flex-1"><span className="block text-sm font-bold text-zinc-100">Aparência</span><span className="block text-[11px] text-zinc-500">Tema escuro</span></span></div>
      <Destination tone="sky" icon={BellRing} title="Notificações e ações" description="Avisos e comportamento" status={isDiagnosticsAdmin&&actionCount?`${actionCount} ${actionCount===1?'frente de atenção':'frentes de atenção'}`:undefined} onClick={()=>router.push('/mais/notificacoes')}/>
    </Category>
    {isDiagnosticsAdmin&&<Category id="inteligencia" title="Inteligência e integrações">
      <Destination tone="emerald" icon={Zap} title="Ligeiro e relacionamento" description="Inteligência de clientes e operação" onClick={()=>router.push(withCurrentOperationalReturnTo('/mais/inteligencia',true))}/>
      <Destination tone="sky" icon={Blocks} title="Integrações" description="Site, plataformas e serviços" onClick={()=>router.push(withCurrentOperationalReturnTo('/site-admin',true))}/>
    </Category>}
    {isDiagnosticsAdmin&&<Category id="seguranca" title="Segurança e confiabilidade" initiallyOpen={false}>
      <Destination tone={health.summary.tone==='amber'?'amber':health.summary.tone==='green'?'emerald':'neutral'} icon={Activity} title="Saúde dos serviços" description={health.summary.title} status={health.summary.tone==='green'?undefined:health.summary.title} onClick={()=>router.push(withCurrentOperationalReturnTo('/mais/saude',true))}/>
      {/* Diagnóstico, sincronização e recuperação abrem a mesma página: uma entrada só. */}
      <Destination tone={syncError?'amber':'sky'} icon={HardDrive} title="Diagnóstico local" description="Sincronização, recuperação e armazenamento" status={syncing?'Sincronização em andamento':syncError?'Atenção: confira a sincronização':undefined} onClick={()=>router.push('/mais/diagnostico')}/>
      <Destination tone="violet" icon={FileCheck2} title="Auditoria e integridade" description="Evidências e verificações" onClick={()=>router.push(withCurrentOperationalReturnTo('/mais/acompanhamento/auditoria',true))}/>
      <Destination tone="violet" icon={Lock} title="Segurança e privacidade" description="Acessos e proteção da equipe" onClick={()=>router.push('/mais/acessos')}/>
      {isDiagnosticsAdmin&&financialEpochBuild&&user&&<FinancialDeviceAuthorization key={user.uid}/>}
    </Category>}
    <Category id="aplicativo" title="Aplicativo e suporte" initiallyOpen={false}>
      <Destination tone="amber" icon={SlidersHorizontal} title="Preferências da operação" description="Rotas, Site e regras" onClick={()=>router.push('/mais/preferencias')}/>
      <Destination tone="emerald" icon={RefreshCw} title="Versão e atualizações" description="APK, instalação e segurança" status={revision?`Versão ${revision}`:undefined} onClick={()=>router.push('/mais/atualizacoes')}/>
    </Category>
    <button type="button" disabled={leaving} onClick={() => void handleLogout()}
      className="flex min-h-[52px] w-full items-center gap-3.5 px-1 text-sm font-medium text-rose-300 active:bg-rose-500/5 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose-400"><LogOut size={20} strokeWidth={1.9} aria-hidden="true"/>{leaving ? 'Encerrando sessão…' : 'Sair da conta'}</button>
    <p className="flex items-center justify-center gap-1.5 text-[11px] text-zinc-500">Desenvolvido com <Heart size={12} className="text-rose-400"/> por Álefe Jôhsefe</p>
  </main>;
}
