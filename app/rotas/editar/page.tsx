'use client';

import {FieldRequirement} from '@/components/ui/FieldRequirement';
import { useOperationalDraftGuard } from '@/components/navigation/OperationalDraftGuard';
import { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Bike, User, Wallet, Plus, X, Sparkles, GripVertical, Trash2 } from 'lucide-react';
import { toast } from '@/lib/operational-toast';
import { useAppStore } from '@/store/useAppStore';
import { moneyValueToDraft, parseMoneyDraft } from '@/lib/route-cash-flow';
import { MoneyDraftInput } from '@/components/routes/MoneyDraftInput';
import { TeamMemberPicker } from '@/components/team/TeamMemberPicker';
import type { TeamMember } from '@/types';
import { operationalBackTarget } from '@/lib/native/navigation';
import {routeStartedAt} from '@/lib/operational-time';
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
  const addMotoboy=useAppStore(state=>state.addMotoboy);
  const [newDriverOpen,setNewDriverOpen]=useState(false);
  const [newDriverName,setNewDriverName]=useState('');
  const [newDriverBusy,setNewDriverBusy]=useState(false);
  const driverLock=useRef(false);
  const createDriver=async()=>{const name=newDriverName.trim();if(!name||driverLock.current)return;if(allMotoboys.some(m=>m.name.trim().toLocaleLowerCase('pt-BR')===name.toLocaleLowerCase('pt-BR'))){toast.error('Esse motoboy já está cadastrado.');return;}driverLock.current=true;setNewDriverBusy(true);try{const item={id:Date.now().toString(),name,active:true,createdAt:new Date().toISOString()};await addMotoboy(item);setMotoboyId(item.id);setNewDriverName('');setNewDriverOpen(false);guard.markDirty();toast.success('Motoboy cadastrado.');toast.warning(`${name} não tem regra de pagamento. Configure em Motoboys antes do primeiro acerto.`);}catch{toast.error('Não foi possível cadastrar o motoboy.');}finally{driverLock.current=false;setNewDriverBusy(false);}};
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
      <header className="flex items-center gap-3">
        <button
          onClick={() => guard.requestLeave()}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-zinc-800 bg-zinc-900 text-zinc-400 active:scale-95"
          aria-label="Voltar à rota"
        >
          <ArrowLeft size={20} />
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-sky-500">
            Ajustes da rota
          </p>
          <h1 className="break-words font-heading text-xl font-black leading-tight text-zinc-50">
            Editar {route.name}
          </h1><div className="mt-2 flex items-center gap-1 text-[10px] font-bold text-sky-300">{routeOrderingMode==='smart'?<Sparkles size={13}/>:<GripVertical size={13}/>}Ordenação {routeOrderingMode==='smart'?'inteligente':'manual'} · definida em Loja</div>
        </div>
        <button type="button" aria-label="Excluir rota" title={deletionReason||'Excluir rota vazia'} disabled={saving||Boolean(deletionReason)} onClick={()=>void remove()} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-rose-500/25 bg-rose-500/[.06] text-rose-300 disabled:opacity-40"><Trash2 size={18}/></button>
      </header>
      {deletionReason&&<p className="rounded-xl border border-zinc-800 px-3 py-2 text-xs text-zinc-400">{deletionReason}</p>}

      <form onChangeCapture={guard.markDirty} onClickCapture={e=>{const t=e.target as HTMLElement;if(t.closest('button[type="button"]'))guard.markDirty();}} onSubmit={save} className="flex flex-col gap-5">
        <section className="rounded-[24px] border border-zinc-800 bg-zinc-900/45 p-4">
          <div className="mb-4">
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-sky-500">
              01 · Identificação
            </p>
            <p className="mt-1 text-sm font-black text-zinc-200">
              Nome da rota
            </p>
          </div>

          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="h-14 w-full rounded-2xl border border-zinc-800 bg-zinc-950/45 px-4 text-zinc-100 outline-none focus:border-sky-500"
          />
        </section>

        <section className="rounded-[24px] border border-zinc-800 bg-zinc-900/45 p-4">
          <div className="mb-4">
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-violet-400">
              02 · Responsável
            </p>
            <p className="mt-1 text-sm font-black text-zinc-200">
              Motoboy da rota
            </p>
          </div>

          <div className="grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-2">
            {[...motoboys, ...allMotoboys.filter((item) => !item.active && item.id === motoboyId)].map((motoboy) => (
              <button
                type="button"
                key={motoboy.id}
                onClick={() => setMotoboyId(motoboy.id)}
                className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-black ${
                  motoboyId === motoboy.id
                    ? 'border-violet-500/50 bg-violet-500/10 text-violet-400'
                    : 'border-zinc-800 bg-zinc-950/35 text-zinc-500'
                }`}
              >
                <User size={15} />
                <span className="min-w-0 break-words text-left leading-tight">{motoboy.name}</span>
              </button>
            ))}
          </div><button type="button" onClick={()=>setNewDriverOpen(true)} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-violet-500/25 text-xs font-bold text-violet-300"><Plus size={16}/>Cadastrar motoboy</button>
        </section>

        <section className="rounded-[24px] border border-zinc-800 bg-zinc-900/45 p-4"><h2 className="mb-2 text-sm font-black text-zinc-200">Montagem da rota · opcional</h2><p className="mb-3 text-xs text-zinc-400">Preserve ou altere quem organizou os pedidos, independentemente do motoboy.</p><TeamMemberPicker title="Quem montou esta rota?" explicitOnly value={assemblyMember===undefined?route.assembly_member_id:assemblyMember?.id} historicalName={assemblyMember===undefined?route.assembly_member_name:undefined} onChange={setAssemblyMember} onClear={()=>setAssemblyMember(null)}/></section>
        <section className="rounded-[24px] border border-zinc-800 bg-zinc-900/45 p-4">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400">
              <Wallet size={17} />
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-emerald-400">
                03 · Caixa da rota
              </p>
              <p className="mt-0.5 text-sm font-black text-zinc-200">
                Troco inicial
              </p>
            </div>
          </div>

          <MoneyDraftInput value={change} onChange={setChange} ariaLabel="Dinheiro físico entregue ao motoboy na saída" />
          <p className="mt-2 text-[10px] leading-relaxed text-zinc-600">Valor físico colocado na bag. Não é o “troco para” informado pelo cliente.</p>
        </section>

        <button
          disabled={saving}
          className="h-14 w-full rounded-2xl bg-sky-500 font-black text-zinc-950 disabled:opacity-50"
        >
          {saving ? 'Salvando...' : 'Salvar alterações'}
        </button>
      </form>{newDriverOpen&&<div role="dialog" aria-modal="true" aria-label="Cadastrar motoboy" onClick={()=>{if(!newDriverBusy)setNewDriverOpen(false)}} className="fixed inset-0 z-[180] flex items-end justify-center bg-black/80 p-3 backdrop-blur-sm"><section onClick={e=>e.stopPropagation()} className="w-full max-w-md space-y-4 rounded-3xl border border-zinc-800 bg-zinc-950 p-5"><div className="flex items-center justify-between"><h2 className="text-lg font-black text-zinc-100">Cadastrar motoboy</h2><button type="button" aria-label="Fechar" disabled={newDriverBusy} onClick={()=>setNewDriverOpen(false)} className="grid h-10 w-10 place-items-center rounded-xl bg-zinc-900"><X size={18}/></button></div><label className="block text-xs text-zinc-400">Nome<input autoFocus required aria-describedby="driver-required" value={newDriverName} onChange={e=>setNewDriverName(e.target.value)} className="mt-2 min-h-12 w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-sm text-zinc-100"/></label><FieldRequirement id="driver-required" length={newDriverName.trim().length} min={1} label="Informe o nome do motoboy para salvar."/><button type="button" disabled={newDriverBusy||!newDriverName.trim()} onClick={()=>void createDriver()} className="min-h-12 w-full rounded-xl bg-violet-500 text-sm font-black text-white disabled:opacity-50">{newDriverBusy?'Salvando…':'Salvar motoboy'}</button></section></div>}
    </div>
  );
}
