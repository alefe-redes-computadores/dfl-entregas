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
  ChevronRight,
  GitMerge,
  MapPin,
  PackageOpen,
  Phone,
  ShieldCheck,
  UsersRound,
  Zap,
} from 'lucide-react';
import { toast } from '@/lib/operational-toast';
import { useAppStore } from '@/store/useAppStore';
import { customerDuplicateCandidates } from '@/lib/customer-duplicates';
import { customerDuplicateGroups, directDuplicateEvidence, customerUnverifiedNameGroups } from '@/lib/customer-duplicate-groups';
import { customerAddresses, customerPhones } from '@/lib/customer-contact-book';
import type { Customer } from '@/types';
import { customerReviewCases, reviewQueue } from '@/lib/customer-review-cases';
import { activeCustomer } from '@/lib/customer-identity-360';
import { DuplicateGuide, type GuideCase } from '@/components/customers/DuplicateGuide';
import { PageHeader } from '@/components/layout/PageHeader';
import { PremiumButton } from '@/components/ui/premium';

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
  const [busy, setBusy] = useState<string | null>(null);
  const mergeInFlight = useRef(false);
  const [visibleCount, setVisibleCount] = useState(30);
  const [visibleGroups, setVisibleGroups] = useState(12);
  const [primaryByGroup, setPrimaryByGroup] = useState<Record<string,string>>({});
  const [search, setSearch] = useState('');
  const [showAll,setShowAll]=useState(false);
  const [postponed,setPostponed]=useState<string[]>([]);
  const laterKey='dfl:duplicate-later:v1:'+(uid||'');
  useEffect(()=>{try{setPostponed(uid?JSON.parse(localStorage.getItem(laterKey)||'[]'):[]);}catch{setPostponed([]);}},[uid,laterKey]);
  const postpone=(key:string)=>setPostponed(old=>{const next=[...old.filter(k=>k!==key),key];try{if(uid)localStorage.setItem(laterKey,JSON.stringify(next));}catch{/* sem storage */}return next;});
  const cases=useMemo(()=>reviewQueue(customerReviewCases(customers,deliveries,dismissed),postponed),[customers,deliveries,dismissed,postponed]);
  /** Caso aberto na revisão guiada: fica congelado enquanto se unifica, mesmo que a fila mude. */
  const [guide,setGuide]=useState<{item:GuideCase;canMerge:(keeperId:string,otherId:string)=>boolean;position:number;total:number}|null>(null);
  const [done,setDone]=useState<string[]>([]);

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
  const guideMember=(customer:Customer,orders:number)=>({customer,orders,lastOrderAt:deliveries.reduce((last,d)=>d.customer_id===customer.id&&String(d.created_at||'')>last?String(d.created_at):last,'')||undefined});
  const evidenceFor=(group:ReturnType<typeof customerDuplicateGroups>[number])=>(keeperId:string,otherId:string)=>Boolean(directDuplicateEvidence(group,keeperId,otherId));
  const openGroup=(group:ReturnType<typeof customerDuplicateGroups>[number])=>setGuide({item:{key:'identity:'+group.key,members:group.members.map(row=>guideMember(row.customer,row.orderCount))},canMerge:evidenceFor(group),position:done.length+1,total:done.length+Math.max(1,identityCases.length)});
  const openPair=(a:GuideCase['members'][number],b:GuideCase['members'][number],key:string)=>setGuide({item:{key,members:[a,b]},canMerge:()=>true,position:1,total:1});
  const identityCases=cases.filter(item=>item.kind==='identity');
  const nextCase=(skip:readonly string[])=>identityCases.find(item=>!skip.includes(item.key));
  const startGuide=(skip:readonly string[]=[])=>{const next=nextCase(skip);const group=next&&allGroups.find(g=>'identity:'+g.key===next.key);if(!group){setGuide(null);return;}const seen=done.length;setGuide({item:{key:next!.key,members:group.members.map(row=>guideMember(row.customer,row.orderCount))},canMerge:evidenceFor(group),position:seen+1,total:seen+identityCases.filter(item=>!skip.includes(item.key)).length});};
  const strong=identityCases.filter(item=>item.reason.startsWith('Mesmo telefone informado, nome')).length;
  const breakdown=[{label:'Correspondências fortes',value:strong,bar:'bg-emerald-400'},{label:'Precisam de revisão',value:identityCases.length-strong,bar:'bg-amber-400'},{label:'Falta identificar',value:cases.length-identityCases.length,bar:'bg-sky-400'}];

  return (
    <div className="flex flex-col gap-5 pb-28">
      <PageHeader title="Revisar clientes" to="/clientes" onBack={()=>router.replace('/clientes')} globalSearch={false}/>

      {!showAll&&cases.length>0&&<section data-customer-review-central className="space-y-5 px-1">
        <div><p className="flex items-center gap-2 text-sm font-semibold text-sky-300"><Zap size={17} aria-hidden="true"/>Ligeiro</p><p className="mt-1 pl-[25px] text-sm text-zinc-200">Encontrei cadastros que merecem sua atenção.</p></div>
        <div><p className="text-4xl font-bold tabular-nums text-emerald-300">{cases.length}</p><p className="text-xs text-zinc-400">{cases.length===1?'possível duplicidade identificada':'possíveis duplicidades identificadas'}</p></div>
        <ul className="space-y-3 rounded-3xl bg-zinc-900/60 p-4">{breakdown.filter(row=>row.value>0).map(row=><li key={row.label}><p className="flex items-center gap-2.5 text-sm text-zinc-200"><span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${row.bar}`}/><span className="flex-1">{row.label}</span><b className="tabular-nums text-zinc-50">{row.value}</b></p><span aria-hidden="true" className="mt-2 block h-1 overflow-hidden rounded-full bg-zinc-800"><span className={`block h-full rounded-full ${row.bar}`} style={{width:`${row.value/cases.length*100}%`}}/></span></li>)}</ul>
        <button type="button" onClick={()=>setShowAll(true)} className="flex min-h-14 w-full items-center gap-3 border-b border-white/[.07] text-left"><UsersRound size={19} className="shrink-0 text-sky-300" aria-hidden="true"/><span className="flex-1"><span className="block text-sm font-semibold text-zinc-100">Ver todos os casos</span><span className="block text-xs text-zinc-400">Buscar, comparar ou marcar como pessoas diferentes.</span></span><ChevronRight size={17} className="text-zinc-500" aria-hidden="true"/></button>
        {identityCases.length>0?<PremiumButton variant="success" size="lg" fullWidth onClick={()=>startGuide(postponed)}>Iniciar revisão guiada</PremiumButton>:<PremiumButton variant="success" size="lg" fullWidth onClick={()=>setShowAll(true)}>Completar identificações</PremiumButton>}
      </section>}
      {showAll&&cases.length>0&&<button type="button" onClick={()=>{setShowAll(false);setSearch('');setReviewOpen(null);}} className="min-h-11 self-start text-xs font-semibold text-sky-300">Voltar ao resumo</button>}
      {showAll&&<p className="flex items-start gap-2 px-1 text-xs leading-relaxed text-zinc-400"><ShieldCheck className="mt-0.5 shrink-0 text-emerald-300" size={16} aria-hidden="true"/>Dados iguais são indício, não prova. Nada é unificado sem você conferir, e dá para desfazer pelo histórico.</p>}
      {showAll&&strongPairs.length>0&&<button type="button" disabled={Boolean(busy)} onClick={()=>void consolidateStrong()} className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs font-bold text-emerald-200"><GitMerge size={17}/> Revisar correspondências · {Math.min(strongPairs.length,20)}</button>}
      {(history.length>0||historyError)&&<details className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-3"><summary className="min-h-10 cursor-pointer text-xs font-bold text-zinc-200">Histórico de unificações · {history.length}</summary>{historyError&&<button type="button" className="text-xs text-amber-300" onClick={()=>void refreshHistory()}>Não foi possível consultar. Tentar novamente</button>}{history.map(h=><div key={h.id} className="mt-2 rounded-xl border border-zinc-800 p-3"><p className="text-xs font-bold text-zinc-200">{h.sourceName} → {h.targetName}</p><p className="mt-1 text-[11px] text-zinc-500">{h.deliveriesMoved} {h.deliveriesMoved===1?'pedido':'pedidos'} · {new Date(h.at).toLocaleDateString('pt-BR')} · {h.status==='merged'?'Unificado':'Desfeito'}</p>{h.status==='merged'&&<button type="button" disabled={Boolean(busy)} onClick={()=>void undoIdentity(h.id)} className="mt-2 min-h-10 rounded-lg border border-amber-500/25 px-3 text-xs font-bold text-amber-300">Desfazer unificação</button>}</div>)}</details>}
      {nothingToReview&&<div role="status" className="flex flex-col items-center gap-1.5 rounded-2xl border border-zinc-800 bg-zinc-900/40 px-6 py-9 text-center"><span className="grid h-12 w-12 place-items-center rounded-full bg-emerald-500/10 text-emerald-300"><ShieldCheck size={24}/></span><p className="mt-1 text-sm font-bold text-zinc-100">Nenhum possível duplicado</p><p className="text-xs text-zinc-500">Quando surgirem cadastros parecidos, eles aparecem aqui para revisão. Nada é unificado sem confirmação.</p></div>}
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

      {selectedGroups.length>0&&<button type="button" onClick={()=>void dismissGroups(selectedGroups)} className="min-h-11 w-full rounded-xl border border-sky-500/30 bg-sky-500/10 text-xs font-bold text-sky-200">Não são duplicados · {selectedGroups.length} selecionados</button>}
      {showAll&&<div className="space-y-3">
        {filteredGroups.slice(0,visibleGroups).map(group=>{
          const reviewKey='identity:'+group.key;
          const chosen=group.members.find(row=>row.customer.id===primaryByGroup[group.key])||group.members[0];
          return <section key={group.key} className="rounded-[24px] border border-amber-500/20 bg-zinc-900/55 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div><p className="text-[11px] font-bold text-amber-400">Grupo para revisão</p><h2 className="mt-1 text-base font-bold text-zinc-100">{group.name}</h2><p className="mt-1 text-[11px] text-zinc-500">{group.members.length} {group.members.length===1?'cadastro':'cadastros'} · {group.totalOrders} {group.totalOrders===1?'pedido vinculado':'pedidos vinculados'}</p></div>
              <label className="flex items-center gap-2 text-xs text-zinc-400"><input type="checkbox" checked={selectedGroups.includes(reviewKey)} onChange={e=>setSelectedGroups(old=>e.target.checked?[...old,reviewKey]:old.filter(k=>k!==reviewKey))}/> Selecionar</label>
            </div>
            <div className="mt-3 flex gap-2"><button type="button" onClick={()=>setReviewOpen(reviewOpen===group.key?null:group.key)} className="min-h-11 flex-1 rounded-xl bg-amber-500/10 text-xs font-bold text-amber-200">{reviewOpen===group.key?'Recolher':'Comparar cadastros'}</button><button type="button" onClick={()=>void dismissGroups([reviewKey])} className="min-h-11 rounded-xl border border-zinc-700 px-3 text-xs text-zinc-300">Não são duplicados</button></div>
            {reviewOpen===group.key&&<><p className="mt-3 text-[11px] leading-relaxed text-zinc-400">Um grupo pode ter vários destinos. Mesclagem em lote somente com correspondência direta de nome e telefone informado para cada par e confirmação de identidade. O cadastro principal mantém seus destinos.</p>
            {group.members.length>2 && group.members.every(row=>row.customer.id===chosen.customer.id || Boolean(directDuplicateEvidence(group,chosen.customer.id,row.customer.id))) && <button type="button" disabled={Boolean(busy)} onClick={()=>openGroup(group)} className="mt-3 min-h-11 w-full rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 text-xs font-bold text-emerald-200 disabled:opacity-40">Revisar {group.members.length-1} correspondências</button>}
            <div className="mt-3 space-y-2">
              {group.members.map(row=>{
                const selected=row.customer.id===chosen.customer.id;
                const evidence=selected?undefined:directDuplicateEvidence(group,chosen.customer.id,row.customer.id);
                return <div key={row.customer.id} className={`rounded-2xl border p-3 ${selected?'border-emerald-500/40 bg-emerald-500/[.06]':'border-zinc-800 bg-zinc-950/50'}`}>
                  <button type="button" disabled={Boolean(busy)} onClick={()=>setPrimaryByGroup(old=>({...old,[group.key]:row.customer.id}))} aria-pressed={selected} className="flex min-h-10 w-full items-center gap-2 text-left">
                    <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border text-xs ${selected?'border-emerald-400 text-emerald-400':'border-zinc-600 text-zinc-600'}`}>{selected?'●':''}</span>
                    <span className="min-w-0 flex-1"><strong className="block truncate text-sm text-zinc-100">{row.customer.name}</strong><small className="text-[11px] text-zinc-500">{row.orderCount} {row.orderCount===1?'pedido':'pedidos'} · {customerAddresses(row.customer).length} {(customerAddresses(row.customer).length)===1?'endereço':'endereços'} · {customerPhones(row.customer).length} {(customerPhones(row.customer).length)===1?'telefone':'telefones'}</small></span>
                    {selected&&<span className="text-[11px] font-bold text-emerald-400">PRINCIPAL</span>}
                  </button>
                  <p className="mt-1 truncate text-[11px] text-zinc-500">{row.customer.address||'Endereço não informado'}</p>
                  {!selected&&(evidence ? <button type="button" disabled={Boolean(busy)} onClick={()=>openPair(guideMember(chosen.customer,chosen.orderCount),guideMember(row.customer,row.orderCount),`${row.customer.id}:${chosen.customer.id}`)} className="mt-2 flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 text-[11px] font-bold text-amber-200 disabled:opacity-40"><GitMerge size={14}/>Incorporar ao principal · {evidence.score}%</button> :
                    <p className="mt-2 text-[11px] text-amber-400">Sem prova direta com o principal. Não mesclar por encadeamento: revise o par individualmente.</p>)}
                </div>;
              })}
            </div></>}
          </section>;
        })}
        {filteredGroups.length>visibleGroups&&<button type="button" className="min-h-12 w-full rounded-xl border border-zinc-700 bg-zinc-900 text-xs font-bold text-zinc-200" onClick={()=>setVisibleGroups(v=>v+12)}>Mostrar mais grupos · {filteredGroups.length-visibleGroups} restantes</button>}
      </div>}

      {showAll&&filteredUnverified.length>0&&<details className="rounded-[24px] border border-sky-500/20 bg-zinc-900/30 p-3">
        <summary className="min-h-11 cursor-pointer py-3 text-xs font-bold text-sky-300">Mesmo nome e endereço · conferir identidade · {filteredUnverified.length} {filteredUnverified.length===1?'grupo':'grupos'}</summary>
        <p className="mb-3 text-[11px] leading-relaxed text-zinc-400">Estes cadastros compartilham endereço completo, mas ainda precisam de identidade confirmada. Compare os dados; não faremos fusão automática.</p>
        {filteredUnverified.slice(0,30).map(group=>{const key='address:'+group.members.map(c=>c.id).sort().join('|');return <div key={key} className="mb-3 rounded-xl border border-zinc-800 p-3"><div className="flex items-center gap-2"><p className="flex-1 text-sm font-bold text-zinc-200">{group.name} · {group.members.length}</p><label className="text-xs text-zinc-400"><input type="checkbox" checked={selectedGroups.includes(key)} onChange={e=>setSelectedGroups(old=>e.target.checked?[...old,key]:old.filter(k=>k!==key))}/> Selecionar</label></div><div className="mt-2 flex gap-2"><button type="button" onClick={()=>setReviewOpen(reviewOpen===key?null:key)} className="min-h-10 flex-1 rounded-xl bg-sky-500/10 text-xs text-sky-200">Comparar cadastros</button><button type="button" onClick={()=>void dismissGroups([key])} className="min-h-10 rounded-xl border border-zinc-700 px-2 text-xs text-zinc-400">Não são duplicados</button></div>{reviewOpen===key&&group.members.map(customer=><div key={customer.id} className="mt-2 rounded-xl border border-zinc-800 p-3"><p className="font-bold text-zinc-200">{customer.name}</p>{customerAddresses(customer).map(a=><p key={a.id} className="mt-1 text-xs text-zinc-400">{a.address}</p>)}<p className="mt-1 text-xs text-zinc-400">{customerPhones(customer).map(p=>p.number).join(' · ')||'Telefone não confirmado'}</p><button type="button" onClick={()=>router.push('/clientes/editar?id='+encodeURIComponent(customer.id))} className="mt-2 min-h-10 text-xs font-bold text-sky-300">Completar identificação <ArrowRight size={13} className="inline"/></button></div>)}</div>})}
        {filteredUnverified.length>30&&<p className="text-[11px] text-zinc-500">Mostrando 30 grupos. Pesquise pelo nome para localizar os demais.</p>}
      </details>}

      {showAll&&candidates.length>0&&<details className="rounded-[24px] border border-zinc-800 bg-zinc-900/30 p-3">
        <summary className="min-h-11 cursor-pointer py-3 text-xs font-bold text-zinc-300">Comparações individuais (opcional) · {candidates.length} pares</summary>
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
                      <span className="mt-1 block text-[11px] text-zinc-500">Evidências para revisão · Toque para comparar</span></span>
                    <ChevronLeft size={16} className="shrink-0 -rotate-90 text-zinc-500 transition-transform group-open:rotate-90" />
                  </div>
                </summary>
              <div className="mt-3 border-t border-zinc-800/70 pt-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold text-amber-400">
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
                      <p className="truncate text-sm font-bold text-zinc-100">
                        {customer.name}
                      </p>
                      <p className="mt-2 flex items-center gap-1 truncate text-[11px] text-zinc-500">
                        <MapPin size={10} />
                        {address(customer)} · {customerAddresses(customer).length} {(customerAddresses(customer).length)===1?'endereço':'endereços'}
                      </p>
                      <p className="mt-1 flex items-center gap-1 truncate text-[11px] text-zinc-500">
                        <Phone size={10} />
                        {customer.phone || 'Sem telefone'} · {customerPhones(customer).length} {(customerPhones(customer).length)===1?'contato':'contatos'}
                      </p>
                      <p className="mt-1 flex items-center gap-1 text-[11px] font-bold text-zinc-400">
                        <PackageOpen size={10} />
                        {orders} {orders===1?'pedido':'pedidos'}
                      </p>
                    </div>
                  );
                })}
              </div>

              <PremiumButton variant="secondary" fullWidth className="mt-3" onClick={()=>openPair(guideMember(candidate.left,candidate.leftOrders),guideMember(candidate.right,candidate.rightOrders),key)}>Revisar e escolher qual fica</PremiumButton>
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

      {guide&&<DuplicateGuide key={guide.item.key} item={guide.item} position={guide.position} total={guide.total} canMerge={guide.canMerge}
        remaining={identityCases.filter(item=>item.key!==guide.item.key&&!postponed.includes(item.key)).length}
        onMerged={async()=>{await useAppStore.getState().initData();await refreshHistory();}}
        onNext={()=>{const skip=[...postponed,guide.item.key];setDone(old=>[...old,guide.item.key]);startGuide(skip);}}
        onSeparate={()=>{postpone(guide.item.key);setGuide(null);}}
        onClose={()=>setGuide(null)}
        onOpenCustomer={id=>router.push('/clientes/editar?id='+encodeURIComponent(id))}/>}
    </div>
  );
}
