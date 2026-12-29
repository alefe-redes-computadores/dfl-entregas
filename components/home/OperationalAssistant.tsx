'use client';

import { isDeliveryInAction } from '@/lib/operation/active-orders';
import { type FormEvent, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Bike, Boxes, ChevronDown, ChevronRight, Clock3, Inbox, PackageSearch, Search, Sparkles, Star, X } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useHiddenInsightsToday } from '@/hooks/useHiddenInsightsToday';
import { assistantDestinations } from '@/lib/operation/assistant-intent';
import { ligeiroAnswer } from '@/lib/operation/ligeiro-answers';
import { LigeiroAnswerCard } from '@/components/assistant/LigeiroAnswerCard';
import { ligeiroAttention } from '@/lib/operation/ligeiro-attention';
import { parseAssistantTimeIntent, resolveAssistantEnter, searchAssistantSnapshotPremium } from '@/lib/operation/assistant-search-premium';
import type { Delivery } from '@/types';
import { useAssistantShortcuts } from '@/hooks/useAssistantShortcuts';
import { assistantShortcutByCommand, assistantShortcutById, type AssistantShortcutId } from '@/lib/operation/assistant-shortcuts';

const examples = [
  { id: 'routes-building' as const, text: 'Rotas em montagem', icon: Bike },
  { id: 'stock-low' as const, text: 'Produtos abaixo do mínimo', icon: Boxes },
  { id: 'deliveries-pending' as const, text: 'Entregas pendentes', icon: PackageSearch },
  { id: 'routes-street' as const, text: 'Rotas na rua', icon: Bike },
  { id: 'purchases-open' as const, text: 'Montar compra', icon: Boxes },
  { id: 'inbox-open' as const, text: 'Caixa de Entrada', icon: Inbox },
];

export function OperationalAssistant({ dayDeliveries, dateKey, insightsOnly=false }: { dayDeliveries: readonly Delivery[]; dateKey: string; insightsOnly?:boolean }) {
  const router = useRouter();
  const deliveries = useAppStore(s => s.deliveries);
  const customers = useAppStore(s => s.customers);
  const routes = useAppStore(s => s.routes);
  const products = useAppStore(s => s.stockProducts);
  const motoboys = useAppStore(s => s.motoboys);
  const privacy = useAppStore(s => s.isPrivacyMode);
  const { hiddenIds, hideForToday } = useHiddenInsightsToday();
  const [value, setValue] = useState('');
  const [examplesSeed, setExamplesSeed] = useState(0);
  useEffect(() => { setExamplesSeed(Math.floor(Math.random() * 600)); }, []);
  const examplesForSession = useMemo(() => Array.from({length: 3}, (_,i) => examples[(examplesSeed+i*2)%examples.length]), [examplesSeed]);
  const [focused, setFocused] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const showSuggestions = expanded || Boolean(value.trim());
  const { shortcuts, toggleFavorite, remember } = useAssistantShortcuts();
  const [typedHint, setTypedHint] = useState('Pedido, motoboy, bacon, rota...');
  // O texto só é animado enquanto o campo está vazio, visível e sem foco.
  useEffect(() => {
    if (focused || value || insightsOnly || typeof window === 'undefined') return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reduce.matches) { setTypedHint('Pedido, motoboy, bacon, rota...'); return; }
    const hints = ['Buscar um pedido...', 'Mostrar rotas em montagem...', 'Encontrar bacon no estoque...', 'Ver compras pendentes...', 'Consultar um cliente...', 'Localizar um motoboy...'];
    let current = Math.floor(Math.random() * hints.length);
    let length = 0;
    let hold = 0;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (hold > 0) { hold -= 1; return; }
      const target = hints[current];
      if (length < target.length) length += 1;
      else { hold = 18; current = (current + 1) % hints.length; length = 0; }
      setTypedHint(target.slice(0, length));
    }, 115);
    return () => window.clearInterval(timer);
  }, [focused, value, insightsOnly]);
  const deferred = useDeferredValue(value.trim());
  const supplies = useAppStore(s => s.stockSupplies);
  const suppliers = useAppStore(s => s.stockSuppliers);
  // Perguntas do dia são respondidas aqui; "atenção" usa a mesma lista da busca do cabeçalho.
  const answer = useMemo(() => privacy || insightsOnly || !deferred ? null : ligeiroAnswer(deferred, { deliveries, customers, routes, supplies, suppliers, dateKey,
    attention: ligeiroAttention({ deliveries, routes, products, motoboys, supplies, dateKey }) }), [deferred, privacy, insightsOnly, deliveries, routes, supplies, suppliers, products, motoboys, dateKey, customers]);
  const suggestions = useMemo(() => parseAssistantTimeIntent(deferred) ? [] : assistantDestinations(deferred, dateKey), [deferred, dateKey]);
  const found = useMemo(() => privacy || insightsOnly ? [] : searchAssistantSnapshotPremium(deferred, { deliveries, customers, routes, products, motoboys }, 40), [deferred, deliveries, customers, routes, products, motoboys, privacy,insightsOnly]);
  // Na busca por nome, ficha do cliente é uma opção visível. Os 10 pedidos
  // mais relevantes são mostrados com desempate por data, sem mudar o histórico.
  const visibleFound = useMemo(() => {
    const people = found.filter(item => item.kind === 'customer').slice(0, 3);
    const orders = found.filter(item => item.kind === 'delivery').slice(0, 10);
    const other = found.filter(item => item.kind !== 'customer' && item.kind !== 'delivery').slice(0, 5);
    return [...people, ...orders, ...other];
  }, [found]);

  const unrouted = useMemo(() => dayDeliveries.reduce((total, item) => total + Number(
    isDeliveryInAction(item) && !item.route_id
  ), 0), [dayDeliveries]);
  const belowMinimum = useMemo(() => products.reduce((total, p) => total + Number(p.active && Number.isFinite(p.minimum_quantity) && p.minimum_quantity > 0 && p.current_quantity < p.minimum_quantity), 0), [products]);
  // E15: divergência real fica como pendência, sem aviso repetido ao abrir o app.
  const negative = useMemo(() => products.filter(p => p.active && p.current_quantity < 0), [products]);
  // Quando a primeira sugestão é dispensada, uma segunda evidência útil pode assumir.
  // Não produzir mensagens genéricas nem recuperar dados remotamente.
  const insightOptions = [
    ...(unrouted > 0 ? [{ id: `assistant:unrouted:${dateKey}`, text: `${unrouted} entrega${unrouted === 1 ? '' : 's'} sem rota neste período.`, action: 'Abrir pendências', href: `/entregas?date=${encodeURIComponent(dateKey)}&status=incompletas` }] : []),
    ...(negative.length > 0 ? [{ id: 'assistant:stock-negative', text: `${negative.length} produto${negative.length === 1 ? '' : 's'} com saldo negativo.`, action: 'Reconciliar estoque', href: negative.length === 1 ? `/estoque/reconciliar?id=${encodeURIComponent(negative[0].id)}` : '/estoque?filter=zero' }] : []),
    ...(belowMinimum > 0 ? [{ id: 'assistant:stock-low', text: `${belowMinimum} produto${belowMinimum === 1 ? '' : 's'} abaixo do mínimo cadastrado.`, action: 'Conferir estoque', href: '/estoque?filter=baixo' }] : []),
  ];
  const insight = insightOptions.find(option => !hiddenIds.has(option.id)) ?? null;

  const goTo = (href: string) => {
    const safe = assistantShortcutByCommand(value.trim());
    if (safe) remember(safe.id);
    router.push(href);
  };
  const runShortcut = (id: AssistantShortcutId) => {
    const safe = assistantShortcutById(id);
    if (!safe) return;
    const destination = assistantDestinations(safe.command, dateKey)[0];
    if (!destination) return;
    remember(id);
    router.push(destination.href);
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const typed = value.trim();
    if (!typed) return;
    if (!privacy && ligeiroAnswer(typed, { deliveries, routes, supplies, suppliers, dateKey })) return;
    const destination = parseAssistantTimeIntent(typed) ? undefined : assistantDestinations(typed, dateKey)[0];
    const ranked = privacy ? [] : searchAssistantSnapshotPremium(typed, { deliveries, customers, routes, products, motoboys }, 24);
    const decision = resolveAssistantEnter(typed, ranked, destination?.href);
    if (decision.state === 'choose') return; // Vários registros: operador escolhe qual abrir.
    if (decision.href) goTo(decision.href);
    else if (!parseAssistantTimeIntent(typed)) goTo(`/entregas?date=${encodeURIComponent(dateKey)}&q=${encodeURIComponent(typed)}`);
  };

  // Home conserva os insights; pesquisa e favoritos possuem a entrada única do cabeçalho.
  if(insightsOnly)return insight ? <section aria-label="Insight operacional" className="flex items-start gap-2 rounded-xl border border-amber-500/15 bg-amber-500/[.045] p-3">
    <Sparkles size={15} className="mt-0.5 shrink-0 text-amber-300"/>
    <div className="min-w-0 flex-1"><p className="text-[11px] font-black text-amber-300">Atenção operacional</p><p className="mt-1 text-[11px] leading-relaxed text-zinc-300">{insight.text}</p><button type="button" onClick={()=>router.push(insight.href)} className="mt-1.5 min-h-9 text-[11px] font-black text-amber-300">{insight.action}</button></div>
    <button type="button" onClick={()=>hideForToday(insight.id)} aria-label="Dispensar sugestão de hoje" className="grid h-9 w-9 shrink-0 place-items-center text-zinc-500"><X size={15}/></button>
  </section>:null;
  return (
    <section aria-label="DFL Assistente Operacional" className="dfl-assistant-premium overflow-hidden rounded-[24px] border border-amber-500/15 bg-gradient-to-r from-zinc-900/90 to-zinc-950 p-3 shadow-[0_6px_24px_rgba(0,0,0,0.12)]">
      <div className="mb-2 flex items-center gap-2.5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-amber-500/20 bg-amber-500/10 text-amber-300"><Sparkles size={17} aria-hidden="true" /></span>
        <div className="min-w-0 flex-1"><p className="text-[11px] font-black text-amber-300/75">Ligeiro</p><h2 className="text-xs font-bold text-zinc-200">Buscar pedidos, rotas ou estoque</h2></div>
        <button type="button" aria-expanded={expanded} aria-label={expanded?'Recolher atalhos do Ligeiro':'Mostrar atalhos do Ligeiro'} onClick={()=>setExpanded(x=>!x)} className="flex min-h-9 shrink-0 items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-950/50 px-2.5 text-[11px] font-bold text-zinc-400 active:scale-[.98]">
          Atalhos <ChevronDown size={14} className={`transition-transform ${expanded?'rotate-180':''}`}/>
        </button>
      </div>

      <form onSubmit={submit} role="search" className={`flex min-h-11 items-center gap-2 rounded-xl border bg-zinc-950/80 px-3 transition-colors focus-within:outline-none ${focused ? 'border-amber-400/45 shadow-[0_0_0_1px_rgba(251,191,36,0.08)]' : 'border-zinc-800'}`}>
        <Search size={17} className="shrink-0 text-amber-300/80" aria-hidden="true" />
        <input type="text" inputMode="search" enterKeyHint="search" autoComplete="off" value={value} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onChange={e => setValue(e.target.value)} placeholder={typedHint} aria-label="Buscar pedidos rotas e produtos ou digitar um comando" maxLength={110} className="h-11 min-w-0 flex-1 appearance-none rounded-none border-0 bg-transparent text-sm text-zinc-100 outline-none ring-0 focus:border-0 focus:outline-none focus:ring-0 placeholder:text-zinc-500" />
        {value ? <button type="button" onClick={() => setValue('')} aria-label="Limpar busca" className="grid h-9 w-9 place-items-center text-zinc-400"><X size={17} /></button> : null}
        <button type="submit" disabled={!value.trim()} aria-label="Executar pesquisa" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-400 text-zinc-950 disabled:opacity-40"><ArrowRight size={17} /></button>
      </form>

      {showSuggestions && (!value.trim() ? <div className="mt-2.5 space-y-2">
        <div className="flex flex-wrap gap-1.5" aria-label="Sugestões de comandos">
          {examplesForSession.map(({id, text, icon: Icon}) => <div key={id} className="inline-flex items-center rounded-xl border border-zinc-800 bg-zinc-900/70">
            <button type="button" onClick={() => setValue(text)} className="flex min-h-10 items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-zinc-300 active:text-amber-300"><Icon size={13} />{text}</button>
            <button type="button" onClick={() => toggleFavorite(id)} aria-pressed={shortcuts.favorites.includes(id)} aria-label={`${shortcuts.favorites.includes(id) ? 'Desfavoritar' : 'Favoritar'}: ${text}`} className={`grid h-10 w-9 place-items-center border-l border-zinc-800 ${shortcuts.favorites.includes(id) ? 'text-amber-300' : 'text-zinc-600'}`}><Star size={13} fill={shortcuts.favorites.includes(id) ? 'currentColor' : 'none'} /></button>
          </div>)}
        </div>
        {shortcuts.favorites.length > 0 && <div className="flex flex-wrap items-center gap-1.5" aria-label="Comandos favoritos">
          <span className="flex items-center gap-1 text-[11px] font-semibold text-amber-300/80"><Star size={12} /> Favoritos</span>
          {shortcuts.favorites.map(id => { const shortcut = assistantShortcutById(id); return shortcut ? <button key={id} type="button" onClick={() => runShortcut(id)} className="min-h-9 rounded-lg border border-amber-500/20 bg-amber-500/[.06] px-2 text-[11px] font-bold text-amber-200">{shortcut.title}</button> : null; })}
        </div>}
        {shortcuts.recent.length > 0 && <div className="flex flex-wrap items-center gap-1.5" aria-label="Comandos recentes">
          <span className="flex items-center gap-1 text-[11px] font-semibold text-zinc-500"><Clock3 size={12} /> Recentes</span>
          {shortcuts.recent.map(id => { const shortcut = assistantShortcutById(id); return shortcut ? <button key={id} type="button" onClick={() => runShortcut(id)} className="min-h-9 rounded-lg border border-zinc-800 px-2 text-[11px] text-zinc-400">{shortcut.title}</button> : null; })}
        </div>}
      </div> : <div className="mt-3 space-y-1.5" aria-live="polite">
        {answer && <LigeiroAnswerCard answer={answer} onOpen={goTo}/>}
        {suggestions.map(item => <button type="button" key={item.id} onClick={() => goTo(item.href)} className="flex min-h-12 w-full items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 text-left"><Inbox size={16} className="shrink-0 text-amber-300"/><span className="min-w-0 flex-1"><span className="block truncate text-xs font-bold text-zinc-100">{item.title}</span><span className="block truncate text-[11px] text-zinc-500">{item.subtitle}</span></span><ChevronRight size={15} className="text-zinc-500" /></button>)}
        {visibleFound.some(item=>item.kind==='customer') && <p className="px-1 pt-1 text-[11px] font-black text-sky-300">Clientes encontrados · abrir ficha</p>}
        {visibleFound.filter(item=>item.kind==='customer').map(item => <button type="button" key={item.id} onClick={()=>goTo(item.href)} className="flex min-h-12 w-full items-center gap-2 rounded-xl border border-sky-500/20 bg-sky-500/[.04] px-3 text-left"><Search size={16} className="shrink-0 text-sky-300"/><span className="min-w-0 flex-1"><span className="block truncate text-xs font-bold text-zinc-200">{item.title}</span><span className="block truncate text-[11px] text-zinc-400">Abrir ficha, histórico e contatos</span></span><ChevronRight size={15} className="text-zinc-500"/></button>)}
        {visibleFound.some(item=>item.kind==='delivery') && <p className="px-1 pt-2 text-[11px] font-black text-amber-300">Pedidos encontrados · recentes primeiro</p>}
        {visibleFound.filter(item=>item.kind==='delivery').map(item => <button type="button" key={item.id} onClick={()=>goTo(item.href)} className="flex min-h-12 w-full items-center gap-2 rounded-xl border border-zinc-800/80 px-3 text-left"><PackageSearch size={16} className="shrink-0 text-emerald-400"/><span className="min-w-0 flex-1"><span className="block truncate text-xs font-bold text-zinc-200">{item.title}</span><span className="block truncate text-[11px] text-zinc-500">{item.detail}</span></span><ChevronRight size={15} className="text-zinc-500"/></button>)}
        {visibleFound.filter(item=>item.kind!=='customer'&&item.kind!=='delivery').map(item => <button type="button" key={item.id} onClick={()=>goTo(item.href)} className="flex min-h-12 w-full items-center gap-2 rounded-xl border border-zinc-800/80 px-3 text-left"><Search size={16} className="shrink-0 text-amber-400"/><span className="min-w-0 flex-1"><span className="block truncate text-xs font-bold text-zinc-200">{item.title}</span><span className="block truncate text-[11px] text-zinc-500">{item.detail}</span></span><ChevronRight size={15} className="text-zinc-500"/></button>)}
        {!answer && !suggestions.length && !found.length && <p className="px-1 text-[11px] text-zinc-500">Sem correspondência local. Para horários, só mostramos pedidos com registro confiável; nenhuma data é inventada.</p>}
        {privacy && <p className="text-[11px] text-zinc-500">Modo privacidade: nomes e pedidos ocultos nesta busca.</p>}
      </div>)}

      {expanded && insight && !hiddenIds.has(insight.id) && !value.trim() && <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/15 bg-amber-500/[.045] p-3">
        <Sparkles size={15} className="mt-0.5 shrink-0 text-amber-300" aria-hidden="true"/>
        <div className="min-w-0 flex-1"><p className="text-[11px] leading-relaxed text-zinc-300">{insight.text}</p><button type="button" onClick={() => router.push(insight.href)} className="mt-1.5 text-[11px] font-black text-amber-300 underline-offset-2 hover:underline">{insight.action}</button></div>
        <button type="button" onClick={() => hideForToday(insight.id)} aria-label="Dispensar sugestão de hoje" className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-zinc-500"><X size={15}/></button>
      </div>}
      {expanded && <p className="mt-2.5 text-[11px] leading-relaxed text-zinc-600">Somente consulta e navegação. Não altera pedidos, rotas, pagamentos nem estoque.</p>}
    </section>
  );
}
