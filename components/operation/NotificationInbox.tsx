'use client';
import {useCallback,useEffect,useMemo,useState,useSyncExternalStore} from 'react';
import {PremiumEmptyState} from '@/components/ui/premium';
import {Bell,CheckCheck,CheckCircle2,ChevronRight,Package,Bike,ShoppingBag,Clock3,ShieldCheck,Search,Wallet,Archive,ArchiveRestore,Trash2,EllipsisVertical,ChevronLeft,ListChecks,Inbox,Check} from 'lucide-react';
import {useRouter} from 'next/navigation';
import {RecentFeedbackDetails} from '@/components/operation/FeedbackDetailsHost';
import {useAppStore} from '@/store/useAppStore';
import {noticeState,latestPerCondition} from '@/lib/operation/notice-resolution';
import {latestSuccessfulSyncDiagnostic} from '@/lib/sync-diagnostics';
import {isSuperadminUid} from '@/lib/access/roles';
import {notificationTargetHref,safeNotificationHref} from '@/lib/native/notification-target';
import {createNotificationHistoryStore,EMPTY_HISTORY,appendNotice,markNotices,changeNotices,noticePage,type Notice,type NoticeAction} from '@/lib/operation/notification-history';
import {toast} from '@/lib/operational-toast';
import {confirmOperationalAction} from '@/lib/operation/operational-confirmation';
import {withCurrentOperationalReturnTo} from '@/lib/native/navigation';
import {saoPauloDateKey} from '@/lib/reports/time';
import {FilterSheet,FilterTrigger} from '@/components/ui/FilterSheet';
import {useFilterDraft} from '@/hooks/useFilterDraft';
import {PremiumChoicePicker} from '@/components/ui/PremiumChoicePicker';

const validUid=(uid?:string|null):uid is string=>Boolean(uid&&isSuperadminUid(uid));
const history=createNotificationHistoryStore(()=>window.localStorage);
let browserSubscribers=0;
const refreshHistory=(event:Event)=>history.refreshActive(event.type==='storage'?(event as StorageEvent).key:undefined);
function subscribeHistory(uid:string,listener:()=>void){
 if(browserSubscribers++===0){
  window.addEventListener('storage',refreshHistory);
  window.addEventListener('dfl:notification-inbox-change',refreshHistory);
 }
 const release=history.subscribe(uid,listener);
 return ()=>{release();if(--browserSubscribers===0){
  window.removeEventListener('storage',refreshHistory);
  window.removeEventListener('dfl:notification-inbox-change',refreshHistory);
 }};
}
export function NotificationInboxRecorder(){
 useEffect(()=>{
  const onEvent=(e:Event)=>{
   const uid=useAppStore.getState().user?.uid;if(!validUid(uid))return;
   const p=(e as CustomEvent).detail;
   if(!p||typeof p.key!=='string'||typeof p.title!=='string'||typeof p.body!=='string')return;
   const now=Date.now();
   history.update(uid,rows=>appendNotice(rows,{id:p.key+':'+now,key:p.key,title:p.title.slice(0,180),body:p.body.slice(0,1500),category:String(p.category||'system'),at:now,read:false,href:notificationTargetHref(p.extra)},p.cooldownMs));
  };
  window.addEventListener('dfl:notification-inbox-event',onEvent);
  return()=>window.removeEventListener('dfl:notification-inbox-event',onEvent);
 },[]);
 return null;
}
export function useNotificationInbox(uid?:string|null){
 const subscribe=useCallback((listener:()=>void)=>validUid(uid)?subscribeHistory(uid,listener):()=>{},[uid]);
 const snapshot=useCallback(()=>validUid(uid)&&typeof window!=='undefined'?history.getSnapshot(uid):EMPTY_HISTORY,[uid]);
 const state=useSyncExternalStore(subscribe,snapshot,()=>EMPTY_HISTORY);
 const setRead=useCallback((id:string|null,value=true)=>{
  if(!validUid(uid)||useAppStore.getState().user?.uid!==uid)return false;
  const saved=history.update(uid,rows=>markNotices(rows,id,value));
  if(!saved)toast.error('Não foi possível atualizar o histórico neste dispositivo.');
  return saved;
 },[uid]);
 const change=useCallback((ids:readonly string[],action:NoticeAction)=>{
  if(!validUid(uid)||useAppStore.getState().user?.uid!==uid)return false;
  const saved=history.update(uid,rows=>changeNotices(rows,ids,action));
  if(!saved)toast.error('Não foi possível atualizar o histórico neste dispositivo.');
  return saved;
 },[uid]);
 return {...state,setRead,change};
}
const noticeCategory=(n:Notice)=>typeof n.category==='string'?n.category:'';
const category=(n:Notice)=>/siteOrder/i.test(noticeCategory(n))?'Pedidos':/route|ifood/i.test(noticeCategory(n))?'Rotas':/stock|supply|purchase/i.test(noticeCategory(n))?'Estoque':/shift|closing/i.test(noticeCategory(n))?'Expediente':/pix|payment/i.test(noticeCategory(n))?'Pagamentos':'Sistema';
const icons={Pedidos:ShoppingBag,Rotas:Bike,Estoque:Package,Expediente:Clock3,Pagamentos:Wallet,Sistema:ShieldCheck};
const tones={Pedidos:'bg-sky-500/10 text-sky-300',Rotas:'bg-emerald-500/10 text-emerald-300',Estoque:'bg-amber-500/10 text-amber-300',Expediente:'bg-violet-500/10 text-violet-300',Pagamentos:'bg-teal-500/10 text-teal-300',Sistema:'bg-zinc-800 text-zinc-300'};
const clock=new Intl.DateTimeFormat('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'});
const date=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeZone:'America/Sao_Paulo'});
function noticeTime(at:number,now:number){const minutes=Math.floor((now-at)/60000);return minutes>=0&&minutes<1?'Agora':minutes>=1&&minutes<60?minutes+' min':minutes>=60&&minutes<1440?Math.floor(minutes/60)+' h':date.format(at)+' · '+clock.format(at);}
export function NotificationInbox(props:{compact?:boolean;onNavigate?:()=>void}){
 const uid=useAppStore(s=>s.user?.uid);return <AccountInbox key={uid||'none'} uid={uid} {...props}/>;
}
function AccountInbox({uid,compact=false,onNavigate}:{uid?:string|null;compact?:boolean;onNavigate?:()=>void}){
 const router=useRouter(),{rows,unread,available,setRead,change}=useNotificationInbox(uid);
 const [query,setQuery]=useState(''),[filter,setFilter]=useState<'all'|'unread'|'read'>('all'),[kind,setKind]=useState('');
 const [archive,setArchive]=useState(false),[page,setPage]=useState(1),[menu,setMenu]=useState<string|null>(null);
 const [situation,setSituation]=useState<'all'|'open'|'resolved'>('all');
 const products=useAppStore(s=>s.stockProducts),confirmations=useAppStore(s=>s.ifoodPendingConfirmations),syncError=useAppStore(s=>s.syncError);
 const states=useMemo(()=>{const done=latestSuccessfulSyncDiagnostic(uid||null)?.finishedAt,facts={products,confirmations,syncError,lastSuccessfulSyncAt:done?Date.parse(done):null};return new Map(rows.map(n=>[n.id,noticeState(n,facts)]));},[rows,products,confirmations,syncError,uid]);
 const filterDraft=useFilterDraft({filter,kind,archive});
 const [selecting,setSelecting]=useState(false),[selected,setSelected]=useState<string[]>([]);
 const now=Date.now(),today=saoPauloDateKey(new Date(now)),yesterday=saoPauloDateKey(new Date(now-86400000));
 const filtered=useMemo(()=>rows.filter(n=>!n.deleted&&(compact||situation==='all'||states.get(n.id)===situation)&&Boolean(n.archived)===(compact?false:archive)&&(!kind||category(n)===kind)&&(filter==='all'||(filter==='read'?n.read:!n.read))&&(!query||[n.title,typeof n.body==='string'?n.body:''].join(' ').toLocaleLowerCase('pt-BR').includes(query.toLocaleLowerCase('pt-BR')))),[rows,archive,compact,kind,filter,query,situation,states]);
 const listed=!compact&&situation==='open'?latestPerCondition(filtered):filtered;
 const pagination=noticePage(listed,page,compact?4:15),visible=pagination.rows;
 const reset=()=>{setPage(1);setSelected([]);setMenu(null);};
 const selectedIds=selected.filter(id=>filtered.some(n=>n.id===id));
 // DV29: sem nenhum acontecimento, busca, filtros e ações em lote não têm função e saem da tela.
 const empty=available&&!rows.some(n=>!n.deleted);
 const toggle=(id:string)=>setSelected(prev=>prev.includes(id)?prev.filter(x=>x!==id):[...prev,id]);
 const act=async(ids:readonly string[],action:NoticeAction)=>{
  if(!available||!ids.length)return;
  if(action==='delete'&&!await confirmOperationalAction({title:ids.length===1?'Excluir aviso?':'Excluir '+ids.length+' avisos?',description:'Somente o histórico deste dispositivo será removido. Pedidos, pendências e pagamentos permanecem intactos.',confirmLabel:'Excluir',danger:true}))return;
  if(useAppStore.getState().user?.uid!==uid)return;
  if(change(ids,action)){setSelected(prev=>prev.filter(id=>!ids.includes(id)));setMenu(null);toast.success(action==='delete'?'Avisos excluídos.':action==='archive'?'Avisos arquivados.':action==='restore'?'Avisos restaurados.':'Leitura atualizada.');}
 };
 return <section className="space-y-3" aria-label="Histórico de avisos">
  {!compact&&!empty&&<div role="group" aria-label="Situação dos avisos" className="flex gap-1">{([['all','Todas'],['open','Em aberto'],['resolved','Resolvidas']] as const).map(([value,label])=><button key={value} type="button" aria-pressed={situation===value} onClick={()=>{setSituation(value);setPage(1);setSelected([]);setMenu(null);}} className={'min-h-11 rounded-full px-4 text-xs font-bold '+(situation===value?'bg-zinc-800 text-zinc-100':'text-zinc-500')}>{label}</button>)}</div>}
  <header className="flex items-center gap-2"><div className="flex-1"><h2 className="text-sm font-black text-zinc-100">{compact?'Atividade recente':'Acontecimentos'}</h2><p className="text-xs text-zinc-500">{!available?'Histórico indisponível':unread?unread+' não lidos':'Tudo lido'}</p></div>{!empty&&<button type="button" disabled={!unread||!available} onClick={()=>setRead(null)} className="flex min-h-11 items-center gap-1 rounded-xl px-2 text-xs font-bold text-sky-300 disabled:opacity-40"><CheckCheck size={16}/> Ler todas</button>}</header>
  {!compact&&<RecentFeedbackDetails/>}
  {!available&&<p role="status" className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-xs text-amber-200">Não foi possível acessar ou atualizar o histórico local. Os dados conhecidos foram preservados.</p>}
  {!compact&&!empty&&<>
   <div className="flex items-center gap-2"><label className="dfl-searchbox min-w-0 flex-1"><Search size={16} className="text-zinc-500"/><input aria-label="Buscar atividade" value={query} onChange={e=>{setQuery(e.target.value);reset();}} placeholder="Buscar atividade" className="min-h-11 min-w-0 flex-1 bg-transparent text-sm outline-none"/></label><FilterTrigger onClick={filterDraft.begin} count={Number(archive)+Number(filter!=='all')+Number(Boolean(kind))}/></div>
   {filterDraft.open&&<FilterSheet title="Filtrar atividade" onClose={filterDraft.cancel}>
   <PremiumChoicePicker label="Localização" value={filterDraft.value.archive?'archive':'inbox'} onChange={value=>filterDraft.patch({archive:value==='archive'})} options={[{value:'inbox',label:'Recebidos'},{value:'archive',label:'Arquivados'}]}/>
   <PremiumChoicePicker label="Leitura" value={filterDraft.value.filter} onChange={value=>filterDraft.patch({filter:value as typeof filter})} options={[{value:'all',label:'Todas'},{value:'unread',label:'Não lidas'},{value:'read',label:'Lidas'}]}/>
   <PremiumChoicePicker label="Categoria" value={filterDraft.value.kind} onChange={kind=>filterDraft.patch({kind})} options={['','Pedidos','Rotas','Estoque','Expediente','Pagamentos','Sistema'].map(value=>({value,label:value||'Todas'}))}/>
   <div className="grid grid-cols-2 gap-2"><button type="button" onClick={()=>filterDraft.patch({archive:false,filter:'all',kind:''})} className="min-h-11 rounded-xl border border-zinc-700 text-xs font-bold">Limpar</button><button type="button" onClick={()=>filterDraft.apply(next=>{setArchive(next.archive);setFilter(next.filter);setKind(next.kind);reset();})} className="min-h-11 rounded-xl bg-sky-500 text-xs font-black text-zinc-950">Aplicar</button></div>
   </FilterSheet>}
   <div className="flex min-h-11 items-center justify-between gap-2"><span className="min-w-0 truncate text-xs text-zinc-500">{filtered.length} {filtered.length===1?'acontecimento':'acontecimentos'}{selectedIds.length?' · '+selectedIds.length+' selecionados':''}{archive||filter!=='all'||kind?' · '+(archive?'Arquivados':'Recebidos')+' · '+(filter==='all'?'Todos':filter==='read'?'Lidos':'Não lidos')+(kind?' · '+kind:''):''}</span><div className="flex shrink-0 items-center gap-3">{!archive&&!selecting&&<button type="button" disabled={!available||!filtered.some(n=>n.read)} onClick={()=>void act(filtered.filter(n=>n.read).map(n=>n.id),'archive')} className="flex min-h-11 items-center gap-1 text-xs font-bold text-zinc-400 disabled:opacity-40"><Archive size={15}/>Arquivar lidos</button>}<button type="button" disabled={!available||!filtered.length&&!selecting} aria-pressed={selecting} onClick={()=>{setSelecting(!selecting);setSelected([]);setMenu(null);}} className="flex min-h-11 items-center gap-2 text-xs font-bold text-sky-300 disabled:opacity-40"><ListChecks size={17}/>{selecting?'Cancelar seleção':'Selecionar'}</button></div></div>
   {selecting&&<div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-900/40 p-2"><button type="button" onClick={()=>{const ids=filtered.map(n=>n.id);setSelected(prev=>ids.every(id=>prev.includes(id))?prev.filter(id=>!ids.includes(id)):[...new Set([...prev,...ids])]);}} className="min-h-10 w-full text-xs font-bold text-zinc-300">{filtered.every(n=>selected.includes(n.id))?'Desmarcar todos':`Selecionar todos (${filtered.length} ${filtered.length===1?'aviso':'avisos'})`}</button><div className="grid grid-cols-3 gap-1">
    <button type="button" disabled={!selectedIds.length||!available} onClick={()=>void act(selectedIds,'read')} className="flex min-h-11 items-center justify-center gap-1 rounded-lg bg-zinc-800 text-xs disabled:opacity-40"><CheckCheck size={15}/>Ler</button>
    <button type="button" disabled={!selectedIds.length||!available} onClick={()=>void act(selectedIds,archive?'restore':'archive')} className="flex min-h-11 items-center justify-center gap-1 rounded-lg bg-sky-500/10 text-xs text-sky-300 disabled:opacity-40"><Archive size={15}/>{archive?'Restaurar':'Arquivar'}</button>
    <button type="button" disabled={!selectedIds.length||!available} onClick={()=>void act(selectedIds,'delete')} className="flex min-h-11 items-center justify-center gap-1 rounded-lg bg-red-500/10 text-xs text-red-300 disabled:opacity-40"><Trash2 size={15}/>Excluir</button>
   </div></div>}
  </>}
  {visible.length===0?available&&(empty?<PremiumEmptyState icon={<Bell size={20}/>} title="Nenhum acontecimento ainda" description="Os eventos da operação aparecem aqui assim que acontecerem. O histórico fica salvo neste dispositivo."/>:<div className="rounded-2xl border border-zinc-800 p-4 text-center"><Archive size={23} className="mx-auto mb-2 text-zinc-500"/><p className="text-xs text-zinc-400">Nenhum acontecimento neste filtro</p></div>):<div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/35">
   {visible.map((n,i)=>{
    const day=saoPauloDateKey(new Date(n.at)),group=i===0||saoPauloDateKey(new Date(visible[i-1].at))!==day,Icon=icons[category(n)]||Bell,href=safeNotificationHref(n.href);
    return <div key={n.id}>{group&&!compact&&<p className="border-b border-zinc-800/70 px-3 py-2 text-[10px] font-bold text-zinc-500">{day===today?'Hoje':day===yesterday?'Ontem':date.format(n.at)}</p>}
    <article className={'border-b border-zinc-800/70 p-3 '+(!n.read&&!n.archived?'bg-sky-500/[.04]':'')}>
     <div className="flex items-start gap-2">
      {selecting&&!compact?<button type="button" aria-label={'Selecionar '+n.title} aria-pressed={selected.includes(n.id)} onClick={()=>toggle(n.id)} className={'grid h-11 w-11 shrink-0 place-items-center rounded-xl border '+(selected.includes(n.id)?'border-sky-500 bg-sky-500/10 text-sky-300':'border-zinc-700 text-zinc-500')}>{selected.includes(n.id)?<Check size={18}/>:<span className="h-4 w-4 rounded border border-zinc-500"/>}</button>:<span className={'grid h-10 w-10 shrink-0 place-items-center rounded-xl '+tones[category(n)]}><Icon size={19}/></span>}
      <button type="button" onClick={()=>{if(selecting&&!compact){toggle(n.id);return;}if(href){setRead(n.id);onNavigate?.();router.push(withCurrentOperationalReturnTo(href,true));}else setRead(n.id,true);}} className="min-w-0 flex-1 text-left">
       <span className="block text-sm font-bold text-zinc-100">{n.title}{!n.read&&!n.archived&&<span className="ml-2 inline-block h-2 w-2 rounded-full bg-sky-400"/>}</span><span className="mt-1 block text-xs leading-relaxed text-zinc-400">{typeof n.body==='string'?n.body:''}</span><span className="mt-1 block text-[10px] text-zinc-500">{noticeTime(n.at,now)} · {category(n)}{states.get(n.id)==='resolved'&&<span className="ml-1 font-bold text-emerald-300">· Resolvido</span>}</span>{href&&<span className="mt-1 inline-flex items-center text-[10px] font-bold text-sky-300">Ver detalhes <ChevronRight size={13}/></span>}
      </button>
      {!compact&&!selecting&&<button type="button" aria-label={'Opções de '+n.title} aria-expanded={menu===n.id} onClick={()=>setMenu(menu===n.id?null:n.id)} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-zinc-400"><EllipsisVertical size={19}/></button>}
     </div>
     {!compact&&menu===n.id&&!selecting&&<div className="mt-2 grid grid-cols-1 gap-1 rounded-xl border border-zinc-800 bg-zinc-950 p-1.5">
       <button type="button" disabled={!available} onClick={()=>void act([n.id],n.read?'unread':'read')} className="flex min-h-11 items-center gap-2 px-2 text-left text-xs text-zinc-300"><CheckCheck size={16}/>{n.read?'Marcar não lida':'Marcar lida'}</button>
       <button type="button" disabled={!available} onClick={()=>void act([n.id],n.archived?'restore':'archive')} className="flex min-h-11 items-center gap-2 px-2 text-left text-xs text-sky-300">{n.archived?<ArchiveRestore size={16}/>:<Archive size={16}/>} {n.archived?'Restaurar aviso':'Arquivar aviso'}</button>
       <button type="button" disabled={!available} onClick={()=>void act([n.id],'delete')} className="flex min-h-11 items-center gap-2 px-2 text-left text-xs text-red-300"><Trash2 size={16}/> Excluir aviso</button>
     </div>}
    </article></div>;
   })}
  </div>}
  {!compact&&filtered.length>0&&<nav aria-label="Paginação dos avisos" className="flex items-center justify-center gap-2"><button type="button" aria-label="Página anterior" disabled={pagination.page<=1} onClick={()=>{setPage(pagination.page-1);setMenu(null);}} className="grid h-11 w-11 place-items-center rounded-xl border border-zinc-800 disabled:opacity-30"><ChevronLeft size={18}/></button><span className="px-3 text-xs font-bold text-zinc-300">Página {pagination.page} de {pagination.pages}</span><button type="button" aria-label="Próxima página" disabled={pagination.page>=pagination.pages} onClick={()=>{setPage(pagination.page+1);setMenu(null);}} className="grid h-11 w-11 place-items-center rounded-xl border border-zinc-800 disabled:opacity-30"><ChevronRight size={18}/></button></nav>}
  {!compact&&<p className="text-[10px] leading-relaxed text-zinc-500">Histórico neste dispositivo · até 500 eventos. Um aviso interno não comprova entrega pelo Android. Lembretes agendados só aparecem quando registrados como acontecimentos.</p>}
 </section>;
}
