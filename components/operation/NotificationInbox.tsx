'use client';
import {useCallback,useEffect,useMemo,useState,useSyncExternalStore} from 'react';
import {Bell,CheckCheck,CheckCircle2,ChevronRight,Package,Bike,ShoppingBag,Clock3,ShieldCheck,Search,Wallet} from 'lucide-react';
import {useRouter} from 'next/navigation';
import {RecentFeedbackDetails} from '@/components/operation/FeedbackDetailsHost';
import {useAppStore} from '@/store/useAppStore';
import {isSuperadminUid} from '@/lib/access/roles';
import {notificationTargetHref,safeNotificationHref} from '@/lib/native/notification-target';
import {createNotificationHistoryStore,EMPTY_HISTORY,appendNotice,markNotices,changeNotices,noticePage,type Notice,type NoticeAction} from '@/lib/operation/notification-history';
import {toast} from '@/lib/operational-toast';
import {withCurrentOperationalReturnTo} from '@/lib/native/navigation';
import {saoPauloDateKey} from '@/lib/reports/time';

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
export function NotificationInbox({compact=false,onNavigate}:{compact?:boolean;onNavigate?:()=>void}){const uid=useAppStore(s=>s.user?.uid);const router=useRouter();const {rows,unread,available,setRead}=useNotificationInbox(uid);const [query,setQuery]=useState(''),[filter,setFilter]=useState<'all'|'unread'|'read'>('all'),[kind,setKind]=useState(''),[limit,setLimit]=useState(30);const now=Date.now(),today=saoPauloDateKey(new Date(now)),yesterday=saoPauloDateKey(new Date(now-86400000));const visible=useMemo(()=>rows.filter(n=>(!kind||category(n)===kind)&&(filter==='all'||(filter==='read'?n.read:!n.read))&&(!query||[n.title,typeof n.body==='string'?n.body:''].join(' ').toLocaleLowerCase('pt-BR').includes(query.toLocaleLowerCase('pt-BR')))).slice(0,compact?4:limit),[rows,kind,filter,query,compact,limit]);return <section className="space-y-3" aria-label="Histórico de avisos"><header className="flex items-center gap-2"><div className="flex-1"><h2 className="text-sm font-black text-zinc-100">{compact?'Avisos recentes':'Caixa de entrada'}</h2><p className="text-xs text-zinc-500">{!available?'Histórico indisponível':unread?unread+' não lidos':'Tudo lido'}</p></div><button type="button" disabled={!unread||!available} onClick={()=>setRead(null)} className="flex min-h-10 items-center gap-1 rounded-xl px-2 text-xs font-bold text-sky-300 disabled:opacity-40"><CheckCheck size={16}/> Ler todas</button></header>{!compact&&<RecentFeedbackDetails/>}{!available&&<p role="status" className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-xs text-amber-200">Não foi possível acessar ou atualizar o histórico local. Os dados conhecidos foram preservados.</p>}{!compact&&<><label className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-3"><Search size={16} className="text-zinc-500"/><input aria-label="Buscar avisos" value={query} onChange={e=>{setQuery(e.target.value);setLimit(30);}} placeholder="Buscar avisos" className="min-h-11 min-w-0 flex-1 bg-transparent text-sm outline-none"/></label><div className="grid grid-cols-3 gap-1 rounded-xl bg-zinc-900 p-1">{([['all','Todas'],['unread','Não lidas'],['read','Histórico']] as const).map(([id,label])=><button key={id} type="button" aria-pressed={filter===id} onClick={()=>setFilter(id)} className={`min-h-10 rounded-lg text-xs font-bold ${filter===id?'bg-zinc-700 text-zinc-100':'text-zinc-400'}`}>{label}</button>)}</div><div className="flex gap-1.5 overflow-x-auto">{['','Pedidos','Rotas','Estoque','Expediente','Pagamentos','Sistema'].map(k=><button key={k} type="button" aria-pressed={kind===k} onClick={()=>setKind(k)} className={`min-h-9 shrink-0 rounded-xl border px-3 text-xs ${kind===k?'border-sky-500/40 bg-sky-500/10 text-sky-200':'border-zinc-800 text-zinc-400'}`}>{k||'Categorias'}</button>)}</div></>}{visible.length===0&&!available?null:visible.length===0?<div className="rounded-2xl border border-zinc-800 p-6 text-center"><CheckCircle2 size={30} className="mx-auto mb-3 text-emerald-400"/><p className="font-bold text-zinc-200">Nenhum aviso neste filtro</p><p className="mt-1 text-xs text-zinc-500">Os novos acontecimentos da operação aparecem aqui.</p></div>:visible.map((n,i)=>{const day=saoPauloDateKey(new Date(n.at)),group=i===0||saoPauloDateKey(new Date(visible[i-1].at))!==day,Icon=icons[category(n)]||Bell,href=safeNotificationHref(n.href);return <div key={n.id}>{group&&!compact&&<p className="mb-2 mt-3 text-xs font-bold text-zinc-500">{day===today?'Hoje':day===yesterday?'Ontem':date.format(n.at)}</p>}<article className={`rounded-2xl border p-3 ${n.read?'border-zinc-800 bg-zinc-900/30':'border-sky-500/20 bg-sky-500/[.055]'}`}><div className="flex gap-3"><span className={'grid h-10 w-10 shrink-0 place-items-center rounded-xl '+tones[category(n)]}><Icon size={19}/></span><div className="min-w-0 flex-1"><p className="text-[11px] text-zinc-500">{category(n)} · {noticeTime(n.at,now)}</p><h3 className="mt-1 text-sm font-black text-zinc-100">{n.title}{!n.read&&<span className="ml-2 inline-block h-2 w-2 rounded-full bg-sky-400"/>}</h3><p className="mt-1 text-xs leading-relaxed text-zinc-400">{typeof n.body==='string'?n.body:''}</p></div></div><div className="mt-2 flex items-center justify-between gap-2">{href&&<button type="button" onClick={()=>{setRead(n.id);onNavigate?.();router.push(withCurrentOperationalReturnTo(href,true));}} className="flex min-h-9 items-center gap-1 text-xs font-bold text-sky-300">Ver detalhes <ChevronRight size={14}/></button>}<button type="button" disabled={!available} onClick={()=>setRead(n.id,!n.read)} className="ml-auto min-h-11 text-xs font-bold text-zinc-400 disabled:opacity-40">{n.read?'Marcar não lida':'Marcar lida'}</button></div></article></div>;})}{!compact&&visible.length===limit&&<button type="button" onClick={()=>setLimit(v=>v+30)} className="min-h-11 w-full rounded-xl border border-zinc-800 text-xs text-zinc-300">Mostrar mais</button>}{!compact&&<p className="text-[11px] leading-relaxed text-zinc-500">Histórico neste dispositivo. Um aviso interno não comprova entrega pelo Android. Lembretes agendados só aparecem quando registrados como acontecimentos.</p>}</section>;}
