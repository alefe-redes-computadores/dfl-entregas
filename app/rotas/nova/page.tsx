'use client';
import { withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import { useOperationalDraftGuard } from '@/components/navigation/OperationalDraftGuard';
import { operationalBackTarget } from '@/lib/native/navigation';

import { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Bike, Check, ChevronLeft, ChevronRight, User, Plus, X, Sparkles, GripVertical, Route as RouteIcon, Zap } from 'lucide-react';
import { toast } from '@/lib/operational-toast';
import { dateKey, routeOperationalDateKey,isSyntheticOperationalRoute } from '@/lib/operational-time';
import {suggestNextRouteName,sameRouteSequence,RouteSequenceConflict} from '@/lib/operation/next-route-name';
import {currentOpenShift} from '@/lib/operation/shift-context';
import { useAppStore } from '@/store/useAppStore';
import { parseMoneyDraft } from '@/lib/route-cash-flow';
import { MoneyDraftInput } from '@/components/routes/MoneyDraftInput';
import { useOwnerProfile } from '@/store/useOwnerProfile';
import { TeamMemberPicker } from '@/components/team/TeamMemberPicker';
import { useOperationalDialog } from '@/hooks/useOperationalDialog';
import type { Route, Motoboy, TeamMember } from '@/types';
import { PremiumEmptyState } from '@/components/ui/premium';
import { openRoutesLabel, splitOpenRoutes } from '@/lib/operation/open-routes';

export default function NovaRotaPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnDate = searchParams.get('date') || '';
  const safeReturnTo = operationalBackTarget('/rotas/nova',searchParams.toString()) || '';
  const shiftSettings=useAppStore(s=>s.storeSettings);
  const todayDateKey = currentOpenShift(shiftSettings,new Date())?.date||dateKey(new Date());
  const historicalContext = Boolean(returnDate && returnDate !== todayDateKey);
  const routesReturn = historicalContext
    ? `/rotas?date=${encodeURIComponent(todayDateKey)}`
    : returnDate
      ? `/rotas?date=${encodeURIComponent(returnDate)}`
      : '/rotas';
  const addRoute = useAppStore((state) => state.addRoute);
  const motoboys = useAppStore((state) => state.motoboys);
  const allRoutes = useAppStore((state) => state.routes);
  const allDeliveries = useAppStore((state) => state.deliveries);
  const routeOrderingMode = useAppStore((state) => state.storeSettings.routeOrderingMode === 'smart' ? 'smart' : 'manual');
  const addMotoboy = useAppStore((state) => state.addMotoboy);

  const [name, setName] = useState('');
  const [suggestedName,setSuggestedName]=useState('');
  const manualName=useRef(false);
  const [motoboySelection, setMotoboySelection] = useState<string>('');
  const [changeMoney, setChangeMoney] = useState('');
  const teamMembers=useAppStore(state=>state.teamMembers);
  const user=useAppStore(state=>state.user);
  const profile=useOwnerProfile(state=>state.profile);
  const [assemblyChoice,setAssemblyMember]=useState<TeamMember|null|undefined>(undefined);
  const activeMembers=teamMembers.filter(member=>member.active);
  const suggestedMember=activeMembers.length===1?activeMembers[0]:profile?.uid===user?.uid?activeMembers.find(member=>member.id===profile?.linkedMemberId):undefined;
  const assemblyMember=assemblyChoice===undefined?suggestedMember:assemblyChoice;


  const [isSavingRoute, setIsSavingRoute] = useState(false);
  const routeSubmitLockRef = useRef(false);
  // EN21: rascunho da rota sobrevive a recarga/retorno acidental (somente sessão do aparelho; nunca dados de cliente).
  // Escopo por conta e dia operacional: outra conta ou outro dia nunca herdam o rascunho.
  const draftKey='dfl:route-draft:v2:'+(user?.uid||'anon')+':'+todayDateKey;
  const clearDraft=()=>{try{window.sessionStorage.removeItem(draftKey);window.sessionStorage.removeItem('dfl:route-draft:v1');}catch{/* storage indisponível */}};
  const guard=useOperationalDraftGuard(safeReturnTo||routesReturn,isSavingRoute,{label:'Nova rota não salva',dirty:Boolean(name.trim()||motoboySelection||changeMoney||assemblyChoice!==undefined),onDiscard:()=>{clearDraft();return true;}});
  const restoredKey=useRef('');
  useEffect(()=>{
    if(!user?.uid||restoredKey.current===draftKey)return;restoredKey.current=draftKey;
    try{
      window.sessionStorage.removeItem('dfl:route-draft:v1');
      const raw=window.sessionStorage.getItem(draftKey);if(!raw)return;
      const saved=JSON.parse(raw) as {name?:string;manual?:boolean;motoboy?:string;change?:string};
      const motoboyOk=typeof saved.motoboy==='string'&&useAppStore.getState().motoboys.some(item=>item.id===saved.motoboy&&item.active);
      if(motoboyOk)setMotoboySelection(saved.motoboy as string);
      if(typeof saved.name==='string'&&saved.name){
        if(saved.manual!==false||!motoboyOk){manualName.current=true;setName(saved.name.slice(0,80));}
        else{const suggestion=suggestNextRouteName(routeNames(saved.motoboy as string));manualName.current=false;setName(suggestion);setSuggestedName(suggestion);}
      }
      if(typeof saved.change==='string')setChangeMoney(saved.change.slice(0,20));
    }catch{/* rascunho inválido é ignorado */}
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[draftKey,user?.uid]);
  useEffect(()=>{
    if(restoredKey.current!==draftKey)return;
    try{
      if(!name.trim()&&!motoboySelection&&!changeMoney)window.sessionStorage.removeItem(draftKey);
      else window.sessionStorage.setItem(draftKey,JSON.stringify({name,manual:manualName.current,motoboy:motoboySelection,change:changeMoney}));
    }catch{/* storage indisponível */}
  },[draftKey,name,motoboySelection,changeMoney]);

  // Estados do Modal de Novo Motoboy
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newMotoboyName, setNewMotoboyName] = useState('');
  const [isSavingMotoboy, setIsSavingMotoboy] = useState(false);
  const motoboyPanel = useRef<HTMLDivElement>(null);
  useOperationalDialog(motoboyPanel, () => { if (!isSavingMotoboy) setIsModalOpen(false); }, { enabled: isModalOpen, priority: 400 });

  // Filtra apenas motoboys ativos para exibir na lista
  const activeMotoboys = motoboys.filter(m => m.active);
  const routeNames=(id:string)=>useAppStore.getState().routes.filter(r=>r.motoboy_id===id&&!isSyntheticOperationalRoute(r)&&routeOperationalDateKey(r)===todayDateKey).map(r=>r.name);
  const useSequenceSuggestion=(id:string)=>{
    if(!id)return;
    const suggestion=suggestNextRouteName(routeNames(id));manualName.current=false;setName(suggestion);setSuggestedName(suggestion);
    toast.info('Sequência sugerida: '+suggestion,{id:'next-route-name'});
  };
  const selectMotoboy=(id:string)=>{
    if(id===motoboySelection)return;
    setMotoboySelection(id);
    if(!manualName.current)useSequenceSuggestion(id);
  };

  const handleSaveNewMotoboy = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newMotoboyName.trim();
    if (!trimmed) return;

    // Evitar duplicidade
    const alreadyExists = motoboys.find(m => m.name.toLowerCase() === trimmed.toLowerCase());
    if (alreadyExists) {
      toast.error('Esse motoboy já está cadastrado!');
      return;
    }

    setIsSavingMotoboy(true);
    try {
      const novoMotoboy: Motoboy = {
        id: Date.now().toString(),
        name: trimmed,
        active: true,
        createdAt: new Date().toISOString()
      };

      await addMotoboy(novoMotoboy);
      setMotoboySelection(novoMotoboy.id);
      if(!manualName.current){const suggestion=suggestNextRouteName(routeNames(novoMotoboy.id));setName(suggestion);setSuggestedName(suggestion);}
      toast.success(`${trimmed} cadastrado com sucesso!`);
      toast.warning(`${trimmed} não tem regra de pagamento. Configure em Motoboys antes do primeiro acerto.`);
      setIsModalOpen(false);
      setNewMotoboyName('');
    } catch (error) {
      toast.error('Erro ao salvar motoboy.');
    } finally {
      setIsSavingMotoboy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (routeSubmitLockRef.current) return;

    const selectedMotoboy = motoboys.find((motoboy) => motoboy.id === motoboySelection);
    if (!name.trim() || !selectedMotoboy) {
      toast.error('Preencha o nome da rota e escolha o motoboy.');
      return;
    }

    if(!manualName.current&&suggestedName&&routeNames(selectedMotoboy.id).some(value=>sameRouteSequence(value,name))){
      const next=suggestNextRouteName(routeNames(selectedMotoboy.id));setName(next);setSuggestedName(next);toast.info('Sequência atualizada: '+next,{id:'next-route-name'});return;
    }
    routeSubmitLockRef.current = true;
    setIsSavingRoute(true);
    // Criada a rota, o botão segue travado até a tela sair: um segundo toque criava outra.
    let created = false;
    try {
      const now = new Date().toISOString();
      const novaRota: Route = {
        id: Date.now().toString(),
        name: name.trim(),
        status: 'aberta',
        motoboy_id: selectedMotoboy.id,
        motoboy_name: selectedMotoboy.name,
        ...(assemblyMember?{assembly_member_id:assemblyMember.id,assembly_member_name:assemblyMember.name}:{}),
        ...(useAppStore.getState().user?.uid?{created_by_uid:useAppStore.getState().user?.uid}:{}),
        change_money: parseMoneyDraft(changeMoney),
        drinks_summary: '',
        created_at: now,
        updated_at: now,
      };
      await addRoute(novaRota,{suggestedSequence:!manualName.current&&Boolean(suggestedName)});
      created = true;
      try{window.sessionStorage.removeItem(draftKey);}catch{/* noop */}
      toast.success('Rota criada e pronta para receber entregas.');
      const detailsDate = useAppStore.getState().routes.find(r=>r.id===novaRota.id)?.operational_date||todayDateKey;
      router.replace(
        safeReturnTo || `/rotas/details?id=${novaRota.id}&date=${encodeURIComponent(detailsDate)}`,
      );
    } catch (error) {
      console.error('Erro ao criar rota:', error);
      const message = error instanceof Error ? error.message : '';
      if(error instanceof RouteSequenceConflict){
        setName(error.suggestedName);setSuggestedName(error.suggestedName);manualName.current=false;
        toast.info('Sequência atualizada: '+error.suggestedName,{id:'next-route-name',description:'Outra rota já reservou a sequência anterior. Confira e salve novamente.'});
        return;
      }
      if (message === 'ROUTE_ID_COLLISION') {
        toast.error('Não foi possível criar: identificador de rota repetido. Tente novamente.');
        return;
      }
      toast.error('Não foi possível criar a rota.');
    } finally {
      if (!created) {
        routeSubmitLockRef.current = false;
        setIsSavingRoute(false);
      }
    }
  };

  const riders = activeMotoboys.map(mb => {
    const { all, onDate } = splitOpenRoutes(allRoutes.filter(r => r.motoboy_id === mb.id), todayDateKey);
    const ids = new Set(all.map(r => r.id));
    const stops = allDeliveries.filter(d => ids.has(d.route_id) && !d.completed && !d.operational_dismissed_at).length;
    return { mb, all, stops, load: all.length ? `${openRoutesLabel(onDate.length, all.length - onDate.length)} · ${stops} ${stops === 1 ? 'pedido' : 'pedidos'}` : 'Sem rota aberta' };
  });
  const selectedRider = riders.find(item => item.mb.id === motoboySelection);
  const field = 'h-14 w-full rounded-full border border-zinc-700 bg-transparent px-5 text-zinc-100 placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none';
  const label = 'mb-2 block text-xs font-semibold text-zinc-400';

  return (
    <div data-dfl-unsaved-form={guard.dirty?'true':undefined} className="relative flex flex-col gap-4 animate-in fade-in duration-300">{guard.dialog}
      <header className="flex items-center gap-2">
        <button type="button" onClick={() => guard.requestLeave()} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-zinc-200 active:scale-95" aria-label="Voltar às rotas"><ChevronLeft size={24} /></button>
        <h1 className="min-w-0 flex-1 font-heading text-2xl font-black text-zinc-50">Nova rota</h1>
        <RouteIcon size={22} className="shrink-0 text-sky-300" aria-hidden="true" />
      </header>

      <p className={`flex items-center gap-1.5 text-[11px] font-semibold ${routeOrderingMode==='smart' ? 'text-sky-300':'text-zinc-400'}`}>
        {routeOrderingMode==='smart' ? <Sparkles size={13}/> : <GripVertical size={13}/>}
        Ordenação {routeOrderingMode==='smart'?'inteligente':'manual'} · definida em Loja
      </p>

      {historicalContext && (
        <div className="rounded-2xl bg-amber-500/[.08] px-4 py-3">
          <p className="text-xs font-black text-amber-300">Criação na operação de hoje</p>
          <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">Você veio de uma data histórica. Esta nova rota será criada hoje e, após salvar, o app continuará na operação de hoje.</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <div>
          <label htmlFor="dfl-route-name" className={label}>Nome da rota</label>
          <input id="dfl-route-name" type="text" placeholder="Nome ou identificação" value={name}
            onChange={(e) => {manualName.current=Boolean(e.target.value.trim());setSuggestedName('');setName(e.target.value);}} className={field} required />
          {suggestedName&&<p className="mt-2 flex items-center gap-1.5 text-xs text-sky-300"><Sparkles size={13}/> Sugestão pelo histórico do motoboy neste expediente. Você pode editar.</p>}
          {motoboySelection&&!suggestedName&&<button type="button" onClick={()=>useSequenceSuggestion(motoboySelection)} className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-xs font-bold text-sky-300"><Sparkles size={14}/> Usar próxima sequência</button>}
        </div>

        <div role="group" aria-label="Motoboy">
          <p className={label}>Motoboy</p>
          {riders.length > 0 ? (
            <div className="space-y-2">
              {riders.map(({ mb, all, load }) => { const active = motoboySelection === mb.id; return (
                <button key={mb.id} type="button" onClick={() => selectMotoboy(mb.id)} aria-pressed={active}
                  className={`flex min-h-16 w-full items-center gap-3 rounded-2xl px-4 py-2 text-left active:scale-[.99] ${active ? 'bg-sky-500/10 ring-1 ring-sky-400/50' : 'bg-zinc-900/70'}`}>
                  <Bike size={22} className={'shrink-0 ' + (all.length ? 'text-amber-300' : 'text-emerald-300')} aria-hidden="true" />
                  <span className="min-w-0 flex-1 break-words text-sm font-bold text-zinc-100">{mb.name}<span data-ligeiro-load className="block text-xs font-semibold text-zinc-500">{load}</span></span>
                  {active ? <Check size={20} className="shrink-0 text-sky-300" aria-hidden="true" /> : <ChevronRight size={18} className="shrink-0 text-zinc-500" aria-hidden="true" />}
                </button>); })}
            </div>
          ) : (
            <PremiumEmptyState compact icon={<User size={21}/>} title="Nenhum motoboy ativo" action={<button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/motoboys/novo',true))} className="min-h-11 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 text-xs font-black text-sky-200">Cadastrar motoboy</button>}/>
          )}
          <button type="button" onClick={() => setIsModalOpen(true)} className="mt-1 flex min-h-11 items-center gap-2 text-xs font-bold text-sky-300 active:scale-95"><Plus size={15} />Cadastrar motoboy</button>
        </div>

        {selectedRider && selectedRider.all.length > 0 && (
          <div role="status" className="rounded-2xl bg-amber-500/[.08] p-4">
            <p className="flex items-center gap-2 text-sm font-bold text-amber-300"><Zap size={17} aria-hidden="true" />Ligeiro</p>
            <p className="mt-1 text-xs leading-relaxed text-zinc-300">{selectedRider.mb.name} já tem rota aberta. Confira se ela pode receber novos pedidos antes de criar outra.</p>
            {selectedRider.all.map(route => <button key={route.id} type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/rotas/details?id='+encodeURIComponent(route.id)+'&date='+encodeURIComponent(routeOperationalDateKey(route)||todayDateKey),true))} className="mt-1 flex min-h-11 w-full items-center justify-between gap-2 text-left text-xs font-bold text-sky-300"><span className="break-words">Ver rota {route.name}</span><ChevronRight size={15} className="shrink-0" aria-hidden="true"/></button>)}
          </div>
        )}

        <div>
          <p className={label}>Responsável pela montagem (opcional)</p>
          <TeamMemberPicker title="Quem montou esta rota?" explicitOnly value={assemblyMember?.id} onChange={setAssemblyMember} onClear={()=>setAssemblyMember(null)}/>
        </div>

        <div>
          <p className={label}>Troco inicial (opcional)</p>
          <MoneyDraftInput value={changeMoney} onChange={setChangeMoney} ariaLabel="Dinheiro físico entregue ao motoboy na saída" />
          <p className="mt-1.5 text-[11px] text-zinc-500">Somente o dinheiro entregue ao motoboy na saída.</p>
        </div>

        <button type="submit" disabled={isSavingRoute} className="flex h-14 w-full items-center justify-center rounded-2xl bg-amber-400 font-black text-zinc-950 active:scale-[0.98] disabled:opacity-50">
          {isSavingRoute ? 'Criando rota...' : 'Criar rota'}
        </button>
      </form>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/80 p-3 backdrop-blur-sm sm:items-center sm:justify-center">
          <div ref={motoboyPanel} role="dialog" aria-modal="true" aria-label="Cadastrar motoboy" className="w-full max-w-sm rounded-[28px] border border-zinc-800 bg-zinc-950 p-5 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-black text-violet-400">
                  Equipe
                </p>
                <h2 className="mt-1 font-heading text-lg font-black text-zinc-50">
                  Cadastrar motoboy
                </h2>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-900 text-zinc-500"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveNewMotoboy} className="flex flex-col gap-4">
              <div>
                <label className="text-xs font-bold text-zinc-500">Nome</label>
                <input
                  type="text"
                  value={newMotoboyName}
                  onChange={(e) => setNewMotoboyName(e.target.value)}
                  placeholder="Ex.: João Vitor"
                  autoFocus
                  className="mt-2 h-14 w-full rounded-2xl border border-zinc-800 bg-zinc-900/55 px-4 text-zinc-100 placeholder:text-zinc-700 focus:border-violet-500 focus:outline-none"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={isSavingMotoboy}
                className="h-13 w-full rounded-xl bg-emerald-500 py-3.5 font-black text-zinc-950 active:scale-95 disabled:opacity-50"
              >
                {isSavingMotoboy ? 'Salvando...' : 'Salvar motoboy'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
