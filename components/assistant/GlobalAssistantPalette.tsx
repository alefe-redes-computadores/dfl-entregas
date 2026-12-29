'use client';

import { LIGEIRO_DOMAIN, ligeiroDomain } from './domain-identity';
import { ligeiroAttention } from '@/lib/operation/ligeiro-attention';
import { type FormEvent, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {useOperationalDialog} from '@/hooks/useOperationalDialog';
import { requestOperationalLeave, withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import { ArrowRight, Bike, Boxes, CheckCircle2, ChevronRight, Clock3, Inbox, PackageSearch, Search, ShieldCheck, Zap, Star, X, UserRound, Route, ShoppingBag, Wallet } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { saoPauloDateKey } from '@/lib/reports/time';
import { assistantDestinations } from '@/lib/operation/assistant-intent';
import { ligeiroAnswer } from '@/lib/operation/ligeiro-answers';
import { LigeiroAnswerCard } from '@/components/assistant/LigeiroAnswerCard';
import { ASSISTANT_SEARCH_LIMIT, assistantSessionExamples, parseAssistantTimeIntent, resolveAssistantEnter, searchAssistantSnapshotPremium, relatedAssistantRecords, visibleAssistantResults } from '@/lib/operation/assistant-search-premium';
import { ASSISTANT_SHORTCUTS, assistantShortcutByCommand, assistantShortcutById, type AssistantShortcutId } from '@/lib/operation/assistant-shortcuts';
import { useAssistantShortcuts } from '@/hooks/useAssistantShortcuts';

type AssistantKindFilter='all'|'delivery'|'customer'|'route'|'stock'|'motoboy';
const resultStyle={delivery:{label:'Pedido',icon:ShoppingBag,tone:'text-amber-300 bg-amber-500/10'},customer:{label:'Cliente',icon:UserRound,tone:'text-sky-300 bg-sky-500/10'},route:{label:'Rota',icon:Route,tone:'text-emerald-300 bg-emerald-500/10'},stock:{label:'Estoque',icon:Boxes,tone:'text-violet-300 bg-violet-500/10'},motoboy:{label:'Motoboy',icon:Bike,tone:'text-teal-300 bg-teal-500/10'}};
export type AssistantViewState={query:string;kind:AssistantKindFilter;scroll:number};
/** R237: Busca 360 global; só monta assinaturas ao abrir. Não grava nem consulta remotamente. */
export function GlobalAssistantPalette({ onClose,initialState,onNavigateState }: { onClose: () => void;initialState?:AssistantViewState;onNavigateState?:(state:AssistantViewState,href:string)=>void }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const scrollRef=useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState(initialState?.query??'');
  const [noResults, setNoResults] = useState(false);
  const [allShortcutsOpen,setAllShortcutsOpen]=useState(false);
  const [kindFilter, setKindFilter] = useState<AssistantKindFilter>(initialState?.kind??'all');
  const [sessionSeed, setSessionSeed] = useState(0);
  useEffect(() => { setSessionSeed(Math.floor(Math.random() * 100000)); }, []);
  const deferred = useDeferredValue(query.trim());
  const deliveries = useAppStore(state => state.deliveries);
  const customers = useAppStore(state => state.customers);
  const routes = useAppStore(state => state.routes);
  const products = useAppStore(state => state.stockProducts);
  const movements = useAppStore(state => state.stockMovements);
  const motoboys = useAppStore(state => state.motoboys);
  const privacy = useAppStore(state => state.isPrivacyMode);
  const selectedDate = useAppStore(state => state.selectedDate);
  const { shortcuts, toggleFavorite, remember } = useAssistantShortcuts();
  const day = saoPauloDateKey(selectedDate);
  const supplies = useAppStore(state => state.stockSupplies);
  const attention = useMemo(() => privacy ? [] : ligeiroAttention({ deliveries, routes, products, motoboys, movements, supplies, dateKey: day }), [privacy, deliveries, routes, products, motoboys, movements, supplies, day]);
  const suppliers = useAppStore(state => state.stockSuppliers);
  // Privacidade ativa não expõe nomes nem valores de pessoas nas respostas.
  const answerFor = (text: string) => privacy ? null : ligeiroAnswer(text, { deliveries, customers, routes, supplies, suppliers, attention, dateKey: day });
  const answer = useMemo(() => answerFor(deferred), [deferred, privacy, deliveries, customers, routes, supplies, suppliers, attention, day]);
  const timeIntent = useMemo(() => parseAssistantTimeIntent(deferred), [deferred]);
  const suggestions = useMemo(() => timeIntent ? [] : assistantDestinations(deferred, day), [deferred, day, timeIntent]);
  const matches = useMemo(() => privacy ? [] : searchAssistantSnapshotPremium(deferred, { deliveries, customers, routes, products, motoboys }, ASSISTANT_SEARCH_LIMIT), [deferred, deliveries, customers, routes, products, motoboys, privacy]);
  const scopedMatches = useMemo(() => privacy ? [] : kindFilter === 'all' ? matches : searchAssistantSnapshotPremium(deferred, { deliveries, customers, routes, products, motoboys }, ASSISTANT_SEARCH_LIMIT, kindFilter), [matches, kindFilter, deferred, deliveries, customers, routes, products, motoboys, privacy]);
  const found = useMemo(() => visibleAssistantResults(scopedMatches,kindFilter), [scopedMatches, kindFilter]);
  const related = useMemo(() => privacy ? [] : relatedAssistantRecords(deferred, matches, { deliveries, customers, routes, products, motoboys }).filter(item => (kindFilter === 'all' || item.kind === kindFilter) && !scopedMatches.some(direct => direct.id === item.id)), [deferred, matches, scopedMatches, deliveries, customers, routes, products, motoboys, privacy, kindFilter]);
  const pendingResults = query.trim() !== deferred;
  const sessionExamples = useMemo(() => assistantSessionExamples(sessionSeed), [sessionSeed]);

  // Escape and dfl:native-back-request are delegated to the shared focus/scroll authority.
  useOperationalDialog(dialogRef,onClose,{priority:170,initialFocus:inputRef});
  useEffect(()=>{
    const frame=requestAnimationFrame(()=>{if(scrollRef.current&&initialState)scrollRef.current.scrollTop=initialState.scroll;});
    return()=>cancelAnimationFrame(frame);
  },[]);

  const pushDestination = (href:string) => router.push(href);
  const navigate = (href: string, knownId?: AssistantShortcutId) => {
    if (!href.startsWith('/') || href.startsWith('//')) return;
    if (knownId) remember(knownId);
    else {
      const known = assistantShortcutByCommand(query.trim());
      if (known) remember(known.id);
    }
    requestOperationalLeave(()=>{ if(!privacy)onNavigateState?.({query,kind:kindFilter,scroll:scrollRef.current?.scrollTop??0},href); onClose(); pushDestination(withCurrentOperationalReturnTo(href,true)); });
  };
  const runShortcut = (id: AssistantShortcutId) => {
    const item = assistantShortcutById(id);
    if (!item) return;
    const destination = assistantDestinations(item.command, day)[0];
    if (destination) navigate(destination.href, id);
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const typed = query.trim();
    if (!typed) return;
    // Cálculo síncrono com o texto atual: nunca navegar para resultado antigo do useDeferredValue.
    const destination = parseAssistantTimeIntent(typed) ? undefined : assistantDestinations(typed, day)[0];
    const ranked = privacy ? [] : searchAssistantSnapshotPremium(typed, { deliveries, customers, routes, products, motoboys }, ASSISTANT_SEARCH_LIMIT, kindFilter === 'all' ? undefined : kindFilter);
    if (answerFor(typed)) return; // A pergunta é respondida aqui mesmo.
    const decision = resolveAssistantEnter(typed, ranked, destination?.href);
    if (decision.state === 'choose') return; // Empate entre registros: escolher cartão individual.
    if (decision.href) navigate(decision.href);
    else setNoResults(true);
  };

  return (
    <div className="fixed inset-0 z-[170] flex items-start justify-center overflow-y-auto overscroll-contain bg-black/75 px-3 pb-[max(16px,env(safe-area-inset-bottom))] pt-[max(12px,env(safe-area-inset-top))] backdrop-blur-sm sm:items-center" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section ref={dialogRef} role="dialog" aria-modal="true" aria-label="Ligeiro: busca global" className="dfl-r237-command-sheet dfl-assistant-premium relative my-auto w-full max-w-xl overflow-hidden rounded-[24px] border border-amber-500/25 bg-zinc-950 p-3.5 text-zinc-100 shadow-[0_30px_90px_rgba(0,0,0,.75)] sm:p-4" onMouseDown={event => event.stopPropagation()}>
        <div className="relative z-10 flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-xl border border-amber-500/25 bg-amber-500/10 text-amber-300"><Zap size={19} /></span>
          <div className="min-w-0 flex-1"><h2 className="text-lg font-black leading-tight">Ligeiro</h2><p className="text-xs text-zinc-400">O que você precisa encontrar?</p></div>
          <button type="button" aria-label="Fechar busca" onClick={onClose} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-300 active:bg-zinc-800"><X size={18} /></button>
        </div>
        <form role="search" onSubmit={submit} className="relative z-10 mt-3 flex min-h-12 items-center gap-2 rounded-2xl border border-zinc-700 bg-zinc-900/90 px-3 focus-within:border-amber-400/60">
          <Search size={18} className="shrink-0 text-amber-300" />
          <input ref={inputRef} type="search" value={query} onChange={event => { setQuery(event.target.value.slice(0, 110)); setKindFilter('all'); setNoResults(false); }} maxLength={110} placeholder="Pedidos, clientes, rotas..." aria-label="Digite sua busca ou um comando" className="h-12 min-w-0 flex-1 bg-transparent text-sm text-zinc-100 outline-none placeholder:text-zinc-500" />
          {query && <button type="button" onClick={() => { setQuery(''); setNoResults(false); inputRef.current?.focus(); }} aria-label="Limpar busca" className="grid h-9 w-9 place-items-center text-zinc-500"><X size={16}/></button>}
          <button type="submit" disabled={!query.trim()} aria-label="Executar busca" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-400 text-zinc-950 disabled:opacity-40"><ArrowRight size={17}/></button>
        </form>
        <div ref={scrollRef} className="relative z-10 mt-3 max-h-[min(52dvh,420px)] space-y-2 overflow-y-auto overscroll-contain pr-0.5 sm:max-h-[min(60dvh,520px)]">
          {!query.trim() ? <>
            {attention.length > 0 && <section aria-label="Precisa de atenção"><h3 className="px-1 text-sm font-black text-zinc-100">Precisa de atenção</h3><div className="divide-y divide-zinc-800/80">{attention.map(({ signal, href }) => { const domain = ligeiroDomain(signal.target === 'rotas' ? 'rotas' : href.slice(1)); const Icon = domain === 'rotas' ? Route : domain === 'estoque' ? Boxes : Wallet; return <button key={signal.id} type="button" onClick={() => navigate(href)} className="flex min-h-12 w-full items-center gap-2.5 px-1 py-2 text-left"><Icon size={17} className={`shrink-0 ${LIGEIRO_DOMAIN[domain].mark}`} aria-hidden="true"/><span className="min-w-0 flex-1 text-xs font-bold leading-snug text-zinc-100">{signal.title}</span><ChevronRight size={15} className="shrink-0 text-zinc-500" aria-hidden="true"/></button>; })}</div></section>}
            {shortcuts.favorites.length > 0 && <div aria-label="Comandos favoritos"><p className="mb-1.5 flex items-center gap-1 text-[11px] font-bold text-amber-300"><Star size={12}/>Favoritos</p><div className="flex flex-wrap gap-1.5">{shortcuts.favorites.map(id => { const item = assistantShortcutById(id); return item ? <button type="button" key={id} onClick={() => runShortcut(id)} className="min-h-10 rounded-xl border border-amber-500/25 bg-amber-500/[.07] px-3 text-xs font-semibold text-amber-100">{item.title}</button> : null; })}</div></div>}
            {shortcuts.recent.length > 0 && <div aria-label="Comandos recentes"><p className="mb-1.5 flex items-center gap-1 text-[11px] font-bold text-zinc-400"><Clock3 size={12}/>Recentes</p><div className="flex flex-wrap gap-1.5">{shortcuts.recent.slice(0, 4).map(id => { const item = assistantShortcutById(id); return item ? <button type="button" key={id} onClick={() => runShortcut(id)} className="min-h-10 rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 text-xs text-zinc-300">{item.title}</button> : null; })}</div></div>}
            <p className="text-[11px] font-bold text-zinc-500">Experimente nesta sessão</p>
            <div className="flex flex-wrap gap-1.5" aria-label="Exemplos variados de busca">{sessionExamples.map(example => <button key={example} type="button" onClick={() => { setQuery(example); setKindFilter('all'); setNoResults(false); inputRef.current?.focus(); }} className="min-h-9 rounded-xl border border-zinc-800 bg-zinc-900/75 px-2.5 text-[11px] font-semibold text-zinc-300 active:border-amber-500/40">{example}</button>)}</div>
            <button type="button" aria-expanded={allShortcutsOpen} onClick={()=>setAllShortcutsOpen(v=>!v)} className="flex min-h-11 w-full items-center justify-between rounded-xl border border-zinc-800 px-3 text-xs font-bold text-zinc-300"><span>Todos os atalhos</span><ChevronRight size={15} className={allShortcutsOpen?'rotate-90':''}/></button>
            {allShortcutsOpen&&<div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{ASSISTANT_SHORTCUTS.map(item => {
              const Icon = item.category === 'rotas' ? Bike : item.category === 'estoque' ? Boxes : item.category === 'caixa' ? Inbox : item.category === 'compras' ? CheckCircle2 : PackageSearch;
              const favorite = shortcuts.favorites.includes(item.id);
              return <div key={item.id} className="flex min-w-0 items-center rounded-xl border border-zinc-800 bg-zinc-900/65"><button type="button" onClick={() => runShortcut(item.id)} className="flex min-h-12 min-w-0 flex-1 items-center gap-1.5 pl-2.5 text-left text-[11px] font-semibold text-zinc-200"><Icon size={14} className="shrink-0 text-emerald-400"/><span className="truncate">{item.title}</span></button><button type="button" aria-label={`${favorite ? 'Desfavoritar' : 'Favoritar'} ${item.title}`} aria-pressed={favorite} onClick={() => toggleFavorite(item.id)} className="grid h-11 w-8 shrink-0 place-items-center border-l border-zinc-800 text-amber-300"><Star size={13} fill={favorite ? 'currentColor' : 'none'}/></button></div>;
            })}</div>}
          </> : <div aria-live="polite" className="space-y-1.5">
            {timeIntent && <p className="rounded-lg border border-amber-500/15 bg-amber-500/[.05] px-2.5 py-2 text-[11px] text-amber-200">{timeIntent.around ? 'Por volta de ' : 'Horário exato: '}{String(timeIntent.hour).padStart(2,'0')}:{String(timeIntent.minute).padStart(2,'0')} · somente pedidos com horário registrado em São Paulo</p>}
            <div className="flex gap-1.5 overflow-x-auto pb-1" aria-label="Filtrar resultados locais">{([['all','Todos'],['delivery','Pedidos'],['customer','Clientes'],['route','Rotas'],['stock','Estoque'],['motoboy','Motoboys']] as const).map(([key,label]) => <button type="button" key={key} aria-pressed={kindFilter===key} onClick={() => setKindFilter(key)} className={`min-h-9 shrink-0 rounded-xl border px-2.5 text-[11px] font-bold ${kindFilter===key?'border-amber-500/40 bg-amber-500/10 text-amber-200':'border-zinc-800 bg-zinc-900/60 text-zinc-400'}`}>{label}</button>)}</div>
            {pendingResults && <p role="status" className="px-2 py-3 text-xs text-zinc-400">Atualizando resultados…</p>}
            {!pendingResults && answer && <LigeiroAnswerCard answer={answer} onOpen={navigate}/>}
            {!pendingResults&&suggestions.length>0&&<h3 className="px-1 pt-1 text-[11px] font-black text-amber-300">Comandos e atalhos</h3>}
            {!pendingResults && suggestions.map(item => <button key={`d:${item.id}`} type="button" onClick={() => navigate(item.href)} className="flex min-h-12 w-full items-center gap-2.5 rounded-xl border border-amber-500/15 bg-amber-500/[.04] p-2.5 text-left active:bg-amber-500/10"><Zap size={16} className="shrink-0 text-amber-300"/><span className="min-w-0 flex-1"><span className="block truncate text-xs font-bold">{item.title}</span><span className="block truncate text-[11px] text-zinc-400">{item.subtitle}</span></span><ChevronRight size={15} className="text-zinc-500"/></button>)}
            {!pendingResults&&found.length>0&&<section aria-label="Resultados diretos" className="space-y-1.5"><header className="flex items-center justify-between gap-2 px-1 pt-2"><h3 className="text-[11px] font-black text-zinc-400">Resultados diretos</h3><span className="text-[11px] text-zinc-400">{found.length} exibidos</span></header>{found.map(item=>{const style=resultStyle[item.kind],Icon=style.icon;return <button key={'r:'+item.id} type="button" onClick={()=>navigate(item.href)} className="flex min-h-14 w-full items-center gap-2.5 rounded-xl border border-zinc-800 bg-zinc-900/65 p-2.5 text-left active:bg-zinc-800"><span className={'grid h-9 w-9 shrink-0 place-items-center rounded-lg '+style.tone}><Icon size={17}/></span><span className="min-w-0 flex-1"><span className="block truncate text-xs font-bold">{item.title}<span className={'ml-2 rounded px-1 py-0.5 text-[11px] font-black '+style.tone}>{style.label}</span></span><span className="block break-words text-[11px] leading-relaxed text-zinc-400">{item.detail}</span></span><ChevronRight size={15} className="shrink-0 text-zinc-500"/></button>;})}</section>}
            {!pendingResults && related.length > 0 && <section aria-label="Registros vinculados" className="space-y-1.5 pt-2"><h3 className="px-1 text-[11px] font-black text-zinc-400">Registros vinculados</h3>{related.map(item => {const style=resultStyle[item.kind],Icon=style.icon;return <button key={item.id} type="button" onClick={() => navigate(item.href)} className="flex min-h-12 w-full items-center gap-2.5 rounded-xl border border-emerald-500/15 bg-emerald-500/[.035] p-2.5 text-left"><span className={'grid h-9 w-9 shrink-0 place-items-center rounded-lg '+style.tone}><Icon size={17}/></span><span className="min-w-0 flex-1"><span className="block truncate text-xs font-bold">{item.title}</span><span className="block break-words text-[11px] text-zinc-400">{item.detail}</span></span><ChevronRight size={15} className="shrink-0 text-zinc-500"/></button>;})}</section>}
            {!pendingResults && !answer && !suggestions.length && !found.length && !related.length && (noResults || deferred.length >= 2) && <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 px-3 py-3 text-xs text-zinc-400">Nenhuma correspondência nos dados disponíveis neste aparelho. Experimente nome, código ou um dos comandos sugeridos.</div>}
            {privacy && <p className="text-[11px] text-zinc-400">Privacidade ativa: resultados com dados de pessoas estão ocultos.</p>}
          </div>}
        </div>
        <div className="relative z-10 mt-3 flex items-center gap-1.5 border-t border-zinc-800/80 pt-3 text-[11px] text-zinc-500"><ShieldCheck size={13} className="shrink-0 text-emerald-400"/><span className="min-w-0 flex-1">Consulta os dados deste aparelho. Nada é alterado.</span></div>
      </section>
    </div>
  );
}
