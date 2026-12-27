"use client";

import { CLIPBOARD_MANUAL_HINT, appendPasted, readClipboard } from '@/lib/native/clipboard';
import { PlatformImport } from '@/components/deliveries/form/PlatformImport';
import { amountBR } from '@/lib/format-money';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { SiteInboxPanel } from "@/components/store/SiteInboxPanel";
import { siteInboxProjection } from "@/lib/operation/siteInboxPolicy";
import { ReservationAuditPanel } from "@/components/store/ReservationAuditPanel";
import { FutureRoutePlanPanel } from "@/components/store/FutureRoutePlanPanel";
import { SitePlanningPreview } from "@/components/store/SitePlanningPreview";
import { OPERATION_FIRST_BATCH, nextProgressiveCount, progressiveCount } from '@/lib/operation/progressiveWindow';
import { classifyInboxDrafts, inboxViewDrafts, openingInboxChannel, type InboxChannel, type InboxView } from '@/lib/operation/inboxPresentation';
import { searchInboxDrafts, inboxAttentionCounts, orderInboxByRisk } from '@/lib/operation/inbox-command-search';
import { ContextualAssistantCard } from '@/components/assistant/ContextualAssistantCard';
import { inboxContextSignals } from '@/lib/operation/contextual-signals';
import {FilterSheet,FilterTrigger} from '@/components/ui/FilterSheet';
import {useFilterDraft} from '@/hooks/useFilterDraft';
import {
  ArrowLeft,
  ClipboardPaste,
  Globe,
  Inbox,
  AlertTriangle,
  ChevronRight,
  RotateCcw,
  MessageCircle,
  ShoppingBag,
  FileText,
  ShieldCheck,
  X,
  } from "lucide-react";
import { toast } from '@/lib/operational-toast';
import {withCurrentOperationalReturnTo,operationalBackTarget} from '@/lib/native/navigation';
import { Capacitor } from "@capacitor/core";
import { Haptics, ImpactStyle } from "@capacitor/haptics";

import { useAppStore } from "@/store/useAppStore";
import { parseUniversalOrders } from '@/lib/operation/marketplace-text-parser';
import { knownOperationalNeighborhoods } from "@/lib/address-quality";
import { dateKey } from "@/lib/operational-time";
import {
  cleanupDeliveryInbox,
  createInboxDraft,
  parseInboxMoney,
  confirmDistinctInboxDraft,
  dedupeInboxImport,
  describeInboxImport,
  reinterpretInboxDraft,
  flagRepeatedInboxDrafts,
  findInboxDuplicate,
  reconcileInboxDraftsWithDeliveries,
  loadInboxDay,
  recoverInterruptedInboxDrafts,
  saveInboxDay,
  type DeliveryInboxDraft,
  INBOX_HANDOFF_KEY,
} from "@/lib/delivery-inbox";
import { PremiumEmptyState } from '@/components/ui/premium/PremiumEmptyState';

const sourceMeta = {
  ifood: { label: "iFood", icon: ShoppingBag },
  food99: { label: "99Food", icon: ShoppingBag },
  keeta: { label: "Keeta", icon: ShoppingBag },
  whatsapp: { label: "WhatsApp", icon: MessageCircle },
  loja: {label:'Loja',icon:Inbox},
  texto: { label: "Origem a confirmar", icon: FileText },
};

/** Cor semântica da origem escolhida (C11): reconhecer a plataforma sem ler. */
const importTone = {
  auto: 'bg-violet-500/20 text-violet-100',
  ifood: 'bg-red-500/20 text-red-200',
  food99: 'bg-amber-400/20 text-amber-200',
  keeta: 'bg-yellow-300/20 text-yellow-100',
} as const;

export default function DeliveryInboxPage() {
  const router = useRouter();
  const params = useSearchParams();
  // Escolha do operador ou do link vale; sem ela, a aba abre onde há trabalho (E11).
  const [channel,setChannel]=useState<InboxChannel|null>(()=>params.get('aba')==='manual'||params.get('q')?'manual':params.get('aba')==='site'||params.get('pedido')||params.get('historico')?'site':null);
  const focusedSiteOrder=params.get('pedido');
  useEffect(()=>{if(params.get('aba')==='site')setChannel('site');},[params]);
  const hasHydrated=useAppStore(state=>state.hasHydrated);
  const syncSettled=useAppStore(state=>state.syncSettled);
  const isSyncing=useAppStore(state=>state.isSyncing);
  const [waitedOut,setWaitedOut]=useState(false);
  // Sem sincronização em andamento nem concluída (sem rede, por exemplo), não esperar para sempre.
  useEffect(()=>{if(channel||isSyncing||!hasHydrated)return;const timer=window.setTimeout(()=>setWaitedOut(true),4000);return()=>window.clearTimeout(timer);},[channel,isSyncing,hasHydrated]);

  const customers = useAppStore((state) => state.customers);
  const deliveries = useAppStore((state) => state.deliveries);
  const siteBacklog = useMemo(()=>siteInboxProjection(deliveries),[deliveries]);
  useEffect(()=>{
    if(channel||!hasHydrated)return;
    const opening=openingInboxChannel({sitePending:siteBacklog.total,syncSettled,waitedOut});
    if(opening)setChannel(current=>current??opening);
  },[channel,hasHydrated,siteBacklog.total,syncSettled,waitedOut]);

  const today = dateKey(new Date());

  const [text, setText] = useState("");
  const [importSource,setImportSource] = useState<'auto'|'ifood'|'food99'|'keeta'>('auto');
  const [drafts, setDrafts] = useState<DeliveryInboxDraft[]>([]);
  const [processing, setProcessing] = useState(false);
  const importLock = useRef(false);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [view, setView] = useState<InboxView>('todos');
  const filterDraft=useFilterDraft({view});
  const [inboxSearch,setInboxSearch] = useState(() => params.get('q')?.slice(0,110) || '');
  const [visibleLimit, setVisibleLimit] = useState(OPERATION_FIRST_BATCH);
  useEffect(() => setVisibleLimit(OPERATION_FIRST_BATCH), [view, today]);

  const neighborhoods = useMemo(
    () =>
      knownOperationalNeighborhoods(
        customers.flatMap((customer) => [
          customer.neighborhood,
          customer.address,
        ]),
      ),
    [customers],
  );

  useEffect(() => {
    cleanupDeliveryInbox(today);

    const recovered = recoverInterruptedInboxDrafts(
      loadInboxDay(today),
    );

    saveInboxDay(recovered);
    setDrafts(recovered.drafts);
  }, [today]);

  const persist = (list: DeliveryInboxDraft[]) => {
    const next = flagRepeatedInboxDrafts(list);
    saveInboxDay({
      version: 1,
      dayKey: today,
      drafts: next,
    });
    setDrafts(next);
  };

  // R199: sincronizacao de outro dispositivo pode mudar a elegibilidade
  // de rascunhos locais depois da importacao. Nao gera consultas extras.
  useEffect(() => {
    if (!deliveries.length || !drafts.length) return;
    const next = reconcileInboxDraftsWithDeliveries(drafts, deliveries);
    if (next === drafts) return;
    setDrafts(next);
    saveInboxDay({ version: 1, dayKey: today, drafts: next });
  }, [deliveries, drafts, today]);

  const { active, ready, review, launched, discarded } = useMemo(
    () => classifyInboxDrafts(drafts), [drafts],
  );
  const viewFilteredDrafts = useMemo(
    () => inboxViewDrafts({ active, ready, review, launched, discarded }, view),
    [active, ready, review, launched, discarded, view],
  );
  const deferredInboxSearch=useDeferredValue(inboxSearch);
  const filteredDrafts = useMemo(() => orderInboxByRisk(searchInboxDrafts(viewFilteredDrafts,deferredInboxSearch)), [viewFilteredDrafts,deferredInboxSearch]);
  const attentionCounts = useMemo(() => inboxAttentionCounts(active), [active]);
  const [blockedRepeats,setBlockedRepeats] = useState(0);
  useEffect(()=>setVisibleLimit(OPERATION_FIRST_BATCH),[inboxSearch]);
  const renderedDrafts = useMemo(
    () => filteredDrafts.slice(0, progressiveCount(filteredDrafts.length, visibleLimit)),
    [filteredDrafts, visibleLimit],
  );
  const knownCustomerNames = useMemo(() => customers.map((customer) => customer.name), [customers]);

  // Texto em lote trazido da tela de cadastro: entra no campo; a análise continua sendo um toque do operador.
  useEffect(() => {
    try { const handed = sessionStorage.getItem(INBOX_HANDOFF_KEY); if (handed) { setChannel('manual'); setText(current => current.trim() ? current : handed); sessionStorage.removeItem(INBOX_HANDOFF_KEY); } } catch { /* sem armazenamento: o operador cola de novo */ }
  }, []);

  // Com rascunhos salvos a lista vem primeiro; a importação aberta não se fecha sozinha.
  const [importOpen,setImportOpen]=useState(false);
  const processText = async () => {
    setImportOpen(true);
    // Lock synchronously: the native haptic awaits before React can disable the button.
    if (importLock.current) return;
    const raw = text.trim();

    if (!raw) {
      toast.error("Cole um ou mais pedidos primeiro.");
      return;
    }

    importLock.current = true;
    setProcessing(true);

    try {
      if (Capacitor.isNativePlatform()) {
        void Haptics.impact({ style: ImpactStyle.Medium }).catch(() => undefined);
      }

      const parsed = parseUniversalOrders(raw,importSource,{knownNeighborhoods:neighborhoods,knownCustomerNames});

      if (!parsed.length) {
        toast.error("Não consegui separar nenhum pedido.", {
          description:
            "O texto continua aqui para você ajustar sem perder nada.",
        });
        return;
      }

      const incoming = parsed.map((order, index) =>
        createInboxDraft(
          order.parsed,
          order.raw,
          today,
          deliveries,
          index,
          order.source,
        ),
      );

      const { unique, skipped } = dedupeInboxImport(incoming, drafts);
      setBlockedRepeats(current=>current+skipped);

      if (!unique.length) {
        toast.warning(
          "Esses itens já estão na Caixa de Entrada.",
        );
        return;
      }

      persist([...unique, ...drafts]);
      setText("");

      if (Capacitor.isNativePlatform()) {
        void Haptics.impact({ style: ImpactStyle.Heavy }).catch(() => undefined);
      }

      toast.success(
        `${unique.length} ${
          unique.length === 1
            ? "rascunho criado"
            : "rascunhos criados"
        }.`,
        {
          description: describeInboxImport(unique, skipped),
          duration: 7000,
        },
      );
    } catch {
      toast.error('Não foi possível guardar os rascunhos.', {description:'O texto permanece disponível. Tente novamente antes de sair.'});
    } finally {
      importLock.current = false;
      setProcessing(false);
    }
  };

  const paste = async () => {
    const read = await readClipboard();
    if (read.state === 'empty') { toast.info('A área de transferência está vazia.'); return; }
    if (read.state === 'unavailable') {
      toast.error('Não consegui ler a área de transferência.', { description: CLIPBOARD_MANUAL_HINT });
      textRef.current?.focus();
      return;
    }
    // Vários pedidos podem ser colados um após o outro sem perder os anteriores.
    const merged = appendPasted(text, read.text);
    if (merged.repeated) { toast.info('Este texto já está na caixa.'); return; }
    setText(merged.value);
    if (Capacitor.isNativePlatform()) void Haptics.impact({ style: ImpactStyle.Light }).catch(() => undefined);
    toast.success(text.trim() ? 'Texto acrescentado abaixo. Agora toque em Analisar.' : 'Texto colado. Agora toque em Analisar.');
  };

  const launch = (draft: DeliveryInboxDraft) => {
    if (draft.source==='texto'||draft.status === 'launching' || draft.status === 'launched' || draft.status === 'discarded') return;
    // Ultima verificacao local: o efeito de reconciliacao pode nao ter
    // renderizado ainda quando a entrega chegou da nuvem.
    const freshDuplicate = findInboxDuplicate(draft.parsed, useAppStore.getState().deliveries, draft.source, draft.distinctFrom);
    if (freshDuplicate && !draft.duplicateDeliveryId) {
      persist(drafts.map((item) => item.id === draft.id ? {
        ...item, status: 'review' as const,
        duplicateDeliveryId: freshDuplicate.id,
        duplicateReason: freshDuplicate.reason,
        duplicateWeak: freshDuplicate.weak,
        updatedAt: new Date().toISOString(),
      } : item));
      toast.warning('Pedido ja lancado. Revise antes de continuar.', { description: freshDuplicate.reason });
      return;
    }
    if (draft.duplicateDeliveryId) {
      toast.warning("Possível duplicado bloqueado.", {
        description: draft.duplicateReason,
      });
      return;
    }

    persist(
      drafts.map((item) =>
        item.id === draft.id
          ? { ...item, status: "launching" as const }
          : item,
      ),
    );

    if (Capacitor.isNativePlatform()) {
      void Haptics.impact({
        style: ImpactStyle.Medium,
      }).catch(() => undefined);
    }

    router.push(
      withCurrentOperationalReturnTo(`/entregas/nova?inboxDraft=${encodeURIComponent(draft.id)}&inboxDay=${encodeURIComponent(today)}`,true),
    );
  };

  const discard = (id: string) => {
    const before = drafts;

    persist(
      drafts.map((item) =>
        item.id === id
          ? {
              ...item,
              status: "discarded" as const,
              updatedAt: new Date().toISOString(),
            }
          : item,
      ),
    );

    toast.info("Rascunho descartado.", {
      action: {
        label: "Desfazer",
        onClick: () => persist(before),
      },
    });
  };

  const restore = (id: string) => {
    persist(
      drafts.map((item) =>
        item.id === id
          ? {
              ...item,
              status:
                item.missingFields.length > 0 ||
                item.duplicateDeliveryId
                  ? ("review" as const)
                  : ("ready" as const),
            }
          : item,
      ),
    );
  };

  return (
    <main className="min-h-dvh bg-zinc-950 pb-28 text-zinc-100">
      <header className="sticky top-0 z-30 border-b border-zinc-900 bg-zinc-950/92 px-0.5 pb-3 pt-[max(12px,env(safe-area-inset-top))] backdrop-blur-xl">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <button
            onClick={() => router.replace(operationalBackTarget(window.location.pathname,window.location.search)||"/loja")}
            className="grid h-10 w-10 place-items-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-400 active:scale-95"
          >
            <ArrowLeft size={18} />
          </button>

          <div className="min-w-0 flex-1">
            <h1 className="font-heading text-lg font-black">
              Caixa de Entrada
            </h1>
            <p className="text-xs text-zinc-400">Gerencie os pedidos recebidos e importados.</p>
          </div>


        </div>
      </header>

      <div className="mx-auto max-w-2xl space-y-3 pt-3">
        <nav aria-label="Fontes da Caixa de Entrada" className="grid grid-cols-2 gap-2">
          {([['site','Site',Globe,siteBacklog.total,'bg-blue-600'],['manual','Importar',ClipboardPaste,active.length,'bg-teal-700']] as const).map(([key,label,Icon,count,tone])=><button key={key} type="button" onClick={()=>setChannel(key)} aria-pressed={channel===key} aria-label={count?`${label}, ${count} ${count===1?'pendente':'pendentes'}`:label}
            className={`flex min-h-14 items-center justify-center gap-2 rounded-2xl text-sm font-bold ${channel===key?tone+' text-white':'bg-white/[.05] text-zinc-400'}`}>
            <Icon size={20} strokeWidth={1.75} aria-hidden="true"/>{label}<span className="tabular-nums text-xs">{count}</span></button>)}
        </nav>
        {!channel&&<p role="status" className="px-1 text-xs text-zinc-400">Conferindo pedidos do Site…</p>}

        <ContextualAssistantCard scope="caixa de entrada" signals={inboxContextSignals({siteReady:siteBacklog.ready,siteReview:siteBacklog.review,siteCommercial:siteBacklog.commercial,manualReview:channel!=='site'?0:attentionCounts.review,manualDuplicates:channel!=='site'?0:attentionCounts.duplicates,manualReady:channel!=='site'?0:attentionCounts.ready})}
          onAction={target=>{if(target==='site'){setChannel('site');}else if(target==='manual-review'){setChannel('manual');setView('revisar');}else if(target==='manual-ready'){setChannel('manual');setView('prontos');}}} />

        {!channel?null:channel==='site'?<>
          {/* O pedido que pede ação vem primeiro; prévia e reservas são consulta. */}
          <div className="space-y-3"><SiteInboxPanel focusedId={focusedSiteOrder} openHistoryOnLoad={params.get('historico')==='1'}/><SitePlanningPreview /><FutureRoutePlanPanel/><ReservationAuditPanel/></div></>:<div className="space-y-4">
        {(importOpen||active.length===0||text.trim())?<PlatformImport origin={importSource==='auto'?'loja':importSource} text={text} onText={setText} onPaste={paste} onRead={processText} inputRef={textRef} rows={4}
          label="Texto dos pedidos" pasteLabel="Colar" placeholder="Cole um ou vários pedidos para analisar..."
          actionTone="bg-teal-700 text-white" actionLabel={processing ? 'Analisando...' : 'Analisar pedidos'} actionDisabled={processing || !text.trim()}
          hint={importSource==='keeta'?'Keeta: confirme número, cliente, valor e bebidas. O modo de entrega será escolhido no cadastro.':importSource==='auto'?'iFood, 99Food, Keeta ou WhatsApp. A origem é reconhecida pelo texto.':'O texto é lido como o canal escolhido.'}
          note="Você revisa antes de cadastrar; nada vira entrega sozinho."
          selector={<div role="group" aria-label="Plataforma de origem do texto" className="grid grid-cols-4 gap-1 rounded-2xl bg-zinc-950/60 p-1">
            {([['auto','Auto'],['ifood','iFood'],['food99','99Food'],['keeta','Keeta']] as const).map(([key,name])=><button key={key} type="button" aria-pressed={importSource===key} onClick={()=>setImportSource(key)} className={`min-h-11 rounded-xl text-[11px] font-black ${importSource===key?importTone[key]:'text-zinc-400'}`}>{name}</button>)}
          </div>} />:<div className="flex items-baseline justify-between gap-2 px-1"><h2 className="text-sm font-bold text-zinc-50">Pedidos salvos</h2><span className="text-xs tabular-nums text-zinc-400">{active.length} {active.length===1?'pendente':'pendentes'}</span></div>}
        {/* R133_TRIAGEM_CAIXA: UI nao altera rascunhos nem importacao. */}
        {(active.length>0||blockedRepeats>0)&&<section aria-label="Triagem de pedidos importados" className="rounded-[20px] border border-sky-500/20 bg-sky-500/[.04] p-3">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-zinc-950/60 p-2"><p className="text-lg font-black text-zinc-100">{active.length}</p><p className="text-[11px] text-zinc-400">Identificados</p></div>
            <div className="rounded-xl bg-zinc-950/60 p-2"><p className="text-lg font-black text-emerald-300">{attentionCounts.ready}</p><p className="text-[11px] text-zinc-400">Prontos</p></div>
            <div className="rounded-xl bg-zinc-950/60 p-2"><p className="text-lg font-black text-amber-300">{attentionCounts.review}</p><p className="text-[11px] text-zinc-400">Revisar</p></div>
          </div>
          {attentionCounts.duplicates+blockedRepeats>0&&<p className="mt-2 text-[11px] font-bold text-red-300">{attentionCounts.duplicates+blockedRepeats} {attentionCounts.duplicates+blockedRepeats===1?'repetido':'repetidos'}{blockedRepeats>0?` · ${blockedRepeats} barrado${blockedRepeats===1?'':'s'} na análise`:''}</p>}
          <p className="mt-2 text-[11px] text-zinc-400">Nenhum pedido é descartado: o que faltar fica aqui para revisão.</p>
          {(ready.length>0||review.length>0)&&<div className="mt-3 space-y-2">
            {ready.length>0&&<button type="button" data-launch-ready onClick={()=>launch(ready[0])} className="min-h-12 w-full rounded-xl bg-emerald-500 text-sm font-black text-zinc-950">{ready.length===1?'Cadastrar o pedido conferido':`Cadastrar conferidos (${ready.length}), um por vez`}</button>}
            {review.length>0&&<button type="button" onClick={()=>setView('revisar')} className="min-h-11 w-full rounded-xl text-xs font-bold text-amber-300">{ready.length?`Revisar ${review.length===1?'o outro pedido':`os outros ${review.length}`}`:`Revisar ${review.length===1?'o pedido':`os ${review.length} pedidos`}`}</button>}
          </div>}
          <div className="mt-3 flex gap-2">
            <input type="search" aria-label="Buscar rascunhos por cliente pedido ou endereco" value={inboxSearch}
              onChange={event=>setInboxSearch(event.target.value)}
              placeholder="Cliente, pedido, telefone, endereço..."
              className="min-h-12 min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-950/70 px-3 text-sm text-zinc-100 outline-none focus:border-sky-500/50"/>
            {inboxSearch&&<button type="button" onClick={()=>setInboxSearch('')} className="min-h-12 rounded-xl border border-zinc-700 px-3 text-xs font-bold text-zinc-300">Limpar</button>}
          </div>
          <p className="mt-2 text-[10px] text-zinc-500">Busca local nesta seleção. Nenhum pedido é alterado.</p>
        </section>}

        {launched.length > 0 && (
          <p role="status" className="px-1 text-[11px] font-semibold text-zinc-400">
            {launched.length} {launched.length === 1 ? 'pedido lançado' : 'pedidos lançados'} hoje
          </p>
        )}

        <div className="flex items-center justify-between gap-2"><span className="text-xs text-zinc-400">{view==='todos'?'Todos os rascunhos':view==='revisar'?'A revisar':'Prontos'}</span><FilterTrigger count={Number(view!=='todos')} onClick={filterDraft.begin}/></div>
        {filterDraft.open&&<FilterSheet title="Filtrar rascunhos da Caixa de Entrada" onClose={filterDraft.cancel}>        <nav aria-label="Filtrar rascunhos da Caixa de Entrada" className="grid grid-cols-3 gap-2">
          {([
            ['todos', 'Todos', active.length],
            ['revisar', 'Revisar', review.length],
            ['prontos', 'Prontos', ready.length],
          ] as const).map(([key, label, count]) => (
            <button key={key} type="button" aria-pressed={filterDraft.value.view === key}
              onClick={() => filterDraft.patch({view:key})}
              className={`min-h-11 rounded-xl border px-1.5 text-[11px] font-black tabular-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400 ${filterDraft.value.view === key ? 'border-sky-500/40 bg-sky-500/10 text-sky-200' : 'border-zinc-800 bg-zinc-900/40 text-zinc-400'}`}>
              {label} <span className="opacity-70">{count}</span>
            </button>
          ))}
        </nav>

<div className="grid grid-cols-2 gap-2"><button type="button" onClick={()=>filterDraft.patch({view:'todos'})} className="min-h-11 rounded-xl border border-zinc-700 text-xs font-bold">Limpar</button><button type="button" onClick={()=>filterDraft.apply(next=>setView(next.view))} className="min-h-11 rounded-xl bg-violet-500 text-xs font-black text-white">Aplicar</button></div></FilterSheet>}
        {filteredDrafts.length === 0 ? (
          <PremiumEmptyState
            icon={<Inbox size={20} />}
            title={active.length === 0 ? 'Tudo em dia' : 'Nada nesta seleção'}
            action={active.length === 0 ? <button type="button" onClick={() => { const field = textRef.current; field?.scrollIntoView({ behavior: 'smooth', block: 'center' }); field?.focus(); }} className="min-h-11 rounded-xl bg-violet-500/15 px-4 text-xs font-bold text-violet-200">Colar pedidos</button> : undefined}
            description={active.length === 0
              ? 'Cole os pedidos acima; os rascunhos aparecerão aqui após a análise.'
              : 'Use Pendentes para consultar os demais pedidos.'}
          />
        ) : (
          <section className="space-y-2.5">
            <p role="status" className="px-1 text-[10px] text-zinc-500">
              Exibindo {renderedDrafts.length} de {filteredDrafts.length} rascunhos nesta seleção
            </p>
            {renderedDrafts.map((draft) => (
              <DraftCard
                key={draft.id}
                draft={draft}
                onLaunch={() => launch(draft)}
                onSource={(source)=>{
                   const interpreted=parseUniversalOrders(draft.rawText,source,{knownNeighborhoods:neighborhoods,knownCustomerNames});
                   if(interpreted.length!==1||interpreted[0].source!==source){toast.warning('Confira a origem e o texto original antes de continuar.');return;}
                   const revised=createInboxDraft(interpreted[0].parsed,draft.rawText,today,deliveries,0,source);
                   try{persist(drafts.map(item=>item.id===draft.id?reinterpretInboxDraft(item,revised):item));}
                   catch{toast.error('Não foi possível guardar a revisão. O rascunho anterior foi preservado.');}
                 }}
                onDiscard={() => discard(draft.id)}
                onDistinct={() => {
                  try{persist(drafts.map(item=>item.id===draft.id?confirmDistinctInboxDraft(item):item));}
                  catch{toast.error('Não foi possível guardar a revisão. O rascunho anterior foi preservado.');}
                }}
              />
            ))}
            {filteredDrafts.length > renderedDrafts.length && (
              <button type="button" className="flex min-h-11 w-full items-center justify-center rounded-xl border border-violet-500/25 bg-violet-500/[.06] px-4 text-xs font-bold text-violet-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400"
                onClick={() => setVisibleLimit((current) => nextProgressiveCount(filteredDrafts.length, current))}>
                Mostrar mais {Math.min(OPERATION_FIRST_BATCH, filteredDrafts.length - renderedDrafts.length)} de {filteredDrafts.length}
              </button>
            )}
          </section>
        )}

        {!(importOpen||active.length===0||text.trim())&&<button type="button" onClick={()=>{setImportOpen(true);window.scrollTo({top:0,behavior:'smooth'});}} className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-teal-700 text-sm font-bold text-white active:scale-[.98]"><ClipboardPaste size={20} strokeWidth={1.75} aria-hidden="true"/>Importar com Ligeiro</button>}

        {discarded.length > 0 && (
          <details className="rounded-2xl border border-zinc-900 bg-zinc-900/25 p-3">
            <summary className="cursor-pointer text-[10px] font-black text-zinc-600">
              Descartados hoje
            </summary>

            <div className="mt-2 space-y-2">
              {discarded.map((draft) => (
                  <button
                    key={draft.id}
                    onClick={() => restore(draft.id)}
                    className="flex w-full items-center justify-between rounded-xl bg-zinc-950 p-3 text-left text-[10px] text-zinc-500"
                  >
                    <span className="truncate">
                      {draft.parsed.customerName ||
                        draft.parsed.address ||
                        "Rascunho"}
                    </span>
                    <RotateCcw size={13} />
                  </button>
                ))}
            </div>
          </details>
        )}
        </div>}
      </div>
    </main>
  );
}

function DraftCard({
  draft,
  onLaunch,
  onDiscard,onSource,onDistinct,
}: {
  draft: DeliveryInboxDraft;
  onLaunch: () => void;
  onDiscard: () => void;
  onSource:(source:DeliveryInboxDraft['source'])=>void;
  onDistinct:()=>void;
}) {
  const meta = sourceMeta[draft.source];
  const Icon = meta.icon;
  const duplicate = Boolean(
    draft.duplicateDeliveryId,
  );
  const needsReview =
    draft.missingFields.length > 0;

  return (
    <article
      className={`rounded-[24px] border p-3.5 ${
        duplicate
          ? "border-red-500/20 bg-red-500/[.035]"
          : needsReview
            ? "border-amber-500/20 bg-amber-500/[.035]"
            : "border-zinc-800 bg-zinc-900/50"
      }`}
    >
      <div className="flex items-start gap-3">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-zinc-950 text-zinc-400">
          <Icon size={17} />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-black uppercase text-zinc-300">
              {meta.label}
            </span>

            {needsReview && !duplicate && (
              <span className="rounded-full bg-zinc-950 px-2 py-0.5 text-[10px] font-bold text-amber-300">{draft.source==='texto'?'Origem a confirmar':'Revisar pedido'}</span>
            )}

            {draft.status === 'launching' ? (
              <span className="rounded-full bg-violet-500/10 px-2 py-0.5 text-[8px] font-black text-violet-300">Aguardando retorno</span>
            ) : duplicate ? (
              <span className="rounded-full bg-red-500/10 px-2 py-0.5 text-[8px] font-black text-red-400">
                Possível duplicado
              </span>
            ) : needsReview ? null : (
              <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[8px] font-black text-emerald-400">
                Conferido
              </span>
            )}
          </div>

          <h3 className="mt-1.5 break-words text-sm font-black">
            {draft.parsed.customerName ||
              "Cliente não identificado"}
          </h3>

          <p className="mt-0.5 line-clamp-2 text-[10px] leading-relaxed text-zinc-500">
            {draft.parsed.address ||
              'Destino não informado · conforme modalidade'}
          </p>

          {(draft.parsed.orderId ||
            draft.parsed.ifoodId) && (
            <p className="mt-1 text-[9px] font-bold text-zinc-600">
              {draft.parsed.orderId &&
                `#${draft.parsed.orderId}`}
              {draft.parsed.orderId && draft.source === 'ifood' && draft.parsed.ifoodId
                ? " · "
                : ""}
              {draft.source === 'ifood' && draft.parsed.ifoodId &&
                `ID ${draft.parsed.ifoodId}`}
            </p>
          )}

          {draft.parsed.customerCharge || draft.parsed.value ? (
            <p className="mt-1 text-[11px] font-semibold text-zinc-300">
              {draft.parsed.financialReview ? 'Valor a confirmar' : 'Valor identificado'}: R$ {draft.parsed.customerCharge || draft.parsed.value}
            </p>
          ) : (
            <p className="mt-1 text-[11px] font-semibold text-amber-300">{draft.parsed.financialReview ? 'Valor a confirmar' : 'Valor não identificado'}</p>
          )}
          {draft.parsed.changeFor && (
            <p className="mt-0.5 text-[11px] text-amber-200">
              Troco para R$ {draft.parsed.changeFor}
              {parseInboxMoney(draft.parsed.changeFor) > parseInboxMoney(draft.parsed.customerCharge) && parseInboxMoney(draft.parsed.customerCharge) > 0 &&
                ` · devolver R$ ${amountBR(parseInboxMoney(draft.parsed.changeFor) - parseInboxMoney(draft.parsed.customerCharge))}`}
            </p>
          )}
        </div>

        <button
          onClick={onDiscard}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-zinc-700 active:bg-red-500/10 active:text-red-400"
        >
          <X size={14} />
        </button>
      </div>

      {(duplicate || needsReview) && (
        <div
          className={`mt-3 flex gap-2 rounded-xl p-2.5 text-[9px] leading-relaxed ${
            duplicate
              ? "bg-red-500/[.06] text-red-300"
              : "bg-amber-500/[.06] text-amber-300"
          }`}
        >
          {duplicate ? (
            <ShieldCheck
              size={13}
              className="shrink-0"
            />
          ) : (
            <AlertTriangle
              size={13}
              className="shrink-0"
            />
          )}

          <span>
            {duplicate
              ? draft.duplicateReason
              : `Falta revisar: ${draft.missingFields.join(
                  ", ",
                )}.`}
          </span>
        </div>
      )}

      {draft.source==='texto'&&<div className="mt-3 space-y-2"><p className="text-xs text-zinc-400">Confirme a origem comercial antes de lançar.</p><div className="grid grid-cols-2 gap-2">{(['ifood','food99','keeta','whatsapp','loja'] as const).map(source=><button key={source} type="button" onClick={()=>onSource(source)} className="min-h-11 rounded-xl border border-zinc-700 text-xs font-bold">{sourceMeta[source].label}</button>)}</div><details className="rounded-xl border border-zinc-800 p-2"><summary className="min-h-8 text-xs text-zinc-300">Texto original</summary><p className="whitespace-pre-wrap break-words text-xs text-zinc-400">{draft.rawText}</p></details></div>}
      {duplicate && draft.duplicateWeak && (
        <button type="button" onClick={onDistinct} className="mt-3 min-h-11 w-full rounded-xl border border-zinc-700 text-xs font-bold text-zinc-200">
          É outro pedido
        </button>
      )}
      <button
        onClick={onLaunch}
        disabled={duplicate || draft.status === 'launching' || draft.source==='texto'}
        className="mt-3 flex h-10 w-full items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-[10px] font-black text-zinc-300 disabled:opacity-35 active:scale-[.99]"
      >
        <span>
          {draft.status === 'launching' ? 'Aguardando retorno' : needsReview
            ? "Abrir e revisar"
            : "Lançar entrega"}
        </span>
        <ChevronRight size={14} />
      </button>
    </article>
  );
}
