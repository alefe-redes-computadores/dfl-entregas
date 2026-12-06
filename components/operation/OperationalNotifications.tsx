'use client';
import {useEffect,useMemo,useRef} from 'react';
import {Bell,X} from 'lucide-react';
import {useRouter} from 'next/navigation';
import {useAppStore} from '@/store/useAppStore';
import {OperationalCommandCenter} from '@/components/home/OperationalCommandCenter';
import {firstValidTimestamp,saoPauloDateKey} from '@/lib/reports/time';
import {isSyntheticOperationalRoute} from '@/lib/operational-time';
import {isSuperadminUid} from '@/lib/access/roles';
export function OperationalNotifications({onClose}:{onClose:()=>void}){
 const router=useRouter();const routes=useAppStore(s=>s.routes);const deliveries=useAppStore(s=>s.deliveries);const uid=useAppStore(s=>s.user?.uid);
 const closeRef=useRef<HTMLButtonElement>(null);
 useEffect(()=>{closeRef.current?.focus();const handler=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose();};window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler);},[onClose]);
 const scope=useMemo(()=>{const today=saoPauloDateKey(new Date());const selected=routes.filter(r=>{if(isSyntheticOperationalRoute(r.id))return false;const date=firstValidTimestamp(r.created_at,r.started_at,r.departure_time);return r.status==='aberta'||(date&&saoPauloDateKey(date)===today);});const ids=new Set(selected.map(r=>r.id));const known=new Set(routes.map(r=>r.id));return {routes:selected,deliveries:deliveries.filter(d=>{if(d.route_id&&ids.has(d.route_id))return true;const date=firstValidTimestamp(d.created_at,d.createdAt);return (!d.route_id||!known.has(d.route_id))&&date&&saoPauloDateKey(date)===today;})};},[routes,deliveries]);
 if(!isSuperadminUid(uid))return null;
 return <div role="dialog" aria-modal="true" aria-label="Central de alertas operacionais" className="fixed inset-0 z-[70] flex items-end justify-center bg-black/75 p-3 sm:items-center" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><div className="max-h-[85dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-[24px] border border-zinc-800 bg-zinc-950 p-4 shadow-2xl"><header className="mb-4 flex items-center gap-3"><Bell size={22} className="text-sky-300"/><div className="min-w-0 flex-1"><h2 className="text-lg font-black text-zinc-100">Central de alertas</h2><p className="text-xs text-zinc-400">Hoje e rotas abertas · dados da operação</p></div><button ref={closeRef} type="button" onClick={onClose} aria-label="Fechar central de alertas" className="grid h-11 w-11 place-items-center rounded-xl border border-zinc-800 text-zinc-300"><X size={20}/></button></header><OperationalCommandCenter routes={scope.routes} deliveries={scope.deliveries} alertsOnly onNavigate={onClose}/><button type="button" onClick={()=>{onClose();router.push('/mais/notificacoes');}} className="mt-4 min-h-11 w-full rounded-xl border border-zinc-700 text-xs font-bold text-zinc-300">Configurar notificações</button></div></div>;
}
