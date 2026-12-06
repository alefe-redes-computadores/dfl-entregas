'use client';
import {useEffect,useMemo,useRef} from 'react';
import {createPortal} from 'react-dom';
import {Bell,X} from 'lucide-react';
import {useRouter} from 'next/navigation';
import {useAppStore} from '@/store/useAppStore';
import {OperationalCommandCenterView,useOperationalActionProjection,type OperationalActionProjection} from '@/components/home/OperationalCommandCenter';
import {firstValidTimestamp,saoPauloDateKey} from '@/lib/reports/time';
import {isSyntheticOperationalRoute,routeOperationalDateKey} from '@/lib/operational-time';
import {isSuperadminUid} from '@/lib/access/roles';
import type {Delivery,Route} from '@/types';

function useAlertScope(){
 const routes=useAppStore(s=>s.routes);const deliveries=useAppStore(s=>s.deliveries);
 const today=saoPauloDateKey(new Date());
 return useMemo(()=>{const selected=routes.filter(r=>!isSyntheticOperationalRoute(r.id)&&(r.status==='aberta'||routeOperationalDateKey(r)===today));const ids=new Set(selected.map(r=>r.id));const known=new Set(routes.map(r=>r.id));return {routes:selected,deliveries:deliveries.filter(d=>{if(d.route_id&&ids.has(d.route_id))return true;const date=firstValidTimestamp(d.created_at,d.createdAt);return (!d.route_id||!known.has(d.route_id))&&Boolean(date&&saoPauloDateKey(date)===today);})};},[routes,deliveries,today]);
}
export function OperationalAlertBell({open,onOpen,onClose}:{open:boolean;onOpen:()=>void;onClose:()=>void}){
 const uid=useAppStore(s=>s.user?.uid);
 const scope=useAlertScope();
 const projection=useOperationalActionProjection(scope.routes,scope.deliveries,true);
 const count=projection.visibleActionRows.length;
 const critical=projection.visibleActionRows.some(row=>row.tone==='red');
 const attention=projection.visibleActionRows.some(row=>row.tone==='amber');
 if(!isSuperadminUid(uid))return null;
 return <><button type="button" aria-label="Abrir central de alertas" aria-haspopup="dialog" aria-expanded={open} title={count?count+' frentes de atenção':'Sem pendências'} onClick={onOpen} className="relative grid h-10 w-10 place-items-center rounded-xl border border-sky-500/25 bg-sky-500/[.08] text-sky-300"><Bell size={18}/>{count>0&&<span data-dfl-alert-count={count} aria-label={count+' frentes de atenção'} className={`absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full border-2 border-zinc-950 px-0.5 text-[10px] font-black tabular-nums ${critical?'bg-red-500 text-white':attention?'bg-amber-400 text-zinc-950':'bg-sky-400 text-zinc-950'}`}>{count>99?'99+':count}</span>}</button>{open&&<OperationalNotifications onClose={onClose} scope={scope} projection={projection}/>}</>;
}
export function OperationalNotifications({onClose,scope,projection}:{onClose:()=>void;scope:{routes:Route[];deliveries:Delivery[]};projection:OperationalActionProjection}){
 const router=useRouter();const uid=useAppStore(s=>s.user?.uid);const closeRef=useRef<HTMLButtonElement>(null);
 const closeRefFn=useRef(onClose);closeRefFn.current=onClose;
 useEffect(()=>{const previous=document.activeElement as HTMLElement|null;closeRef.current?.focus();const handler=(e:KeyboardEvent)=>{if(e.key==='Escape')closeRefFn.current();};window.addEventListener('keydown',handler);return()=>{window.removeEventListener('keydown',handler);previous?.focus();};},[]);
 if(!isSuperadminUid(uid))return null;
 return createPortal(<div role="dialog" aria-modal="true" aria-label="Central de alertas operacionais" className="fixed inset-0 z-[170] flex items-end justify-center bg-black/75 p-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:items-center" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><div className="max-h-[85dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-[24px] border border-zinc-800 bg-zinc-950 p-4 shadow-2xl"><header className="mb-4 flex items-center gap-3"><Bell size={22} className="text-sky-300"/><div className="min-w-0 flex-1"><h2 className="text-lg font-black text-zinc-100">Central de alertas</h2><p className="text-xs text-zinc-400">Hoje e rotas abertas · pendências da operação</p></div><button ref={closeRef} type="button" onClick={onClose} aria-label="Fechar central de alertas" className="grid h-11 w-11 place-items-center rounded-xl border border-zinc-800 text-zinc-300"><X size={20}/></button></header><OperationalCommandCenterView routes={scope.routes} deliveries={scope.deliveries} projection={projection} alertsOnly onNavigate={onClose}/><button type="button" onClick={()=>{onClose();router.push('/mais/notificacoes');}} className="mt-4 min-h-11 w-full rounded-xl border border-zinc-700 text-xs font-bold text-zinc-300">Configurar notificações</button></div></div>,document.body);
}
