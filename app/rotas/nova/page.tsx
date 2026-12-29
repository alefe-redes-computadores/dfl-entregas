'use client';

import { RouteOrderingChoice, type RouteOrderingMode } from '@/components/routes/RouteOrderingChoice';
import { PageHeader } from '@/components/layout/PageHeader';
import { QuickDriverSheet } from '@/components/motoboys/QuickDriverSheet';
import { withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import { useOperationalDraftGuard } from '@/components/navigation/OperationalDraftGuard';
import { operationalBackTarget } from '@/lib/native/navigation';

import { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronRight, Sparkles, Route as RouteIcon, Zap } from 'lucide-react';
import { toast } from '@/lib/operational-toast';
import { dateKey, routeOperationalDateKey,isSyntheticOperationalRoute } from '@/lib/operational-time';
import {LigeiroNote} from '@/components/assistant/LigeiroNote';
import {waitingForRoute} from '@/lib/operation/ligeiro-signals';
import {suggestNextRouteName,sameRouteSequence,RouteSequenceConflict} from '@/lib/operation/next-route-name';
import {currentOpenShift} from '@/lib/operation/shift-context';
import { useAppStore } from '@/store/useAppStore';
import { parseMoneyDraft } from '@/lib/route-cash-flow';
import { useOwnerProfile } from '@/store/useOwnerProfile';
import { useOperationalDialog } from '@/hooks/useOperationalDialog';
import type { Route, Motoboy, TeamMember } from '@/types';
import { splitOpenRoutes } from '@/lib/operation/open-routes';
import { RouteFields, ROUTE_SUBMIT_CLASS } from '@/components/routes/RouteFields';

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
  const customers = useAppStore((state) => state.customers);
  const routeOrderingMode = useAppStore((state) => state.storeSettings.routeOrderingMode === 'smart' ? 'smart' : 'manual');
  const [orderingChoice,setOrderingChoice]=useState<RouteOrderingMode|null>(null);
  const orderingMode=orderingChoice??routeOrderingMode;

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
  const guard=useOperationalDraftGuard(safeReturnTo||routesReturn,isSavingRoute,{label:'Nova rota não salva',dirty:Boolean(name.trim()||motoboySelection||changeMoney||assemblyChoice!==undefined||orderingChoice!==null),onDiscard:()=>{clearDraft();return true;}});
  const restoredKey=useRef('');
  useEffect(()=>{
    if(!user?.uid||restoredKey.current===draftKey)return;restoredKey.current=draftKey;
    try{
      window.sessionStorage.removeItem('dfl:route-draft:v1');
      const raw=window.sessionStorage.getItem(draftKey);if(!raw)return;
      const saved=JSON.parse(raw) as {name?:string;manual?:boolean;motoboy?:string;change?:string;ordering?:string};
      const motoboyOk=typeof saved.motoboy==='string'&&useAppStore.getState().motoboys.some(item=>item.id===saved.motoboy&&item.active);
      if(motoboyOk)setMotoboySelection(saved.motoboy as string);
      if(typeof saved.name==='string'&&saved.name){
        if(saved.manual!==false||!motoboyOk){manualName.current=true;setName(saved.name.slice(0,80));}
        else{const suggestion=suggestNextRouteName(routeNames(saved.motoboy as string));manualName.current=false;setName(suggestion);setSuggestedName(suggestion);}
      }
      if(saved.ordering==='manual'||saved.ordering==='smart')setOrderingChoice(saved.ordering);
      if(typeof saved.change==='string')setChangeMoney(saved.change.slice(0,20));
    }catch{/* rascunho inválido é ignorado */}
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[draftKey,user?.uid]);
  useEffect(()=>{
    if(restoredKey.current!==draftKey)return;
    try{
      if(!name.trim()&&!motoboySelection&&!changeMoney)window.sessionStorage.removeItem(draftKey);
      else window.sessionStorage.setItem(draftKey,JSON.stringify({name,manual:manualName.current,motoboy:motoboySelection,change:changeMoney,ordering:orderingChoice}));
    }catch{/* storage indisponível */}
  },[draftKey,name,motoboySelection,changeMoney,orderingChoice]);

  // Estados do Modal de Novo Motoboy
  const [isModalOpen, setIsModalOpen] = useState(false);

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
        ...(orderingMode!==routeOrderingMode?{ordering_mode:orderingMode}:{}),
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

  const selectedOpen = splitOpenRoutes(allRoutes.filter(r => r.motoboy_id === motoboySelection), todayDateKey).all;
  const selectedRider = activeMotoboys.find(item => item.id === motoboySelection);

  return (
    <div data-dfl-unsaved-form={guard.dirty?'true':undefined} className="relative flex flex-col gap-4 animate-in fade-in duration-300">{guard.dialog}
      <PageHeader title="Nova rota" to="/rotas" backLabel="Voltar às rotas" onBack={() => guard.requestLeave()} globalSearch={false}
        action={<RouteIcon size={22} className="text-sky-300" aria-hidden="true" />}/>


      {historicalContext && (
        <div className="rounded-2xl bg-amber-500/[.08] px-4 py-3">
          <p className="text-xs font-black text-amber-300">Criação na operação de hoje</p>
          <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">Você veio de uma data histórica. Esta nova rota será criada hoje e, após salvar, o app continuará na operação de hoje.</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <RouteFields
          todayKey={todayDateKey}
          name={name}
          onName={value=>{manualName.current=Boolean(value.trim());setSuggestedName('');setName(value);}}
          nameExtra={<>
            {suggestedName&&<p className="mt-2 flex items-center gap-1.5 text-xs text-sky-300"><Sparkles size={13}/> Sugestão pelo histórico do motoboy neste expediente. Você pode editar.</p>}
            {motoboySelection&&!suggestedName&&<button type="button" onClick={()=>useSequenceSuggestion(motoboySelection)} className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-xs font-bold text-sky-300"><Sparkles size={14}/> Usar próxima sequência</button>}
          </>}
          motoboys={activeMotoboys}
          motoboyId={motoboySelection}
          onMotoboy={selectMotoboy}
          onAddDriver={()=>setIsModalOpen(true)}
          emptyAction={<button type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/motoboys/novo',true))} className="min-h-11 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 text-xs font-black text-sky-200">Cadastrar motoboy</button>}
          riderExtra={selectedRider && selectedOpen.length > 0 && (
            <div role="status" className="rounded-2xl bg-amber-500/[.08] p-4">
              <p className="flex items-center gap-2 text-sm font-bold text-amber-300"><Zap size={17} aria-hidden="true" />Ligeiro</p>
              <p className="mt-1 text-xs leading-relaxed text-zinc-300">{selectedRider.name} já tem rota aberta. Confira se ela pode receber novos pedidos antes de criar outra.</p>
              {selectedOpen.map(route => <button key={route.id} type="button" onClick={()=>router.push(withCurrentOperationalReturnTo('/rotas/details?id='+encodeURIComponent(route.id)+'&date='+encodeURIComponent(routeOperationalDateKey(route)||todayDateKey),true))} className="mt-1 flex min-h-11 w-full items-center justify-between gap-2 text-left text-xs font-bold text-sky-300"><span className="break-words">Ver rota {route.name}</span><ChevronRight size={15} className="shrink-0" aria-hidden="true"/></button>)}
            </div>
          )}
          assemblyId={assemblyMember?.id}
          onAssembly={setAssemblyMember}
          onClearAssembly={()=>setAssemblyMember(null)}
          change={changeMoney}
          onChange={setChangeMoney}
        />

        {(()=>{
          // Uma manifestação do Ligeiro por vez: o aviso de rota já aberta tem prioridade.
          if(selectedRider&&selectedOpen.length>0)return null;
          const waiting=waitingForRoute(allDeliveries,d=>customers.find(c=>c.id===d.customer_id)?.neighborhood,Date.now());
          if(!waiting.count)return null;
          return <div data-ligeiro-waiting><LigeiroNote domain="rotas" text={`${waiting.count} ${waiting.count===1?'entrega aguardando':'entregas aguardando'} rota.${waiting.together?` ${waiting.together} no bairro ${waiting.neighborhood}: vale irem juntas.`:''}`}/></div>;
        })()}
        <RouteOrderingChoice value={orderingMode} storeDefault={routeOrderingMode} onChange={setOrderingChoice}/>
        <button type="submit" disabled={isSavingRoute} className={ROUTE_SUBMIT_CLASS}>
          {isSavingRoute ? 'Criando rota...' : 'Criar rota'}
        </button>
      </form>

      {isModalOpen && <QuickDriverSheet onClose={() => setIsModalOpen(false)} onCreated={motoboy => {
        setMotoboySelection(motoboy.id);
        if (!manualName.current) { const suggestion = suggestNextRouteName(routeNames(motoboy.id)); setName(suggestion); setSuggestedName(suggestion); }
        setIsModalOpen(false);
      }}/>}
    </div>
  );
}
