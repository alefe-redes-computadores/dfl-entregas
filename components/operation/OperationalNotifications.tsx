'use client';
import {stockBelowConfiguredMinimum} from '@/lib/stock';
import {withCurrentOperationalReturnTo} from '@/lib/native/navigation';
import {useEffect,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {useOperationalDialog} from '@/hooks/useOperationalDialog';
import {Bell,X,CheckCircle2,Clock3,Search,Package,MapPinOff,ChevronRight,History,Settings,ArrowRight,Zap} from 'lucide-react';
import {resolveDestination} from '@/lib/operation/destination-authority';
import {useDestinationEvaluation,useGeoEvidenceVersion} from '@/hooks/useDestinationEvaluation';
import {noticeClass,todayActivity} from '@/lib/operation/activity-summary';
import {isDeliveryFulfillment} from '@/lib/delivery-mode';
import {isCancelledSiteDelivery} from '@/lib/integration/site-order';
import {useRouter} from 'next/navigation';
import {useAppStore} from '@/store/useAppStore';
import {OperationalCommandCenterView,useOperationalActionProjection,type OperationalActionProjection} from '@/components/home/OperationalCommandCenter';
import {firstValidTimestamp,saoPauloDateKey} from '@/lib/reports/time';
import {isSyntheticOperationalRoute,routeOperationalDateKey} from '@/lib/operational-time';
import {isSuperadminUid} from '@/lib/access/roles';
import {NotificationInbox,useNotificationInbox} from './NotificationInbox';
import type {Delivery,Route} from '@/types';
import {REMINDER_DELAY_MS,reminderSignature,reminderDeferred,reminderStateFromJson,type ReminderKey,type ReminderState} from '@/lib/operation/alert-reminders';
import {temporalTouch} from '@/components/ui/TemporalSelectionSheet';
import {toast} from '@/lib/operational-toast';
import {LiveHealthContext} from '@/components/operation/LiveHealth';
import {useLiveHealth} from '@/lib/operation/client/live-health-client';
import {headerInboxSignal} from '@/lib/operation/inboxPresentation';
import {ligeiroCashChecks,stockPriorityAdvice} from '@/lib/operation/ligeiro-attention';
import {committedStockQuantityMap} from '@/lib/stock-shopping';
import {LigeiroNote} from '@/components/assistant/LigeiroNote';
import { lowProductsAwaitingPosting, pendingEntryHref, pendingEntryText } from '@/lib/operation/stock-pending-entries';

function useCashChecks(){
 const routes=useAppStore(s=>s.routes),deliveries=useAppStore(s=>s.deliveries),motoboys=useAppStore(s=>s.motoboys);
 return useMemo(()=>ligeiroCashChecks({routes,deliveries,motoboys,dateKey:saoPauloDateKey(new Date())}),[routes,deliveries,motoboys]);
}

export function useAlertScope(){
 const routes=useAppStore(s=>s.routes);const deliveries=useAppStore(s=>s.deliveries);
 const today=saoPauloDateKey(new Date());
 return useMemo(()=>{const selected=routes.filter(r=>!isSyntheticOperationalRoute(r.id)&&(r.status==='aberta'||routeOperationalDateKey(r)===today));const ids=new Set(selected.map(r=>r.id));const known=new Set(routes.map(r=>r.id));return {routes:selected,deliveries:deliveries.filter(d=>{if(d.route_id&&ids.has(d.route_id))return true;const date=firstValidTimestamp(d.created_at,d.createdAt);return (!d.route_id||!known.has(d.route_id))&&Boolean(date&&saoPauloDateKey(date)===today);})};},[routes,deliveries,today]);
}
function useDeferredReminders(uid:string|undefined,stockSignature:string,consentSignature:string){
 const storageKey=uid?'dfl:alert-reminders:v1:'+uid:'';
 const [saved,setSaved]=useState<{key:string;value:ReminderState}>({key:'',value:{}});
 const [,wake]=useState(0);
 const state=saved.key===storageKey?saved.value:{};
 const now=Date.now();
 const signature=(key:ReminderKey)=>key==='stock-low'?stockSignature:consentSignature;
 const stockDeferred=reminderDeferred(state,'stock-low',stockSignature,now),consentDeferred=reminderDeferred(state,'notice-consent',consentSignature,now);
 const nextExpiry=Math.min(stockDeferred?state['stock-low']!.until:Infinity,consentDeferred?state['notice-consent']!.until:Infinity);
 useEffect(()=>{
  const refresh=()=>{let value:ReminderState={};try{if(storageKey)value=reminderStateFromJson(localStorage.getItem(storageKey));}catch{}setSaved({key:storageKey,value});};
  refresh();
  const storage=(e:StorageEvent)=>{if(e.key===null||e.key===storageKey)refresh();};
  window.addEventListener('storage',storage);window.addEventListener('dfl:alert-reminders-change',refresh);
  return()=>{window.removeEventListener('storage',storage);window.removeEventListener('dfl:alert-reminders-change',refresh);};
 },[storageKey]);
 useEffect(()=>{
  const resume=()=>wake(n=>n+1);
  const timer=Number.isFinite(nextExpiry)?window.setTimeout(resume,Math.max(0,nextExpiry-Date.now())):undefined;
  window.addEventListener('focus',resume);document.addEventListener('visibilitychange',resume);
  return()=>{if(timer!==undefined)window.clearTimeout(timer);window.removeEventListener('focus',resume);document.removeEventListener('visibilitychange',resume);};
 },[nextExpiry]);
 const change=(key:ReminderKey,defer:boolean)=>{
  if(!storageKey||useAppStore.getState().user?.uid!==uid)return;
  try{
   const raw=localStorage.getItem(storageKey);
   // Refuse to replace corrupted JSON and always merge the latest same-UID value.
   if(raw!==null)JSON.parse(raw);
   const next=reminderStateFromJson(raw),at=Date.now();
   if(defer)next[key]={signature:signature(key),until:at+REMINDER_DELAY_MS};else delete next[key];
   localStorage.setItem(storageKey,JSON.stringify(next));setSaved({key:storageKey,value:next});
   window.dispatchEvent(new Event('dfl:alert-reminders-change'));temporalTouch();
  }catch{toast.error('Não foi possível atualizar o lembrete neste dispositivo.');}
 };
 const returned=(key:ReminderKey,deferred:boolean)=>{const entry=state[key];if(deferred||!entry||now-entry.until>86_400_000)return '';return entry.signature!==signature(key)?'Voltou a alertar: os dados mudaram desde o adiamento.':'Voltou a alertar: o adiamento de 1 hora terminou.';};
 return {stockReturned:returned('stock-low',stockDeferred),stock:stockDeferred,consent:consentDeferred,defer:(key:ReminderKey)=>change(key,true),restore:(key:ReminderKey)=>change(key,false)};
}
type DeferredReminders=ReturnType<typeof useDeferredReminders>;

/** AD13/LI03: endereço já diagnosticado como não localizado ou aproximado, em pedido ainda em andamento. */
export function useLocationPending(deliveries:Delivery[]){
 const getCustomerById=useAppStore(s=>s.getCustomerById);
 const version=useGeoEvidenceVersion();
 useDestinationEvaluation(deliveries);
 return useMemo(()=>deliveries.flatMap(d=>{
  if(d.completed||isCancelledSiteDelivery(d)||!isDeliveryFulfillment(d))return [];
  const state=resolveDestination(d,d.customer_id?getCustomerById(d.customer_id):undefined).state;
  return state==='not_found'||state==='suggested'?[{id:d.id,state}]:[];
 }),[deliveries,getCustomerById,version]);
}

export function LocationAttentionRow({pending,onNavigate}:{pending:{id:string;state:string}[];onNavigate?:()=>void}){
 const router=useRouter();
 if(!pending.length)return null;
 const missing=pending.some(item=>item.state==='not_found');
 return <button type="button" data-location-attention onClick={()=>{onNavigate?.();router.push(withCurrentOperationalReturnTo('/entregas/details?id='+encodeURIComponent(pending[0].id),true));}} className="flex w-full items-start gap-3 py-3 text-left">
  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-500/10 text-amber-300"><MapPinOff size={19} aria-hidden="true"/></span>
  <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-zinc-100">{missing?'Endereço não localizado':'Localização não confirmada'}</span><span className="mt-1 block text-xs text-zinc-400">{pending.length===1?'Um pedido precisa de conferência.':`${pending.length} pedidos precisam de conferência.`}</span><span className="mt-1 block text-xs font-bold text-amber-300">Resolver localização</span></span>
  <ChevronRight size={16} className="mt-1 shrink-0 text-zinc-500" aria-hidden="true"/>
 </button>;
}

/** NT07/NT09: rotina do dia em uma linha por categoria; o histórico completo fica na Central. */
function TodayActivity({uid,onOpen}:{uid?:string;onOpen:()=>void}){
 const {rows,available,unread,setRead}=useNotificationInbox(uid);
 const groups=todayActivity(rows);
 if(!groups.length&&available)return null;
 return <section aria-label="Histórico de avisos" className="border-t border-zinc-800 pt-3">
  <div className="flex items-center gap-2"><h3 className="flex min-w-0 flex-1 items-center gap-2 text-xs font-semibold text-zinc-400"><History size={15} aria-hidden="true"/>Atividade de hoje</h3>{unread>0&&<button type="button" disabled={!available} onClick={()=>setRead(null)} className="min-h-11 rounded-xl px-2 text-xs font-bold text-sky-300">Ler todas</button>}</div>
  {!available&&<p role="status" className="mt-2 text-xs text-amber-200">Não foi possível acessar o histórico local. Os dados conhecidos foram preservados.</p>}
  {groups.map(group=><button key={group.key} type="button" data-activity-group={group.count} onClick={onOpen} className="flex min-h-14 w-full items-center gap-3 py-2 text-left">
   <CheckCircle2 size={19} className="shrink-0 text-emerald-300" aria-hidden="true"/>
   <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-zinc-100">{group.title}</span><span className="block text-xs text-zinc-500">{group.detail}</span></span>
   <ChevronRight size={16} className="shrink-0 text-zinc-500" aria-hidden="true"/>
  </button>)}
 </section>;
}

export function useLigeiroAdvice(){
 const products=useAppStore(s=>s.stockProducts),movements=useAppStore(s=>s.stockMovements),supplies=useAppStore(s=>s.stockSupplies);
 return useMemo(()=>stockPriorityAdvice({products,movements,committed:committedStockQuantityMap(supplies)}),[products,movements,supplies]);
}
export function LigeiroIntelligence({onNavigate,empty=false}:{onNavigate?:()=>void;empty?:boolean}){
 const router=useRouter();
 const advice=useLigeiroAdvice();
 if(!advice)return empty?<p className="py-8 text-center text-xs text-zinc-400">Sem recomendações agora. O Ligeiro avisa quando os dados mostrarem algo que valha a decisão.</p>:null;
 return <section aria-label="Inteligência do Ligeiro" className="py-3">
  <h3 className="flex items-center gap-2 text-xs font-semibold text-emerald-300"><Zap size={15} aria-hidden="true"/>Inteligência do Ligeiro</h3>
  <div className="mt-2 rounded-2xl bg-emerald-500/[.07] p-3"><p className="text-xs leading-relaxed text-zinc-200">{advice}</p><button type="button" onClick={()=>{onNavigate?.();router.push(withCurrentOperationalReturnTo('/estoque?filter=baixo&review=1',true));}} className="mt-1 min-h-11 text-xs font-bold text-emerald-300">Conferir estoque</button></div>
 </section>;
}

export function useOperationalAlerts(){
 const uid=useAppStore(s=>s.user?.uid);
 const scope=useAlertScope();
 const projection=useOperationalActionProjection(scope.routes,scope.deliveries,true);
 const products=useAppStore(s=>s.stockProducts);
 const lowProducts=useMemo(()=>products.filter(stockBelowConfiguredMinimum),[products]);
 const stockSignature=useMemo(()=>reminderSignature(lowProducts.map(p=>[p.id,p.current_quantity,p.minimum_quantity])),[lowProducts]);
 const consentQueue=projection.actionQueues['notice-consent'];
 const consentSignature=useMemo(()=>reminderSignature((consentQueue||[]).map(d=>[d.id,d.updated_at])),[consentQueue]);
 const reminders=useDeferredReminders(uid,stockSignature,consentSignature);
 const visibleProjection=useMemo(()=>({...projection,visibleActionRows:projection.visibleActionRows.filter(row=>row.key!=='notice-consent'||!reminders.consent)}),[projection,reminders.consent]);
 const lowStock=lowProducts.length;
 const cashChecks=useCashChecks();
 // Ordem v2: serviço em atenção conta como frente de atenção; nunca "0 frentes" com item pedindo atenção na central.
 const healthAffected=useLiveHealth().rows.filter(row=>row.state==='attention'||row.state==='unavailable'||row.state==='recovering').length;
 const locationPending=useLocationPending(scope.deliveries);
 const actionCount=visibleProjection.visibleActionRows.length+Number(lowStock>0&&!reminders.stock)+cashChecks.length+healthAffected+Number(locationPending.length>0);
 const critical=projection.visibleActionRows.some(row=>row.tone==='red');
 const attention=locationPending.length>0||healthAffected>0||cashChecks.length>0||(lowStock>0&&!reminders.stock)||visibleProjection.visibleActionRows.some(row=>row.tone==='amber');
 return {scope,projection:visibleProjection,lowStock,reminders,actionCount,critical,attention,locationPending};
}
export function OperationalAlertBell({open,onOpen,onClose}:{open:boolean;onOpen:()=>void;onClose:()=>void}){
 const uid=useAppStore(s=>s.user?.uid);
 const notices=useNotificationInbox(uid);
 const {scope,projection:visibleProjection,reminders,actionCount,critical,attention}=useOperationalAlerts();
 const signal=headerInboxSignal(actionCount,0,critical,attention);
 const unseenAttention=notices.rows.some(row=>!row.read&&!row.archived&&!row.deleted&&noticeClass(row)==='attention');
 const label=actionCount+' '+(actionCount===1?'frente de atenção':'frentes de atenção')+' · '+(notices.available?notices.unread+' '+(notices.unread===1?'aviso não lido':'avisos não lidos'):(notices.unread?notices.unread+' avisos não lidos conhecidos · ':'')+'histórico indisponível');
 if(!isSuperadminUid(uid))return null;
 const tone=signal.tone==='critical'?'bg-red-500 text-white':signal.tone==='attention'?'bg-amber-400 text-zinc-950':signal.tone==='neutral'?'bg-zinc-300 text-zinc-950':'bg-sky-400 text-zinc-950';
 return <><button type="button" aria-label={'Abrir central de alertas: '+label} aria-haspopup="dialog" aria-expanded={open} title={label} onClick={onOpen} data-dfl-alert-count={actionCount} data-dfl-unread-count={notices.unread} className="relative grid h-[44px] w-[44px] place-items-center rounded-xl border border-sky-500/25 bg-sky-500/[.08] text-sky-300"><Bell size={18}/>{signal.total>0&&<span data-dfl-inbox-badge={signal.total} aria-hidden="true" className={`absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full border-2 border-zinc-950 px-1 text-[11px] font-black tabular-nums ${tone}`}>{signal.label}</span>}{signal.total===0&&notices.unread>0&&<span aria-hidden="true" data-dfl-activity-dot className={`absolute right-1 top-1 h-2 w-2 rounded-full ${unseenAttention?'bg-amber-400':'bg-sky-400'}`}/>}</button>{open&&<OperationalNotifications onClose={onClose} scope={scope} projection={visibleProjection} reminders={reminders}/>}</>;
}
export function OperationalNotifications({onClose,scope,projection,reminders}:{onClose:()=>void;scope:{routes:Route[];deliveries:Delivery[]};projection:OperationalActionProjection;reminders:DeferredReminders}){
 const router=useRouter();const uid=useAppStore(s=>s.user?.uid);const notices=useNotificationInbox(uid);const closeRef=useRef<HTMLButtonElement>(null),panelRef=useRef<HTMLDivElement>(null);
 const lowStock=useAppStore(s=>s.stockProducts.filter(stockBelowConfiguredMinimum).length);
 const visibleStock=lowStock>0&&!reminders.stock;
 const locationPending=useLocationPending(scope.deliveries);
 const healthCount=useLiveHealth().rows.filter(row=>row.state==='attention'||row.state==='unavailable'||row.state==='recovering').length;
 const deferredStock=lowStock>0&&reminders.stock;
 const deferredConsent=Boolean(projection.actionQueues['notice-consent']?.length)&&reminders.consent;
 const deferredCount=Number(deferredStock)+Number(deferredConsent);
 // Shared dfl:native-back-request and focus/scroll lifecycle.
 useOperationalDialog(panelRef,onClose,{enabled:isSuperadminUid(uid),priority:170,initialFocus:closeRef});
 if(!isSuperadminUid(uid))return null;
 const cashCount=useCashChecks().length;
 const activeCount=projection.visibleActionRows.length+Number(visibleStock)+cashCount+Number(locationPending.length>0),hasActions=activeCount>0||deferredCount>0,hasNotices=notices.rows.length>0||!notices.available;
 const open=(href:string)=>{onClose();router.push(withCurrentOperationalReturnTo(href,true));};
 const attention=activeCount+healthCount;
 return createPortal(<div role="presentation" className="fixed inset-0 z-[170] flex items-end justify-center bg-black/75 p-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:items-center" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><div ref={panelRef} role="dialog" aria-modal="true" aria-label="Central de alertas operacionais" className="dfl-bottom-sheet max-h-[85dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-[24px] border border-zinc-800 bg-zinc-950 p-4 shadow-2xl">
  <header className="mb-3 flex items-center gap-1"><h2 className="min-w-0 flex-1 text-lg font-black text-zinc-100">Notificações</h2><button type="button" onClick={()=>open('/mais/notificacoes?tab=settings')} aria-label="Preferências de notificações" className="grid h-11 w-11 place-items-center rounded-xl text-zinc-400"><Settings size={19}/></button><button ref={closeRef} type="button" onClick={onClose} aria-label="Fechar central de alertas" className="grid h-11 w-11 place-items-center rounded-xl text-zinc-300"><X size={20}/></button></header>
  {hasActions&&<section aria-label="Ações operacionais">{attention>0&&<h3 className="flex items-center gap-2 text-xs font-semibold text-amber-300"><span className="h-2 w-2 rounded-full bg-amber-400" aria-hidden="true"/>Precisa da sua atenção · {attention}</h3>}<LocationAttentionRow pending={locationPending} onNavigate={onClose}/><OperationalAlertActions scope={scope} projection={projection} reminders={reminders} onNavigate={onClose} extraAttention={locationPending.length}/></section>}
  <LiveHealthContext onNavigate={onClose}/>
  <LigeiroIntelligence onNavigate={onClose}/>
  {hasNotices&&<TodayActivity uid={uid} onOpen={()=>open('/mais/notificacoes?tab=inbox')}/>}
  {!hasActions&&!hasNotices&&<div className="flex flex-col items-center gap-2 rounded-2xl bg-emerald-500/[.04] py-8 text-center"><CheckCircle2 size={36} className="text-emerald-400"/><h3 className="text-base font-black text-zinc-100">Nenhuma ação pendente</h3><p className="px-4 text-xs text-zinc-400">Nenhuma ação pendente ou aviso registrado.</p></div>}
  <button type="button" onClick={()=>open('/mais/notificacoes?tab='+(hasActions?'actions':'inbox'))} className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 border-t border-zinc-800 text-sm font-bold text-sky-300">Abrir central completa<ArrowRight size={16} aria-hidden="true"/></button>
 </div></div>,document.body);
}

export function OperationalAlertActions({scope,projection,reminders,onNavigate,searchable=false,extraAttention=0}:{scope:{routes:Route[];deliveries:Delivery[]};projection:OperationalActionProjection;reminders:DeferredReminders;onNavigate?:()=>void;searchable?:boolean;extraAttention?:number}){
 const router=useRouter();
 const products=useAppStore(s=>s.stockProducts),supplies=useAppStore(s=>s.stockSupplies);
 const awaiting=useMemo(()=>lowProductsAwaitingPosting(products,supplies),[products,supplies]);
 const [query,setQuery]=useState('');
 const plain=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const matches=(value:string)=>!query.trim()||plain(value).includes(plain(query.trim()));
 const rows=projection.visibleActionRows.filter(row=>matches(row.label+' '+row.description));
 const cashChecks=useCashChecks().filter(({signal})=>matches(signal.title+' caixa troco'));
 const low=products.filter(stockBelowConfiguredMinimum),lowStock=low.length;
 const lowNames=low.slice(0,2).map(p=>`${p.name} · ${p.current_quantity.toLocaleString('pt-BR')} ${p.unit}`).join(', ')+(low.length>2?` e mais ${low.length-2}`:'');
 const visibleStock=lowStock>0&&!reminders.stock&&matches('produtos abaixo do mínimo estoque reposição');
 const deferredStock=lowStock>0&&reminders.stock;
 const deferredConsent=Boolean(projection.actionQueues['notice-consent']?.length)&&reminders.consent;
 const deferredCount=Number(deferredStock)+Number(deferredConsent);
 return <div className="divide-y divide-zinc-800/80 [&>*]:py-3 [&>*:first-child]:pt-0">{searchable&&(projection.visibleActionRows.length>5||query)&&<label className="dfl-searchbox"><Search size={16} className="text-zinc-500" aria-hidden="true"/><input aria-label="Buscar avisos" placeholder="Buscar avisos" value={query} onChange={e=>setQuery(e.target.value)} className="min-w-0 flex-1 bg-transparent text-xs text-zinc-100 outline-none"/></label>}{cashChecks.length>0&&<section aria-label="Caixa a conferir">{cashChecks.map(({signal,href})=><LigeiroNote key={signal.id} domain="financeiro" text={`${signal.title}: troco acima do fundo.`} action="Conferir" onAction={()=>{onNavigate?.();router.push(withCurrentOperationalReturnTo(href,true));}}/>)}</section>}{visibleStock&&<section aria-label="Conferência de estoque">
 <div className="flex items-start gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-500/10 text-amber-300"><Package size={19} aria-hidden="true"/></span>
 <div className="min-w-0 flex-1"><p className="text-sm font-bold text-zinc-100">{lowStock} {lowStock===1?'produto abaixo':'produtos abaixo'} do mínimo</p><p className="mt-1 break-words text-xs text-zinc-400">{lowNames}</p>
 <div className="flex flex-wrap items-center gap-x-5"><button type="button" onClick={()=>{onNavigate?.();router.push(withCurrentOperationalReturnTo('/estoque?filter=baixo&review=1',true));}} className="min-h-11 text-xs font-bold text-amber-300">Conferir estoque</button><button type="button" onClick={()=>reminders.defer('stock-low')} className="min-h-11 text-xs font-bold text-zinc-400"><Clock3 size={14} className="mr-1 inline" aria-hidden="true"/>Adiar 1h</button></div></div></div>
 {reminders.stockReturned&&<p className="text-[11px] font-semibold text-amber-300">{reminders.stockReturned}</p>}
 {awaiting.slice(0,3).map(({product,entry})=><button key={product.id} type="button" data-pending-entry="received" onClick={()=>{onNavigate?.();router.push(withCurrentOperationalReturnTo(pendingEntryHref(entry),true));}} className="mt-2 flex min-h-11 w-full items-center gap-2 text-left text-[11px] font-bold text-amber-300"><span className="min-w-0 flex-1">{product.name}: {pendingEntryText(entry,product.unit)}</span><span className="shrink-0 font-black">Lançar</span></button>)}
 </section>}{rows.length>0&&<OperationalCommandCenterView routes={scope.routes} deliveries={scope.deliveries} projection={{...projection,visibleActionRows:rows}} alertsOnly onNavigate={onNavigate} onDeferOptional={()=>reminders.defer('notice-consent')}/>}
 {deferredCount>0&&<details open={!visibleStock&&!projection.visibleActionRows.length} ><summary className="cursor-pointer text-xs font-bold text-zinc-300"><Clock3 size={15} className="mr-2 inline text-zinc-400"/>Adiados neste aparelho · {deferredCount}</summary><p className="mt-2 text-[11px] text-zinc-500">Voltam em até 1 hora ou se os dados mudarem. Nenhuma pendência foi concluída.</p>{deferredStock&&<button type="button" onClick={()=>reminders.restore('stock-low')} className="mt-2 min-h-11 w-full rounded-lg border border-zinc-700 px-2 text-left text-xs font-bold text-amber-200">Reativar alerta de estoque</button>}{deferredConsent&&<button type="button" onClick={()=>reminders.restore('notice-consent')} className="mt-2 min-h-11 w-full rounded-lg border border-zinc-700 px-2 text-left text-xs font-bold text-sky-200">Reativar lembrete de avisos</button>}</details>}
 {!cashChecks.length&&!visibleStock&&!rows.length&&!deferredCount&&!extraAttention&&<div className="text-center text-xs font-bold text-emerald-300">{query.trim()?'Nenhum aviso corresponde à busca.':'Nenhuma ação pendente.'}</div>}
 </div>;
}
