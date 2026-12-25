'use client';

import { QuickDriverSheet } from '@/components/motoboys/QuickDriverSheet';
import { useOperationalDraftGuard } from '@/components/navigation/OperationalDraftGuard';
import { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Bike, ChevronLeft, Sparkles, GripVertical, Trash2 } from 'lucide-react';
import { toast } from '@/lib/operational-toast';
import { useAppStore } from '@/store/useAppStore';
import { moneyValueToDraft, parseMoneyDraft } from '@/lib/route-cash-flow';
import type { TeamMember } from '@/types';
import { operationalBackTarget } from '@/lib/native/navigation';
import {dateKey,routeStartedAt} from '@/lib/operational-time';
import { RouteFields, ROUTE_SUBMIT_CLASS } from '@/components/routes/RouteFields';
import {confirmOperationalAction} from '@/lib/operation/operational-confirmation';

export default function EditRoutePage() {
  const router = useRouter();
  const params = useSearchParams();
  const id = params.get('id');
  const date = params.get('date') || '';
  const detailsReturn = operationalBackTarget('/rotas/editar',params.toString()) || (id
    ? `/rotas/details?id=${id}${date ? `&date=${encodeURIComponent(date)}` : ''}`
    : '/rotas');

  const route = useAppStore((state) =>
    state.routes.find((item) => item.id === id),
  );
  const allMotoboys = useAppStore((state) => state.motoboys);
  const motoboys = allMotoboys.filter((item) => item.active);
  const routeOrderingMode=useAppStore(state=>state.storeSettings.routeOrderingMode==='smart'?'smart':'manual');
  const [newDriverOpen,setNewDriverOpen]=useState(false);
  const updateRoute = useAppStore((state) => state.updateRoute);
  const deleteRoute = useAppStore(s=>s.deleteRoute);
  const linkedCount = useAppStore(s=>s.deliveries.filter(d=>d.route_id===id).length);

  const [name, setName] = useState('');
  const [motoboyId, setMotoboyId] = useState('');
  const [change, setChange] = useState('');
  const [saving, setSaving] = useState(false);
  const initializedRoute = useRef<string | null>(null);
  const submitLock=useRef(false);
  const [assemblyMember,setAssemblyMember]=useState<TeamMember|null|undefined>(undefined);
  const guard=useOperationalDraftGuard(detailsReturn,saving,{label:'Rota não salva'});
  const baseline=useRef<string|undefined>(undefined);


  useEffect(() => {
    if (!route || initializedRoute.current === route.id) return;
    initializedRoute.current=route.id;
    baseline.current=route.updated_at;
    setAssemblyMember(undefined);
    setName(route.name);
    setMotoboyId(
      route.motoboy_id ||
        motoboys.find((item) => item.name === route.motoboy_name)?.id ||
        '',
    );
    setChange(route.change_money > 0 ? moneyValueToDraft(route.change_money) : '');
  }, [allMotoboys, route]);

  if (!route) {
    return (
      <div className="flex min-h-[55vh] flex-col items-center justify-center text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-zinc-900 text-zinc-600">
          <Bike size={24} />
        </div>
        <p className="mt-4 font-heading text-lg font-black text-zinc-300">
          Rota não encontrada
        </p>
        <button
          onClick={() => router.replace(detailsReturn,{scroll:false})}
          className="mt-4 rounded-xl bg-zinc-800 px-4 py-3 text-xs font-black text-zinc-300"
        >
          Voltar
        </button>
      </div>
    );
  }

  const deletionReason = route.status==='fechada'||routeStartedAt(route) ? 'Rotas iniciadas ou concluídas fazem parte do histórico.' : linkedCount>0 ? 'Retire ou reatribua os pedidos antes de excluir a rota.' : '';
  const remove = async () => {
    if(submitLock.current||deletionReason)return;
    submitLock.current=true;setSaving(true);
    try {
      if(!await confirmOperationalAction({title:'Excluir rota?',description:'Esta rota vazia será removida permanentemente. Nenhum pedido será excluído. Alterações não salvas serão descartadas.',confirmLabel:'Excluir rota',danger:true}))return;
      const current=useAppStore.getState().routes.find(r=>r.id===route.id);
      if(!current||current.updated_at!==baseline.current)throw new Error('A rota mudou. Reabra a ficha antes de excluir.');
      await deleteRoute(route.id);
      toast.success('Rota excluída.');
      router.replace(date?'/rotas?date='+encodeURIComponent(date):'/rotas',{scroll:false});
    } catch(error){toast.error(error instanceof Error?error.message:'Não foi possível excluir a rota.');}
    finally{submitLock.current=false;setSaving(false);}
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if(submitLock.current)return;
    if(baseline.current!==route.updated_at)return void toast.error('Rota atualizada durante a edição. Reabra a ficha antes de salvar.');

    // Motoboy desativado depois da criação continua válido para a rota existente (sem exigir troca).
    const motoboy = allMotoboys.find((item) => item.id === motoboyId);
    if (!name.trim() || !motoboy) {
      toast.error('Informe o nome e o motoboy.');
      return;
    }

    submitLock.current=true;
    setSaving(true);
    try {
      await updateRoute(route.id, {
        name: name.trim(),
        motoboy_id: motoboy.id,
        motoboy_name: motoboy.name,
        change_money: parseMoneyDraft(change),
        ...(assemblyMember===undefined?{}:assemblyMember?{assembly_member_id:assemblyMember.id,assembly_member_name:assemblyMember.name}:{assembly_member_id:'',assembly_member_name:''}),
      },baseline.current??null);
      toast.success('Rota atualizada.');
      router.replace(detailsReturn,{scroll:false});
    } catch (error) {
      toast.error(error instanceof Error?error.message:'Não foi possível atualizar a rota.');
    } finally {
      submitLock.current=false;
      setSaving(false);
    }
  };

  return (
    <div data-dfl-unsaved-form={guard.dirty?'true':undefined} className="flex flex-col gap-5 pb-28 animate-in fade-in duration-300">{guard.dialog}
      <header className="flex items-center gap-2">
        <button type="button" onClick={() => guard.requestLeave()} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-zinc-200 active:scale-95" aria-label="Voltar à rota"><ChevronLeft size={24} /></button>
        <h1 className="min-w-0 flex-1 break-words font-heading text-2xl font-black leading-tight text-zinc-50">Editar {route.name}</h1>
        <button type="button" aria-label="Excluir rota" title={deletionReason||'Excluir rota vazia'} disabled={saving||Boolean(deletionReason)} onClick={()=>void remove()} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-rose-500/25 bg-rose-500/[.06] text-rose-300 disabled:opacity-40"><Trash2 size={18}/></button>
      </header>
      <p className={`flex items-center gap-1.5 text-[11px] font-semibold ${routeOrderingMode==='smart' ? 'text-sky-300':'text-zinc-400'}`}>{routeOrderingMode==='smart'?<Sparkles size={13}/>:<GripVertical size={13}/>}Ordenação {routeOrderingMode==='smart'?'inteligente':'manual'} · definida em Loja</p>
      {deletionReason&&<p className="rounded-xl border border-zinc-800 px-3 py-2 text-xs text-zinc-400">{deletionReason}</p>}

      <form onChangeCapture={guard.markDirty} onClickCapture={e=>{const t=e.target as HTMLElement;if(t.closest('button[type="button"]'))guard.markDirty();}} onSubmit={save} className="flex flex-col gap-5">
        <RouteFields
          todayKey={dateKey(new Date())}
          currentRouteId={route.id}
          name={name}
          onName={setName}
          motoboys={[...motoboys, ...allMotoboys.filter((item) => !item.active && item.id === motoboyId)]}
          motoboyId={motoboyId}
          onMotoboy={setMotoboyId}
          onAddDriver={()=>setNewDriverOpen(true)}
          assemblyId={assemblyMember===undefined?route.assembly_member_id:assemblyMember?.id}
          assemblyName={assemblyMember===undefined?route.assembly_member_name:undefined}
          onAssembly={setAssemblyMember}
          onClearAssembly={()=>setAssemblyMember(null)}
          change={change}
          onChange={setChange}
        />

        <button type="submit" disabled={saving} className={ROUTE_SUBMIT_CLASS}>
          {saving ? 'Salvando...' : 'Salvar alterações'}
        </button>
      </form>{newDriverOpen&&<QuickDriverSheet onClose={()=>setNewDriverOpen(false)} onCreated={motoboy=>{setMotoboyId(motoboy.id);setNewDriverOpen(false);guard.markDirty();}}/>}
    </div>
  );
}
