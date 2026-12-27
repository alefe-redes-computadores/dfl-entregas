// app/clientes/duplicados/page.tsx
'use client';
import {strongCustomerPairs} from '@/lib/customer-identity-360';
import {customerIdentityRequest,type IdentityHistory} from '@/lib/integration/client/customerIdentity';
import { confirmOperationalAction } from '@/lib/operation/operational-confirmation';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  ChevronLeft,
  GitMerge,
  MapPin,
  PackageOpen,
  Phone,
  ShieldCheck,
  UsersRound,
} from 'lucide-react';
import { toast } from '@/lib/operational-toast';
import { useAppStore } from '@/store/useAppStore';
import { customerDuplicateCandidates } from '@/lib/customer-duplicates';
import { customerDuplicateGroups, directDuplicateEvidence, customerUnverifiedNameGroups } from '@/lib/customer-duplicate-groups';
import { customerAddresses, customerPhones } from '@/lib/customer-contact-book';
import type { Customer } from '@/types';
import { customerReviewCases, reviewQueue } from '@/lib/customer-review-cases';
import { activeCustomer } from '@/lib/customer-identity-360';
import { CustomerReviewCard } from '@/components/customers/CustomerReviewCard';

const address = (customer: Customer) =>
  customer.address || customer.neighborhood || 'Sem endereço';

export default function CustomerDuplicatesPage() {
  const router = useRouter();
  const customers = useAppStore((state) => state.customers);
  const deliveries = useAppStore((state) => state.deliveries);
  const uid=useAppStore(s=>s.user?.uid);
  const [dismissed,setDismissed]=useState<string[]>([]);
  const [selectedGroups,setSelectedGroups]=useState<string[]>([]);
  const [reviewOpen,setReviewOpen]=useState<string|null>(null);
  const storageKey='dfl:duplicate-review:v1:'+(uid||'');
  const [history,setHistory]=useState<IdentityHistory[]>([]);
  const [historyError,setHistoryError]=useState(false);
  const refreshHistory=async()=>{try{const result=await customerIdentityRequest({action:'history'});setHistory(result.history||[]);setDismissed(old=>{const next=[...new Set([...old,...(result.dismissed||[])])];try{if(uid)localStorage.setItem(storageKey,JSON.stringify(next));}catch{/* sem storage */}return next;});setHistoryError(false);}catch{setHistoryError(true);}};
  useEffect(()=>{if(uid)void refreshHistory();},[uid]);
  useEffect(()=>{try{setDismissed(uid?JSON.parse(localStorage.getItem(storageKey)||'[]'):[]);}catch{setDismissed([]);}setSelectedGroups([]);},[uid,storageKey]);
  const dismissGroups=async(keys:string[])=>{if(!uid||!keys.length)return;if(!await confirmOperationalAction({title:'Marcar como pessoas diferentes?',description:'As sugestões selecionadas serão ocultadas nos seus dispositivos. Nenhum cadastro, endereço ou pedido será excluído.',confirmLabel:'Não são duplicados'}))return;const next=Array.from(new Set([...dismissed,...keys]));try{await customerIdentityRequest({action:'dismiss',keys});localStorage.setItem(storageKey,JSON.stringify(next));setDismissed(next);setSelectedGroups([]);toast.success('Revisão registrada.');}catch{toast.error('Não foi possível salvar a revisão.');}};
  const mergeCustomers = useAppStore((state) => state.mergeCustomers);
  const [busy, setBusy] = useState<string | null>(null);
  const mergeInFlight = useRef(false);
  const [visibleCount, setVisibleCount] = useState(30);
  const [visibleGroups, setVisibleGroups] = useState(12);
  const [primaryByGroup, setPrimaryByGroup] = useState<Record<string,string>>({});
  const [search, setSearch] = useState('');
  const [showAll,setShowAll]=useState(false);
  const [postponed,setPostponed]=useState<string[]>([]);
  const cases=useMemo(()=>reviewQueue(customerReviewCases(customers,deliveries,dismissed),postponed),[customers,deliveries,dismissed,postponed]);
  const current=cases[0];
  // A posição acompanha quantos casos já foram deixados para depois nesta visita.
  const position=cases.length?(postponed.filter(key=>cases.some(item=>item.key===key)).length%cases.length)+1:0;
  const [pendingMerge, setPendingMerge] = useState<{
    source: Customer;
    target: Customer;
    key: string;
  } | null>(null);

  const allCandidates = useMemo(
    () => customerDuplicateCandidates(customers.filter(activeCustomer), deliveries),
    [customers, deliveries],
  );
  const groupsCount = useMemo(() => new Set(allCandidates.map(candidate =>
    candidate.left.name.replace(/\s*\(\d+\)\s*$/, '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
  )).size, [allCandidates]);
  const candidates = useMemo(() => {
    const term = search.trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    if (!term) return allCandidates;
    return allCandidates.filter(candidate =>
      [candidate.left.name,candidate.right.name,candidate.left.phone,candidate.right.phone,
       candidate.left.address,candidate.right.address]
        .some(value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(term))
    );
  }, [allCandidates, search]);

  const allGroups = useMemo(()=>customerDuplicateGroups(allCandidates),[allCandidates]);
  const unverifiedGroups = useMemo(()=>customerUnverifiedNameGroups(customers.filter(activeCustomer),allCandidates),[customers,allCandidates]);
  const nothingToReview = allGroups.length===0 && unverifiedGroups.length===0 && candidates.length===0 && !search.trim();
  const filteredUnverified = useMemo(()=>{
    const term=search.trim().normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
    return unverifiedGroups.filter(group=>!dismissed.includes('address:'+group.members.map(c=>c.id).sort().join('|'))&&(!term || group.members.some(c=>
      [c.name,c.phone,c.address].some(value=>String(value||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().includes(term)))));
  },[unverifiedGroups,search,dismissed]);
  const filteredGroups = useMemo(()=>{
    const term=search.trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    const visible=allGroups.filter(group=>!dismissed.includes('identity:'+group.key));
    if(!term)return visible;
    return visible.filter(group=>group.members.some(row=>[
      row.customer.name,row.customer.phone,row.customer.address,
      ...customerPhones(row.customer).map(item=>item.number),
      ...customerAddresses(row.customer).map(item=>item.address),
    ].some(value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(term))));
  },[allGroups,search,dismissed]);

  const strongPairs=useMemo(()=>strongCustomerPairs(customers).filter(pair=>filteredGroups.some(g=>g.members.some(r=>r.customer.id===pair.source.id)&&g.members.some(r=>r.customer.id===pair.target.id))),[customers,filteredGroups]);
  const consolidateStrong=async()=>{if(mergeInFlight.current||!strongPairs.length)return;if(!await confirmOperationalAction({title:'Confirmar correspondências de identidade?',description:'Nome, telefone informado e endereço concordantes. Confirme que são as mesmas pessoas; telefone válido não comprova titularidade. Pedidos ativos e vínculos externos são bloqueados. O histórico permite desfazer.',confirmLabel:'Consolidar',danger:true}))return;if(mergeInFlight.current)return;mergeInFlight.current=true;setBusy('identity-auto');let done=0,blocked=0;try{for(const pair of strongPairs.slice(0,20)){try{await customerIdentityRequest({action:'merge',sourceId:pair.source.id,targetId:pair.target.id,automatic:true});done++;}catch{blocked++;}}await useAppStore.getState().initData();await refreshHistory();toast.info(done+' '+(done===1?'cadastro':'cadastros')+' consolidados · '+blocked+' para revisão.');}finally{mergeInFlight.current=false;setBusy(null);}};
  const undoIdentity=async(id:string)=>{if(mergeInFlight.current)return;if(!await confirmOperationalAction({title:'Desfazer unificação?',description:'Os registros originais serão restaurados somente se não houver alterações posteriores conflitantes.',confirmLabel:'Desfazer',danger:true}))return;if(mergeInFlight.current)return;mergeInFlight.current=true;setBusy(id);try{await customerIdentityRequest({action:'undo',id});await useAppStore.getState().initData();await refreshHistory();toast.success('Cadastros restaurados.');}catch(error){toast.error(error instanceof Error?error.message:'Não foi possível desfazer.');}finally{mergeInFlight.current=false;setBusy(null);}};
  const requestMerge = (
    source: Customer,
    target: Customer,
    key: string,
  ) => {
    setPendingMerge({ source, target, key });
  };

  const mergeDirectGroup = async (group: ReturnType<typeof customerDuplicateGroups>[number], target: Customer) => {
    if (mergeInFlight.current) return;
    const sources=group.members.filter(row=>row.customer.id!==target.id && Boolean(directDuplicateEvidence(group,target.id,row.customer.id)));
    if (sources.length < 2 || sources.length!==group.members.length-1) return;
    if (!(await confirmOperationalAction({title:'Consolidar cadastros?',description:`Consolidar ${sources.length} ${sources.length===1?'cadastro':'cadastros'} em ${target.name}? Os cadastros têm nome e telefone informado em comum. Confirme a identidade de cada pessoa e verifique os endereços.`,confirmLabel:'Consolidar cadastros',danger:true})))return;
    if(mergeInFlight.current)return;
    mergeInFlight.current=true; setBusy(group.key);
    let moved=0,completed=0;
    try {
      for (const row of sources) {
        const result=await mergeCustomers(row.customer.id,target.id);
        moved+=result.deliveriesMoved; completed++;
      }
      await refreshHistory();
      toast.success(`${completed} ${completed===1?'cadastro unificado':'cadastros unificados'}.`,{description:`${moved} ${moved===1?'entrega transferida':'entregas transferidas'}, sem apagar endereços.`});
    }catch(error){toast.error(`Unificação parcial: ${completed}/${sources.length}.`,{description:error instanceof Error?error.message:'Revise o grupo; já unificados permanecem salvos.'});}
    finally { mergeInFlight.current=false; setBusy(null); }
  };

  const confirmMerge = async () => {
    if (!pendingMerge || mergeInFlight.current) return;
    mergeInFlight.current = true;
    const { source, target, key } = pendingMerge;
    setBusy(key);

    try {
      const result = await mergeCustomers(source.id, target.id);
      setPendingMerge(null);
      await refreshHistory();
      toast.success('Clientes unificados com segurança.', {
        description: `${result.deliveriesMoved} ${result.deliveriesMoved===1?'entrega transferida':'entregas transferidas'}.`,
      });
    } catch (error) {
      toast.error('Não foi possível unificar os clientes.', {
        description:
          error instanceof Error ? error.message : 'Tente novamente.',
      });
    } finally {
      mergeInFlight.current = false;
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-5 pb-28">
      <header className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => router.replace('/clientes')}
          className="flex h-10 w-10 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900 text-zinc-300"
        >
          <ChevronLeft size={20} />
        </button>
        <div>
          <h1 className="font-heading text-xl font-bold text-zinc-50">
            Revisar cadastros
          </h1>
        </div>
      </header>

      {!showAll&&current&&<CustomerReviewCard item={current} position={position} total={cases.length}
        onShowAll={()=>setShowAll(true)}
        onReview={()=>{setShowAll(true);setSearch(current.name);setReviewOpen(current.key.slice('identity:'.length));}}
        onDifferent={()=>void dismissGroups([current.key])}
        onLater={()=>setPostponed(old=>[...old.filter(key=>key!==current.key),current.key])}
        onIdentify={id=>router.push('/clientes/editar?id='+encodeURIComponent(id))}/>}
      {showAll&&cases.length>0&&<button type="button" onClick={()=>{setShowAll(false);setSearch('');setReviewOpen(null);}} className="min-h-11 self-start text-xs font-semibold text-violet-300">Voltar ao caso em revisão</button>}
      {(showAll||!current)&&<section className="rounded-[24px] border border-emerald-500/20 bg-emerald-500/[.06] p-4">
        <div className="flex gap-3">
          <ShieldCheck className="mt-0.5 shrink-0 text-emerald-400" size={20} />
          <div>
            <p className="text-sm font-black text-zinc-100">
              Identidade segura e reversível
            </p>
            <p className="mt-1 text-xs leading-relaxed text-zinc-500">
              Nome, telefone informado e endereço coincidentes são evidências para revisão, não confirmação de titularidade. Homônimos são pessoas distintas até confirmação. Pedidos ativos e vínculos externos são protegidos; cada unificação fica no histórico.
            </p>
          </div>
        </div>
      </section>}

      {showAll&&strongPairs.length>0&&<button type="button" disabled={Boolean(busy)} onClick={()=>void consolidateStrong()} className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs font-black text-emerald-200"><GitMerge size={17}/> Revisar correspondências · {Math.min(strongPairs.length,20)}</button>}
      {(history.length>0||historyError)&&<details className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-3"><summary className="min-h-10 cursor-pointer text-xs font-bold text-zinc-200">Histórico de unificações · {history.length}</summary>{historyError&&<button type="button" className="text-xs text-amber-300" onClick={()=>void refreshHistory()}>Não foi possível consultar. Tentar novamente</button>}{history.map(h=><div key={h.id} className="mt-2 rounded-xl border border-zinc-800 p-3"><p className="text-xs font-bold text-zinc-200">{h.sourceName} → {h.targetName}</p><p className="mt-1 text-[10px] text-zinc-500">{h.deliveriesMoved} {h.deliveriesMoved===1?'pedido':'pedidos'} · {new Date(h.at).toLocaleDateString('pt-BR')} · {h.status==='merged'?'Unificado':'Desfeito'}</p>{h.status==='merged'&&<button type="button" disabled={Boolean(busy)} onClick={()=>void undoIdentity(h.id)} className="mt-2 min-h-10 rounded-lg border border-amber-500/25 px-3 text-xs font-bold text-amber-300">Desfazer unificação</button>}</div>)}</details>}
      {nothingToReview&&<div role="status" className="flex flex-col items-center gap-1.5 rounded-2xl border border-zinc-800 bg-zinc-900/40 px-6 py-9 text-center"><span className="grid h-12 w-12 place-items-center rounded-full bg-emerald-500/10 text-emerald-300"><ShieldCheck size={24}/></span><p className="mt-1 text-sm font-black text-zinc-100">Nenhum possível duplicado</p><p className="text-xs text-zinc-500">Quando surgirem cadastros parecidos, eles aparecem aqui para revisão. Nada é unificado sem confirmação.</p></div>}
      {!nothingToReview&&showAll&&<>
      <div className="rounded-[18px] border border-zinc-800 bg-zinc-900/35 p-3">
        <label htmlFor="r299-customer-duplicate-search" className="mb-2 block text-xs font-bold text-zinc-300">Encontrar grupo por nome, telefone ou endereço</label>
        <input id="r299-customer-duplicate-search" type="search" value={search}
          onChange={event => {setSearch(event.target.value);setVisibleCount(30);}}
          placeholder="Ex.: Claudio, rua ou telefone"
          className="h-12 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100 outline-none focus:border-amber-400" />
        <p className="mt-2 text-[11px] text-zinc-500">{groupsCount} {groupsCount===1?'nome':'nomes'} com pares confirmados · {allGroups.length} {allGroups.length===1?'grupo':'grupos'} verificáveis · {unverifiedGroups.length} {unverifiedGroups.length===1?'grupo pendente':'grupos pendentes'} de confirmação. Revise as evidências antes de confirmar.</p>
      </div>
      <div className="flex items-center justify-between px-1">
        <p className="text-xs font-bold text-zinc-500">
          {filteredGroups.length+filteredUnverified.length} {(filteredGroups.length+filteredUnverified.length)===1?'grupo':'grupos'} para revisar
        </p>
        <UsersRound size={17} className="text-zinc-600" />
      </div>
      </>}

      {selectedGroups.length>0&&<button type="button" onClick={()=>void dismissGroups(selectedGroups)} className="min-h-11 w-full rounded-xl border border-sky-500/30 bg-sky-500/10 text-xs font-black text-sky-200">Não são duplicados · {selectedGroups.length} selecionados</button>}
      {showAll&&<div className="space-y-3">
        {filteredGroups.slice(0,visibleGroups).map(group=>{
          const reviewKey='identity:'+group.key;
          const chosen=group.members.find(row=>row.customer.id===primaryByGroup[group.key])||group.members[0];
          return <section key={group.key} className="rounded-[24px] border border-amber-500/20 bg-zinc-900/55 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div><p className="text-[10px] font-black text-amber-400">Grupo para revisão</p><h2 className="mt-1 text-base font-black text-zinc-100">{group.name}</h2><p className="mt-1 text-[11px] text-zinc-500">{group.members.length} {group.members.length===1?'cadastro':'cadastros'} · {group.totalOrders} {group.totalOrders===1?'pedido vinculado':'pedidos vinculados'}</p></div>
              <label className="flex items-center gap-2 text-xs text-zinc-400"><input type="checkbox" checked={selectedGroups.includes(reviewKey)} onChange={e=>setSelectedGroups(old=>e.target.checked?[...old,reviewKey]:old.filter(k=>k!==reviewKey))}/> Selecionar</label>
            </div>
            <div className="mt-3 flex gap-2"><button type="button" onClick={()=>setReviewOpen(reviewOpen===group.key?null:group.key)} className="min-h-11 flex-1 rounded-xl bg-amber-500/10 text-xs font-black text-amber-200">{reviewOpen===group.key?'Recolher':'Comparar cadastros'}</button><button type="button" onClick={()=>void dismissGroups([reviewKey])} className="min-h-11 rounded-xl border border-zinc-700 px-3 text-xs text-zinc-300">Não são duplicados</button></div>
            {reviewOpen===group.key&&<><p className="mt-3 text-[11px] leading-relaxed text-zinc-400">Um grupo pode ter vários destinos. Mesclagem em lote somente com correspondência direta de nome e telefone informado para cada par e confirmação de identidade. O cadastro principal mantém seus destinos.</p>
            {group.members.length>2 && group.members.every(row=>row.customer.id===chosen.customer.id || Boolean(directDuplicateEvidence(group,chosen.customer.id,row.customer.id))) && <button type="button" disabled={Boolean(busy)} onClick={()=>void mergeDirectGroup(group,chosen.customer)} className="mt-3 min-h-11 w-full rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 text-xs font-black text-emerald-200 disabled:opacity-40">Revisar {group.members.length-1} correspondências</button>}
            <div className="mt-3 space-y-2">
              {group.members.map(row=>{
                const selected=row.customer.id===chosen.customer.id;
                const evidence=selected?undefined:directDuplicateEvidence(group,chosen.customer.id,row.customer.id);
                return <div key={row.customer.id} className={`rounded-2xl border p-3 ${selected?'border-emerald-500/40 bg-emerald-500/[.06]':'border-zinc-800 bg-zinc-950/50'}`}>
                  <button type="button" disabled={Boolean(busy)} onClick={()=>setPrimaryByGroup(old=>({...old,[group.key]:row.customer.id}))} aria-pressed={selected} className="flex min-h-10 w-full items-center gap-2 text-left">
                    <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border text-xs ${selected?'border-emerald-400 text-emerald-400':'border-zinc-600 text-zinc-600'}`}>{selected?'●':''}</span>
                    <span className="min-w-0 flex-1"><strong className="block truncate text-sm text-zinc-100">{row.customer.name}</strong><small className="text-[10px] text-zinc-500">{row.orderCount} {row.orderCount===1?'pedido':'pedidos'} · {customerAddresses(row.customer).length} {(customerAddresses(row.customer).length)===1?'endereço':'endereços'} · {customerPhones(row.customer).length} {(customerPhones(row.customer).length)===1?'telefone':'telefones'}</small></span>
                    {selected&&<span className="text-[10px] font-black text-emerald-400">PRINCIPAL</span>}
                  </button>
                  <p className="mt-1 truncate text-[11px] text-zinc-500">{row.customer.address||'Endereço não informado'}</p>
                  {!selected&&(evidence ? <button type="button" disabled={Boolean(busy)} onClick={()=>requestMerge(row.customer,chosen.customer,`${row.customer.id}:${chosen.customer.id}`)} className="mt-2 flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 text-[11px] font-black text-amber-200 disabled:opacity-40"><GitMerge size={14}/>Incorporar ao principal · {evidence.score}%</button> :
                    <p className="mt-2 text-[10px] text-amber-400">Sem prova direta com o principal. Não mesclar por encadeamento: revise o par individualmente.</p>)}
                </div>;
              })}
            </div></>}
          </section>;
        })}
        {filteredGroups.length>visibleGroups&&<button type="button" className="min-h-12 w-full rounded-xl border border-zinc-700 bg-zinc-900 text-xs font-bold text-zinc-200" onClick={()=>setVisibleGroups(v=>v+12)}>Mostrar mais grupos · {filteredGroups.length-visibleGroups} restantes</button>}
      </div>}

      {showAll&&filteredUnverified.length>0&&<details className="rounded-[24px] border border-sky-500/20 bg-zinc-900/30 p-3">
        <summary className="min-h-11 cursor-pointer py-3 text-xs font-black text-sky-300">Mesmo nome e endereço · conferir identidade · {filteredUnverified.length} {filteredUnverified.length===1?'grupo':'grupos'}</summary>
        <p className="mb-3 text-[11px] leading-relaxed text-zinc-400">Estes cadastros compartilham endereço completo, mas ainda precisam de identidade confirmada. Compare os dados; não faremos fusão automática.</p>
        {filteredUnverified.slice(0,30).map(group=>{const key='address:'+group.members.map(c=>c.id).sort().join('|');return <div key={key} className="mb-3 rounded-xl border border-zinc-800 p-3"><div className="flex items-center gap-2"><p className="flex-1 text-sm font-black text-zinc-200">{group.name} · {group.members.length}</p><label className="text-xs text-zinc-400"><input type="checkbox" checked={selectedGroups.includes(key)} onChange={e=>setSelectedGroups(old=>e.target.checked?[...old,key]:old.filter(k=>k!==key))}/> Selecionar</label></div><div className="mt-2 flex gap-2"><button type="button" onClick={()=>setReviewOpen(reviewOpen===key?null:key)} className="min-h-10 flex-1 rounded-xl bg-sky-500/10 text-xs text-sky-200">Comparar cadastros</button><button type="button" onClick={()=>void dismissGroups([key])} className="min-h-10 rounded-xl border border-zinc-700 px-2 text-xs text-zinc-400">Não são duplicados</button></div>{reviewOpen===key&&group.members.map(customer=><div key={customer.id} className="mt-2 rounded-xl border border-zinc-800 p-3"><p className="font-bold text-zinc-200">{customer.name}</p>{customerAddresses(customer).map(a=><p key={a.id} className="mt-1 text-xs text-zinc-400">{a.address}</p>)}<p className="mt-1 text-xs text-zinc-400">{customerPhones(customer).map(p=>p.number).join(' · ')||'Telefone não confirmado'}</p><button type="button" onClick={()=>router.push('/clientes/editar?id='+encodeURIComponent(customer.id))} className="mt-2 min-h-10 text-xs font-bold text-sky-300">Completar identificação <ArrowRight size={13} className="inline"/></button></div>)}</div>})}
        {filteredUnverified.length>30&&<p className="text-[10px] text-zinc-500">Mostrando 30 grupos. Pesquise pelo nome para localizar os demais.</p>}
      </details>}

      {showAll&&candidates.length>0&&<details className="rounded-[24px] border border-zinc-800 bg-zinc-900/30 p-3">
        <summary className="min-h-11 cursor-pointer py-3 text-xs font-black text-zinc-300">Comparações individuais (opcional) · {candidates.length} pares</summary>
      <div className="mt-3 space-y-3">
        {candidates.slice(0, visibleCount).map((candidate) => {
          const key = `${candidate.left.id}:${candidate.right.id}`;
          return (
            <section
              key={key}
              className="rounded-[24px] border border-zinc-800 bg-zinc-900/45 p-3"
            >
              <details className="group">
                <summary className="cursor-pointer list-none rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400" aria-label={`Comparar ${candidate.left.name} e ${candidate.right.name}`}>
                  <div className="flex items-center gap-3 text-left">
                    <GitMerge size={17} className="shrink-0 text-amber-400" />
                    <span className="min-w-0 flex-1"><strong className="block truncate text-xs text-zinc-100">{candidate.left.name} · {candidate.right.name}</strong>
                      <span className="mt-1 block text-[10px] text-zinc-500">Evidências para revisão · Toque para comparar</span></span>
                    <ChevronLeft size={16} className="shrink-0 -rotate-90 text-zinc-500 transition-transform group-open:rotate-90" />
                  </div>
                </summary>
              <div className="mt-3 border-t border-zinc-800/70 pt-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-black text-amber-400">
                    Correspondência cadastral
                  </p>
                  <p className="mt-1 text-[11px] text-zinc-600">
                    {candidate.reasons.join(' · ')}
                  </p>
                </div>
                <GitMerge size={19} className="text-amber-400" />
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2">
                {[candidate.left, candidate.right].map((customer) => {
                  const orders =
                    customer.id === candidate.left.id
                      ? candidate.leftOrders
                      : candidate.rightOrders;
                  return (
                    <div
                      key={customer.id}
                      className="min-w-0 rounded-2xl border border-zinc-800 bg-zinc-950/50 p-3"
                    >
                      <p className="truncate text-sm font-black text-zinc-100">
                        {customer.name}
                      </p>
                      <p className="mt-2 flex items-center gap-1 truncate text-[10px] text-zinc-500">
                        <MapPin size={10} />
                        {address(customer)} · {customerAddresses(customer).length} {(customerAddresses(customer).length)===1?'endereço':'endereços'}
                      </p>
                      <p className="mt-1 flex items-center gap-1 truncate text-[10px] text-zinc-500">
                        <Phone size={10} />
                        {customer.phone || 'Sem telefone'} · {customerPhones(customer).length} {(customerPhones(customer).length)===1?'contato':'contatos'}
                      </p>
                      <p className="mt-1 flex items-center gap-1 text-[10px] font-bold text-zinc-400">
                        <PackageOpen size={10} />
                        {orders} {orders===1?'pedido':'pedidos'}
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busy === key}
                  onClick={() => requestMerge(candidate.right, candidate.left, key)}
                  className="flex min-h-11 items-center justify-center gap-1 rounded-xl bg-zinc-100 px-2 text-[10px] font-black text-zinc-950 disabled:opacity-50"
                >
                  Manter {candidate.left.name}
                  <ArrowRight size={12} />
                </button>
                <button
                  type="button"
                  disabled={busy === key}
                  onClick={() => requestMerge(candidate.left, candidate.right, key)}
                  className="flex min-h-11 items-center justify-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-2 text-[10px] font-black text-zinc-200 disabled:opacity-50"
                >
                  Manter {candidate.right.name}
                  <ArrowRight size={12} />
                </button>
              </div>
              </div>
              </details>
            </section>
          );
        })}

        {candidates.length > visibleCount && (
          <button type="button" onClick={() => setVisibleCount((count) => count + 30)} className="w-full rounded-2xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-xs font-bold text-amber-300">
            Mostrar mais 30 pares · {candidates.length - visibleCount} restantes
          </button>
        )}
      </div>

      </details>}

      {pendingMerge && (
        <div
          className="fixed inset-0 z-[100] flex items-end justify-center bg-black/70 px-3 pb-4 backdrop-blur-sm sm:items-center"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) {
              setPendingMerge(null);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="merge-customer-title"
            className="w-full max-w-md rounded-[30px] border border-zinc-800 bg-zinc-950 p-5 shadow-2xl"
          >
            <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-zinc-800 sm:hidden" />

            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-400">
                <GitMerge size={20} />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-black text-amber-400">
                  Confirmar consolidação
                </p>
                <h2
                  id="merge-customer-title"
                  className="mt-1 text-lg font-black text-zinc-50"
                >
                  Manter {pendingMerge.target.name}?
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                  O cadastro {pendingMerge.source.name} será incorporado ao principal.
                </p>
              </div>
            </div>

            <div className="mt-5 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                <div className="min-w-0">
                  <p className="text-[9px] font-black text-zinc-600">
                    Sai
                  </p>
                  <p className="mt-1 truncate text-sm font-bold text-zinc-400">
                    {pendingMerge.source.name}
                  </p>
                </div>
                <ArrowRight size={16} className="text-amber-400" />
                <div className="min-w-0 text-right">
                  <p className="text-[9px] font-black text-emerald-500/70">
                    Fica
                  </p>
                  <p className="mt-1 truncate text-sm font-black text-zinc-100">
                    {pendingMerge.target.name}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-2 text-xs leading-relaxed text-zinc-500">
              <p>• Todas as entregas serão transferidas para o cadastro mantido.</p>
              <p>• Todos os endereços e telefones válidos serão preservados, sem substituir o endereço principal.</p>
              <p>• Histórico e totais serão recalculados.</p>
              <p>• O duplicado só será removido no mesmo lote após atualizar as referências.</p>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() => setPendingMerge(null)}
                className="h-12 rounded-2xl border border-zinc-800 bg-zinc-900 text-sm font-black text-zinc-300 disabled:opacity-40"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={confirmMerge}
                className="h-12 text-sm rounded-2xl bg-amber-500 font-bold text-zinc-950 shadow-lg shadow-amber-500/20 transition-all active:scale-[0.98] hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500 disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              >
                {busy ? 'Unificando...' : 'Unificar clientes'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
